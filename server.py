from fastapi import FastAPI, HTTPException, Request as FastAPIRequest, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from typing import List, Optional, Dict, Any, Tuple, Callable
import base64
import datetime as dt
from decimal import Decimal, ROUND_HALF_UP
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

# `api_app` contains routes *without* the `/api` prefix so it can be deployed as a
# Vercel Serverless Function under `/api` (Vercel strips the mount path before
# passing the request to the ASGI app).
#
# For local development, we mount `api_app` under `/api` on `app` so existing
# frontend code continues to work with `http://127.0.0.1:8000/api/...`.
api_app = FastAPI()
app = FastAPI()
app.mount("/api", api_app)

def _load_dotenv_files() -> None:
    # Lightweight `.env` loader to keep dependencies minimal.
    # `.env.local` overrides `.env`, but neither overrides already-set process env vars.
    original_keys = set(os.environ.keys())
    for filename in (".env", ".env.local"):
        env_path = Path(__file__).resolve().with_name(filename)
        if not env_path.exists():
            continue
        text: Optional[str] = None
        for encoding in ("utf-8", "utf-8-sig", "utf-16"):
            try:
                text = env_path.read_text(encoding=encoding)
                break
            except Exception:
                continue
        if text is None:
            continue
        lines = text.splitlines()
        for raw_line in lines:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in original_keys:
                os.environ[key] = value


_load_dotenv_files()

# Allow the Vite dev server (and other local origins) to call the API.
api_app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@api_app.exception_handler(HTTPException)
async def http_exception_handler(request: FastAPIRequest, exc: HTTPException):
    # Log 400 errors to help debug generic "Bad Request" responses
    if exc.status_code == 400:
        print(f"[O360 Debug] 400 Bad Request at {request.method} {request.url} - Detail: {exc.detail}")
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
    )

DEFAULT_DB_PATH = Path(__file__).resolve().with_name("orphancare360_db.json")

# Vercel serverless functions run on an ephemeral filesystem. The project
# directory is read-only; use `/tmp` for best-effort local persistence when KV
# is not configured.
DEFAULT_VERCEL_DB_PATH = Path("/tmp/orphancare360_db.json")
DEFAULT_EFFECTIVE_DB_PATH = DEFAULT_VERCEL_DB_PATH if os.environ.get("VERCEL") else DEFAULT_DB_PATH

DATA_FILE = Path(os.environ.get("O360_DB_PATH", str(DEFAULT_EFFECTIVE_DB_PATH))).expanduser().resolve()
DATA_LOCK = threading.RLock()

O360_KV_DB_KEY = (os.environ.get("O360_KV_DB_KEY") or "o360:db").strip() or "o360:db"
O360_KV_LOCK_KEY = (os.environ.get("O360_KV_LOCK_KEY") or "o360:db:lock").strip() or "o360:db:lock"
DATABASE_INITIALIZED = False

DEFAULT_DATABASE: Dict[str, List[Dict[str, Any]]] = {
    "children": [],
    "attendance": [],
    "staff": [],
    "medical": [],
    "resources": [],
    "requests": [],
    "donations": [],
    # Child risk prediction system (offline ML).
    # - `child_risk`: latest prediction snapshot per child.
    # - `child_risk_history`: append-only historical snapshots (no deletions).
    # - `alerts`: append-only alerts (e.g., LOW/MEDIUM -> HIGH escalation).
    # - `child_risk_meta`: small metadata records (last run, model version, etc.)
    "child_risk": [],
    "child_risk_history": [],
    "alerts": [],
    "child_risk_meta": [],
}

DATABASE: Dict[str, List[Dict[str, Any]]] = {k: [] for k in DEFAULT_DATABASE}

CHILD_RISK_LOCK = threading.Lock()
CHILD_RISK_MODEL: Optional[Dict[str, Any]] = None
CHILD_RISK_ML_AVAILABLE: Optional[bool] = None
CHILD_RISK_MODEL_PATH = Path(
    os.environ.get(
        "O360_CHILD_RISK_MODEL_PATH",
        "/tmp/o360_child_risk_model.joblib" if os.environ.get("VERCEL") else str(Path(__file__).resolve().with_name("child_risk_model.joblib")),
    )
).expanduser()


def _now_iso() -> str:
    return dt.datetime.utcnow().replace(microsecond=0).isoformat() + "Z"


def _parse_iso_datetime(value: Any) -> Optional[dt.datetime]:
    if not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw:
        return None
    if raw.endswith("Z"):
        raw = raw[:-1]
    try:
        return dt.datetime.fromisoformat(raw)
    except Exception:
        return None


def _risk_meta_last_run() -> Optional[dt.datetime]:
    meta = DATABASE.get("child_risk_meta") or []
    if not meta or not isinstance(meta, list):
        return None
    first = meta[0] if meta else None
    if not isinstance(first, dict):
        return None
    return _parse_iso_datetime(first.get("lastRun"))


def _risk_is_stale(max_age_hours: float = 24.0) -> bool:
    last = _risk_meta_last_run()
    if last is None:
        return True
    age = (dt.datetime.utcnow() - last).total_seconds() / 3600.0
    return age >= max_age_hours


def _create_alert_if_needed(*, child_id: str, child_name: str, prev_level: Optional[str], new_level: str, factors: List[str]) -> None:
    prev = (prev_level or "").strip().upper() or "UNKNOWN"
    new = (new_level or "").strip().upper() or "UNKNOWN"
    if new != "HIGH":
        return
    if prev in {"HIGH"}:
        return
    if prev not in {"LOW", "MEDIUM", "UNKNOWN"}:
        return

    DATABASE["alerts"].append(
        {
            "id": secrets.token_hex(8),
            "type": "CHILD_RISK_HIGH",
            "childId": child_id,
            "childName": child_name,
            "previousRiskLevel": prev if prev != "UNKNOWN" else None,
            "newRiskLevel": new,
            "mainFactors": factors[:5],
            "createdAt": _now_iso(),
            "acknowledged": False,
        }
    )


def recalculate_child_risks(*, reason: str) -> None:
    """Recompute and persist child risk predictions using offline ML (scikit-learn only)."""
    global CHILD_RISK_MODEL
    global CHILD_RISK_ML_AVAILABLE

    # Avoid concurrent training/prediction in multi-threaded deployments.
    with CHILD_RISK_LOCK:
        children = DATABASE.get("children") or []
        if not children:
            return

        # Best-effort: train from the current DB state (no external data).
        try:
            from ml.child_risk import extract_child_feature_rows, infer_pseudo_labels, predict_risks, save_model, train_models
        except Exception as exc:
            # If sklearn isn't available in the runtime, do not crash the API.
            # Risk predictions will be unavailable until deps are installed.
            CHILD_RISK_ML_AVAILABLE = False
            now_iso = _now_iso()
            DATABASE["child_risk_meta"] = [
                {
                    "lastRun": now_iso,
                    "runId": secrets.token_hex(8),
                    "reason": reason,
                    "modelVersion": None,
                    "labelSource": "ml_unavailable",
                    "trainedAt": None,
                    "modelPath": str(CHILD_RISK_MODEL_PATH),
                    "error": str(exc),
                }
            ]
            try:
                save_database()
            except Exception:
                pass
            return

        rows = extract_child_feature_rows(DATABASE)
        if not rows:
            return

        labels, label_source = infer_pseudo_labels(rows)
        bundle = train_models(rows, labels)
        if bundle.get("label_source") != "fallback":
            bundle["label_source"] = label_source
        CHILD_RISK_ML_AVAILABLE = True

        # Save model bundle (best-effort). On Vercel, use /tmp via default path.
        try:
            save_model(bundle, CHILD_RISK_MODEL_PATH)
        except Exception as exc:
            print(f"[O360 Risk] Model save skipped: {exc}")

        CHILD_RISK_MODEL = bundle

        predictions = predict_risks(rows, bundle)
        now_iso = _now_iso()

        prev_latest = {
            str(r.get("childId")): r
            for r in (DATABASE.get("child_risk") or [])
            if isinstance(r, dict) and r.get("childId")
        }

        latest: List[Dict[str, Any]] = []
        run_id = secrets.token_hex(8)

        for pred in predictions:
            child_id = str(pred.get("childId") or "").strip()
            if not child_id:
                continue
            child_name = str(pred.get("childName") or "").strip() or "Unknown"
            risk_level = str(pred.get("riskLevel") or "LOW").strip().upper() or "LOW"
            risk_score = pred.get("riskScore")
            try:
                risk_score_f = float(risk_score)
            except Exception:
                risk_score_f = 0.0

            main_factors = pred.get("mainFactors") or []
            if not isinstance(main_factors, list):
                main_factors = [str(main_factors)]
            main_factors = [str(x) for x in main_factors if str(x).strip()]

            recommended_actions = pred.get("recommendedActions") or []
            if not isinstance(recommended_actions, list):
                recommended_actions = [str(recommended_actions)]
            recommended_actions = [str(x) for x in recommended_actions if str(x).strip()]

            model_info = pred.get("model") if isinstance(pred.get("model"), dict) else {}
            features = pred.get("features") if isinstance(pred.get("features"), dict) else {}

            record = {
                "childId": child_id,
                "riskLevel": risk_level,
                "riskScore": round(risk_score_f, 4),
                "mainFactors": main_factors[:8],
                "recommendedActions": recommended_actions[:8],
                "lastUpdated": now_iso,
                "model": model_info,
            }

            latest.append(record)

            # Append-only history snapshot for auditability (do not delete).
            DATABASE["child_risk_history"].append(
                {
                    **record,
                    "id": secrets.token_hex(10),
                    "runId": run_id,
                    "reason": reason,
                    "childName": child_name,
                    "features": features,
                }
            )

            prev_level = None
            prev = prev_latest.get(child_id)
            if isinstance(prev, dict):
                prev_level = prev.get("riskLevel")
            _create_alert_if_needed(
                child_id=child_id,
                child_name=child_name,
                prev_level=str(prev_level) if prev_level is not None else None,
                new_level=risk_level,
                factors=main_factors,
            )

        DATABASE["child_risk"] = latest
        DATABASE["child_risk_meta"] = [
            {
                "lastRun": now_iso,
                "runId": run_id,
                "reason": reason,
                "modelVersion": bundle.get("version"),
                "labelSource": bundle.get("label_source"),
                "trainedAt": bundle.get("trained_at"),
                "modelPath": str(CHILD_RISK_MODEL_PATH),
                "featureImportance": (bundle.get("feature_importance") or [])[:20],
            }
        ]

        save_database()


def ensure_child_risk_predictions(*, force: bool = False, reason: str = "auto") -> None:
    # If the runtime doesn't have the offline-ML deps installed (e.g., Vercel size constraints),
    # do not repeatedly attempt training on every request.
    if CHILD_RISK_ML_AVAILABLE is False and not force:
        return
    if force or _risk_is_stale():
        recalculate_child_risks(reason=reason)


def _kv_config() -> Optional[Tuple[str, str]]:
    url = (
        (os.environ.get("KV_REST_API_URL") or "").strip()
        or (os.environ.get("UPSTASH_REDIS_REST_URL") or "").strip()
    )
    token = (
        (os.environ.get("KV_REST_API_TOKEN") or "").strip()
        or (os.environ.get("UPSTASH_REDIS_REST_TOKEN") or "").strip()
    )
    if not url or not token:
        return None
    if _looks_like_placeholder(url) or _looks_like_placeholder(token):
        return None
    return (url.rstrip("/"), token)


def _kv_pipeline(commands: List[List[Any]], timeout: float = 8.0) -> List[Dict[str, Any]]:
    cfg = _kv_config()
    if not cfg:
        raise RuntimeError("KV is not configured.")
    base_url, token = cfg
    url = f"{base_url}/pipeline"
    req = urllib.request.Request(
        url,
        data=json.dumps(commands, separators=(",", ":")).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"KV request failed ({exc.code}): {detail}") from None
    except Exception as exc:
        raise RuntimeError(f"KV request failed: {exc}") from None

    parsed = json.loads(body)
    if not isinstance(parsed, list):
        raise RuntimeError("KV response is not a list.")
    out: List[Dict[str, Any]] = []
    for item in parsed:
        if isinstance(item, dict):
            out.append(item)
        else:
            out.append({"result": item})
    errors = [item.get("error") for item in out if item.get("error")]
    if errors:
        raise RuntimeError(f"KV pipeline error: {errors[0]}")
    return out


def _kv_get_db() -> Optional[str]:
    response = _kv_pipeline([["GET", O360_KV_DB_KEY]])
    value = response[0].get("result") if response else None
    if value is None:
        return None
    if isinstance(value, str):
        return value
    return json.dumps(value, ensure_ascii=False)


def _kv_set_db(db_json: str) -> None:
    _kv_pipeline([["SET", O360_KV_DB_KEY, db_json]])


def _is_vercel() -> bool:
    return bool(os.environ.get("VERCEL"))


def _require_persistent_storage_for_writes() -> None:
    # Vercel serverless instances are stateless across cold starts and can run in parallel.
    # A writable `/tmp` file is not a durable database. Require KV for true persistence.
    if _is_vercel() and _kv_config() is None:
        raise HTTPException(
            status_code=503,
            detail=(
                "Persistent database is not configured for Vercel. "
                "Create a Vercel KV store and set KV_REST_API_URL and KV_REST_API_TOKEN, then redeploy."
            ),
        )


def _kv_try_acquire_lock(lock_value: str, ttl_ms: int = 8000) -> bool:
    response = _kv_pipeline([["SET", O360_KV_LOCK_KEY, lock_value, "NX", "PX", int(ttl_ms)]])
    result = response[0].get("result") if response else None
    return result == "OK" or result is True


def _kv_release_lock(lock_value: str) -> None:
    # Best-effort lock release. Not fully atomic, but the TTL prevents deadlocks.
    try:
        response = _kv_pipeline([["GET", O360_KV_LOCK_KEY]])
        current = response[0].get("result") if response else None
        if current == lock_value:
            _kv_pipeline([["DEL", O360_KV_LOCK_KEY]])
    except Exception:
        return


def _db_write(mutator: Callable[[], Any]) -> Any:
    _require_persistent_storage_for_writes()

    # KV mode: use a distributed lock to prevent lost updates across serverless instances.
    if _kv_config() is not None:
        lock_value = secrets.token_hex(16)
        deadline = time.time() + 10.0
        while time.time() < deadline:
            if _kv_try_acquire_lock(lock_value):
                try:
                    with DATA_LOCK:
                        load_database()
                        result = mutator()
                        save_database()
                        return result
                finally:
                    _kv_release_lock(lock_value)
            time.sleep(0.1)
        raise HTTPException(status_code=503, detail="Database is busy. Please retry.")

    # Local file mode: keep modifications + save atomic within this process.
    with DATA_LOCK:
        if not DATABASE_INITIALIZED:
            load_database()
        result = mutator()
        save_database()
        return result


def _normalize_database(data: Any) -> Dict[str, List[Dict[str, Any]]]:
    if not isinstance(data, dict):
        return {k: [] for k in DEFAULT_DATABASE}

    normalized: Dict[str, List[Dict[str, Any]]] = {}
    for key in DEFAULT_DATABASE:
        value = data.get(key, [])
        normalized[key] = value if isinstance(value, list) else []
    return normalized


def load_database() -> None:
    global DATABASE
    global DATABASE_INITIALIZED
    with DATA_LOCK:
        try:
            cfg = _kv_config()
        except Exception:
            cfg = None

        if cfg:
            raw = _kv_get_db()
            if raw:
                try:
                    DATABASE = _normalize_database(json.loads(raw))
                except Exception:
                    DATABASE = {k: [] for k in DEFAULT_DATABASE}
            else:
                # Seed KV from the local JSON file if it exists (useful for migrations).
                if DATA_FILE.exists():
                    try:
                        file_content = json.loads(DATA_FILE.read_text(encoding="utf-8"))
                        DATABASE = _normalize_database(file_content)
                        _kv_set_db(json.dumps(DATABASE, ensure_ascii=False, separators=(",", ":")))
                    except Exception:
                        DATABASE = {k: [] for k in DEFAULT_DATABASE}
                else:
                    DATABASE = {k: [] for k in DEFAULT_DATABASE}

            DATABASE_INITIALIZED = True
            return

        if not DATA_FILE.exists():
            DATABASE_INITIALIZED = True
            return
        try:
            content = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        except Exception:
            # If the file is corrupted, start empty instead of crashing.
            DATABASE = {k: [] for k in DEFAULT_DATABASE}
            DATABASE_INITIALIZED = True
            return
        DATABASE = _normalize_database(content)
        DATABASE_INITIALIZED = True


def save_database() -> None:
    global DATABASE_INITIALIZED
    if not DATABASE_INITIALIZED:
        # Be defensive in serverless environments where lifespan events may not run.
        load_database()

    with DATA_LOCK:
        cfg = _kv_config()
        if cfg:
            _kv_set_db(json.dumps(DATABASE, ensure_ascii=False, separators=(",", ":")))
            return

        DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
        tmp_file = DATA_FILE.with_suffix(DATA_FILE.suffix + ".tmp")
        tmp_file.write_text(json.dumps(DATABASE, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp_file.replace(DATA_FILE)


@api_app.middleware("http")
async def _ensure_database_loaded(request: FastAPIRequest, call_next):
    # In KV mode (Vercel), always reload per-request to avoid stale in-memory state
    # across parallel serverless instances.
    if _kv_config() is not None:
        load_database()
    elif not DATABASE_INITIALIZED:
        load_database()
    # Best-effort daily risk refresh even in serverless environments where
    # startup hooks may not fire reliably.
    try:
        ensure_child_risk_predictions(force=False, reason="request")
    except Exception as exc:
        print(f"[O360 Risk] ensure failed: {exc}")
    return await call_next(request)


@api_app.on_event("startup")
async def _startup() -> None:
    load_database()
    try:
        ensure_child_risk_predictions(force=False, reason="startup")
    except Exception as exc:
        print(f"[O360 Risk] startup ensure failed: {exc}")

# Pydantic Models
class Child(BaseModel):
    id: str
    name: str
    age: int
    dob: str
    medicalCondition: Optional[str] = None
    gender: str
    photo: str
    health: Dict[str, Any]
    education: Dict[str, Any]
    behavior: Dict[str, Any]
    isSponsored: Optional[bool] = False

class AttendanceRecord(BaseModel):
    id: str
    childId: str
    childName: str
    date: str
    status: str
    notes: Optional[str] = None

class Staff(BaseModel):
    id: str
    name: str
    role: str
    specialization: str
    contact: str
    joinedDate: str
    dob: str
    medicalCondition: Optional[str] = None
    photo: str
    healthStatus: Optional[str] = None

class MedicalRecord(BaseModel):
    id: str
    personId: str
    personName: str
    personType: str
    diagnosis: str
    treatment: str
    prescriptions: List[str]
    date: str
    nextCheckup: Optional[str] = None
    severity: str
    cost: float

class Resource(BaseModel):
    id: str
    name: str
    category: str
    stock: int
    unit: str
    usageRate: float
    threshold: int
    usageHistory: Optional[List[Dict[str, Any]]] = None
    prediction: Dict[str, Any]

class StaffRequest(BaseModel):
    id: str
    staffId: str
    staffName: str
    type: str
    subject: str
    description: str
    status: str
    date: str

class Donation(BaseModel):
    id: str
    donorName: str
    amount: float
    date: str
    type: str
    message: Optional[str] = None
    isFlagged: bool
    reason: Optional[str] = None
    sponsorshipPeriod: Optional[str] = None
    targetChildIds: Optional[List[str]] = None

# Endpoints

@api_app.get("/dashboard")
async def get_dashboard():
    # Keep risk predictions reasonably fresh for all dashboards.
    try:
        ensure_child_risk_predictions(force=False, reason="dashboard")
    except Exception as exc:
        print(f"[O360 Risk] dashboard ensure failed: {exc}")

    total_children = len(DATABASE["children"])
    total_staff = len(DATABASE["staff"])
    total_resources = len(DATABASE["resources"])
    total_donations = 0.0
    for donation in DATABASE["donations"]:
        if not isinstance(donation, dict):
            continue
        try:
            total_donations += float(donation.get("amount", 0) or 0)
        except (TypeError, ValueError):
            continue
    kv_configured = _kv_config() is not None
    return {
        "totalChildren": total_children,
        "totalStaff": total_staff,
        "totalResources": total_resources,
        "totalDonations": total_donations,
        "persistence": {
            "mode": ("kv" if kv_configured else "file"),
            "vercel": _is_vercel(),
            "kvConfigured": kv_configured,
            "dataFile": str(DATA_FILE),
        },
        # Full state for frontend sync
        "children": DATABASE["children"],
        "staff": DATABASE["staff"],
        "medicalRecords": DATABASE["medical"],
        "resources": DATABASE["resources"],
        "requests": DATABASE["requests"],
        "attendance": DATABASE["attendance"],
        "donations": DATABASE["donations"],
    }


# --- Child Risk & Well-Being Prediction System (Offline ML) ---

@api_app.get("/risk/children")
async def get_child_risks():
    ensure_child_risk_predictions(force=False, reason="risk_read")

    children = DATABASE.get("children") or []
    child_map = {
        str(c.get("id")): c
        for c in children
        if isinstance(c, dict) and c.get("id")
    }

    risks = DATABASE.get("child_risk") or []
    out: List[Dict[str, Any]] = []
    for r in risks:
        if not isinstance(r, dict):
            continue
        cid = str(r.get("childId") or "").strip()
        if not cid:
            continue
        child = child_map.get(cid) or {}
        out.append(
            {
                **r,
                "childName": str(child.get("name") or "Unknown"),
                "age": child.get("age"),
                "gender": child.get("gender"),
                "healthStatus": (child.get("health") or {}).get("status") if isinstance(child.get("health"), dict) else None,
                "behaviorSentiment": (child.get("behavior") or {}).get("sentiment") if isinstance(child.get("behavior"), dict) else None,
            }
        )

    out.sort(key=lambda x: float(x.get("riskScore") or 0.0), reverse=True)
    return out


@api_app.get("/risk/child/{child_id}")
async def get_child_risk(child_id: str):
    ensure_child_risk_predictions(force=False, reason="risk_read")

    target = str(child_id).strip()
    for r in DATABASE.get("child_risk") or []:
        if isinstance(r, dict) and str(r.get("childId") or "").strip() == target:
            return r
    raise HTTPException(status_code=404, detail="Risk record not found")


@api_app.get("/risk/alerts")
async def get_risk_alerts():
    ensure_child_risk_predictions(force=False, reason="risk_read")
    alerts = DATABASE.get("alerts") or []
    # Return newest-first for UI convenience.
    return list(reversed([a for a in alerts if isinstance(a, dict)]))[:100]


@api_app.get("/risk/meta")
async def get_risk_meta():
    ensure_child_risk_predictions(force=False, reason="risk_read")
    meta = DATABASE.get("child_risk_meta") or []
    if meta and isinstance(meta, list) and isinstance(meta[0], dict):
        return meta[0]
    return {}


@api_app.post("/risk/recalculate")
async def recalculate_risk_system(
    x_o360_system_token: Optional[str] = Header(default=None, alias="X-O360-System-Token"),
):
    expected = (os.environ.get("O360_SYSTEM_TOKEN") or "").strip()
    if not expected:
        raise HTTPException(status_code=400, detail="System token not configured on server.")
    if not x_o360_system_token or not secrets.compare_digest(x_o360_system_token, expected):
        raise HTTPException(status_code=403, detail="Forbidden")

    ensure_child_risk_predictions(force=True, reason="system")
    return {"status": "success"}

@api_app.get("/children")
async def get_children():
    return DATABASE["children"]

@api_app.post("/children")
async def add_child(child: Child):
    def mut():
        DATABASE["children"].append(child.dict())
        try:
            ensure_child_risk_predictions(force=True, reason="child_add")
        except Exception as exc:
            print(f"[O360 Risk] child_add ensure failed: {exc}")
        return {"status": "success"}

    return _db_write(mut)

@api_app.put("/children/{child_id}")
async def update_child(child_id: str, child: Child):
    def mut():
        for i, c in enumerate(DATABASE["children"]):
            if c["id"] == child_id:
                DATABASE["children"][i] = child.dict()
                try:
                    ensure_child_risk_predictions(force=True, reason="child_update")
                except Exception as exc:
                    print(f"[O360 Risk] child_update ensure failed: {exc}")
                return {"status": "success"}
        raise HTTPException(status_code=404, detail="Child not found")

    return _db_write(mut)

@api_app.delete("/children/{child_id}")
async def delete_child(child_id: str):
    def mut():
        DATABASE["children"] = [c for c in DATABASE["children"] if c["id"] != child_id]
        try:
            ensure_child_risk_predictions(force=True, reason="child_delete")
        except Exception as exc:
            print(f"[O360 Risk] child_delete ensure failed: {exc}")
        return {"status": "success"}

    return _db_write(mut)

@api_app.get("/attendance")
async def get_attendance():
    return DATABASE["attendance"]

@api_app.post("/attendance")
async def add_attendance(record: AttendanceRecord):
    def mut():
        DATABASE["attendance"].append(record.dict())
        try:
            ensure_child_risk_predictions(force=True, reason="attendance_add")
        except Exception as exc:
            print(f"[O360 Risk] attendance_add ensure failed: {exc}")
        return {"status": "success"}

    return _db_write(mut)

@api_app.put("/attendance/{record_id}")
async def update_attendance(record_id: str, record: AttendanceRecord):
    def mut():
        for i, r in enumerate(DATABASE["attendance"]):
            if r["id"] == record_id:
                DATABASE["attendance"][i] = record.dict()
                try:
                    ensure_child_risk_predictions(force=True, reason="attendance_update")
                except Exception as exc:
                    print(f"[O360 Risk] attendance_update ensure failed: {exc}")
                return {"status": "success"}
        raise HTTPException(status_code=404, detail="Record not found")

    return _db_write(mut)

@api_app.delete("/attendance/{record_id}")
async def delete_attendance(record_id: str):
    def mut():
        DATABASE["attendance"] = [r for r in DATABASE["attendance"] if r["id"] != record_id]
        try:
            ensure_child_risk_predictions(force=True, reason="attendance_delete")
        except Exception as exc:
            print(f"[O360 Risk] attendance_delete ensure failed: {exc}")
        return {"status": "success"}

    return _db_write(mut)

@api_app.get("/staff")
async def get_staff():
    return DATABASE["staff"]

@api_app.post("/staff")
async def add_staff(member: Staff):
    def mut():
        DATABASE["staff"].append(member.dict())
        return {"status": "success"}

    return _db_write(mut)

@api_app.put("/staff/{staff_id}")
async def update_staff(staff_id: str, member: Staff):
    def mut():
        for i, s in enumerate(DATABASE["staff"]):
            if s["id"] == staff_id:
                DATABASE["staff"][i] = member.dict()
                return {"status": "success"}
        raise HTTPException(status_code=404, detail="Staff not found")

    return _db_write(mut)

@api_app.delete("/staff/{staff_id}")
async def delete_staff(staff_id: str):
    def mut():
        DATABASE["staff"] = [s for s in DATABASE["staff"] if s["id"] != staff_id]
        return {"status": "success"}

    return _db_write(mut)

@api_app.get("/medical")
async def get_medical():
    return DATABASE["medical"]

@api_app.post("/medical")
async def add_medical(record: MedicalRecord):
    def mut():
        DATABASE["medical"].append(record.dict())
        try:
            ensure_child_risk_predictions(force=True, reason="medical_add")
        except Exception as exc:
            print(f"[O360 Risk] medical_add ensure failed: {exc}")
        return {"status": "success"}

    return _db_write(mut)

@api_app.put("/medical/{record_id}")
async def update_medical(record_id: str, record: MedicalRecord):
    def mut():
        for i, r in enumerate(DATABASE["medical"]):
            if r["id"] == record_id:
                DATABASE["medical"][i] = record.dict()
                try:
                    ensure_child_risk_predictions(force=True, reason="medical_update")
                except Exception as exc:
                    print(f"[O360 Risk] medical_update ensure failed: {exc}")
                return {"status": "success"}
        raise HTTPException(status_code=404, detail="Record not found")

    return _db_write(mut)

@api_app.delete("/medical/{record_id}")
async def delete_medical(record_id: str):
    def mut():
        DATABASE["medical"] = [r for r in DATABASE["medical"] if r["id"] != record_id]
        try:
            ensure_child_risk_predictions(force=True, reason="medical_delete")
        except Exception as exc:
            print(f"[O360 Risk] medical_delete ensure failed: {exc}")
        return {"status": "success"}

    return _db_write(mut)

@api_app.get("/resources")
async def get_resources():
    return DATABASE["resources"]

@api_app.post("/resources")
async def add_resource(res: Resource):
    def mut():
        DATABASE["resources"].append(res.dict())
        try:
            ensure_child_risk_predictions(force=True, reason="resource_add")
        except Exception as exc:
            print(f"[O360 Risk] resource_add ensure failed: {exc}")
        return {"status": "success"}

    return _db_write(mut)

@api_app.put("/resources/{res_id}")
async def update_resource(res_id: str, res: Resource):
    def mut():
        for i, r in enumerate(DATABASE["resources"]):
            if r["id"] == res_id:
                DATABASE["resources"][i] = res.dict()
                try:
                    ensure_child_risk_predictions(force=True, reason="resource_update")
                except Exception as exc:
                    print(f"[O360 Risk] resource_update ensure failed: {exc}")
                return {"status": "success"}
        raise HTTPException(status_code=404, detail="Resource not found")

    return _db_write(mut)

@api_app.delete("/resources/{res_id}")
async def delete_resource(res_id: str):
    def mut():
        DATABASE["resources"] = [r for r in DATABASE["resources"] if r["id"] != res_id]
        try:
            ensure_child_risk_predictions(force=True, reason="resource_delete")
        except Exception as exc:
            print(f"[O360 Risk] resource_delete ensure failed: {exc}")
        return {"status": "success"}

    return _db_write(mut)

@api_app.post("/requests")
async def add_request(req: StaffRequest):
    def mut():
        DATABASE["requests"].append(req.dict())
        return {"status": "success"}

    return _db_write(mut)

@api_app.put("/requests/{req_id}")
async def update_request(req_id: str, status: str):
    def mut():
        for i, r in enumerate(DATABASE["requests"]):
            if r["id"] == req_id:
                DATABASE["requests"][i]["status"] = status
                return {"status": "success"}
        raise HTTPException(status_code=404, detail="Request not found")

    return _db_write(mut)

@api_app.delete("/requests/{req_id}")
async def delete_request(req_id: str):
    def mut():
        DATABASE["requests"] = [r for r in DATABASE["requests"] if r["id"] != req_id]
        return {"status": "success"}

    return _db_write(mut)

@api_app.get("/donations")
async def get_donations():
    return DATABASE["donations"]

@api_app.post("/donations")
async def add_donation(donation: Donation):
    def mut():
        for existing in DATABASE["donations"]:
            if isinstance(existing, dict) and existing.get("id") == donation.id:
                return {"status": "exists"}
        DATABASE["donations"].append(donation.dict())
        return {"status": "success"}

    return _db_write(mut)

@api_app.delete("/donations/{donation_id}")
async def delete_donation(donation_id: str):
    def mut():
        DATABASE["donations"] = [d for d in DATABASE["donations"] if d.get("id") != donation_id]
        return {"status": "success"}

    return _db_write(mut)

# PayPal gateway (Orders API)
PAYPAL_TOKEN_LOCK = threading.Lock()
PAYPAL_ACCESS_TOKEN: Optional[str] = None
PAYPAL_TOKEN_EXPIRES_AT: float = 0.0

PAYPAL_PENDING_LOCK = threading.Lock()
PAYPAL_PENDING_ORDER_META: Dict[str, Dict[str, Any]] = {}


def _paypal_base_url() -> str:
    explicit = (os.environ.get("PAYPAL_BASE_URL") or "").strip()
    if explicit:
        return explicit.rstrip("/")

    env = (os.environ.get("PAYPAL_ENV") or "sandbox").strip().lower()
    if env in ("live", "production"):
        return "https://api-m.paypal.com"
    return "https://api-m.sandbox.paypal.com"


def _paypal_currency_default() -> str:
    return (os.environ.get("PAYPAL_CURRENCY") or "INR").strip().upper() or "INR"


def _looks_like_placeholder(value: str) -> bool:
    normalized = value.strip().lower()
    if not normalized:
        return True
    if normalized in {
        "your_paypal_client_id_here",
        "your_paypal_client_secret_here",
        "your_razorpay_key_id_here",
        "your_razorpay_key_secret_here",
        "your_razorpay_webhook_secret_here",
        "placeholder",
        "changeme",
        "change_me",
        "todo",
    }:
        return True
    if "your_paypal_" in normalized:
        return True
    if "your_razorpay_" in normalized:
        return True
    if "placeholder" in normalized:
        return True
    return False


def _paypal_credentials() -> tuple[str, str]:
    client_id = (os.environ.get("PAYPAL_CLIENT_ID") or "").strip()
    client_secret = (os.environ.get("PAYPAL_CLIENT_SECRET") or "").strip()
    if _looks_like_placeholder(client_id) or _looks_like_placeholder(client_secret):
        raise HTTPException(
            status_code=503,
            detail="PayPal is not configured. Set PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET.",
        )
    return client_id, client_secret


def _paypal_refresh_access_token() -> str:
    global PAYPAL_ACCESS_TOKEN, PAYPAL_TOKEN_EXPIRES_AT
    client_id, client_secret = _paypal_credentials()

    token_url = f"{_paypal_base_url()}/v1/oauth2/token"
    basic = base64.b64encode(f"{client_id}:{client_secret}".encode("utf-8")).decode("ascii")
    body = urllib.parse.urlencode({"grant_type": "client_credentials"}).encode("utf-8")

    req = urllib.request.Request(
        token_url,
        data=body,
        headers={
            "Authorization": f"Basic {basic}",
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err = e.read().decode("utf-8", errors="replace")
        raise HTTPException(status_code=502, detail=f"PayPal auth failed ({e.code}). {err[:300]}") from None
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"PayPal auth failed. {str(e)}") from None

    access_token = payload.get("access_token")
    expires_in = payload.get("expires_in")
    if not access_token:
        raise HTTPException(status_code=502, detail="PayPal auth failed. Missing access_token.")

    try:
        ttl = float(expires_in or 0)
    except (TypeError, ValueError):
        ttl = 0.0

    with PAYPAL_TOKEN_LOCK:
        PAYPAL_ACCESS_TOKEN = str(access_token)
        PAYPAL_TOKEN_EXPIRES_AT = time.time() + max(ttl, 0.0)
        return PAYPAL_ACCESS_TOKEN


def _paypal_access_token() -> str:
    with PAYPAL_TOKEN_LOCK:
        token = PAYPAL_ACCESS_TOKEN
        expires_at = PAYPAL_TOKEN_EXPIRES_AT

    if token and time.time() < (expires_at - 60):
        return token

    return _paypal_refresh_access_token()


def _paypal_json_request(method: str, path: str, *, body: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    token = _paypal_access_token()
    url = f"{_paypal_base_url()}{path}"
    data = None if body is None else json.dumps(body).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method=method,
    )

    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        err_raw = e.read().decode("utf-8", errors="replace")
        message = err_raw
        try:
            err_json = json.loads(err_raw)
            message = (
                err_json.get("message")
                or err_json.get("error_description")
                or err_json.get("error")
                or err_raw
            )
        except Exception:
            pass
        raise HTTPException(status_code=502, detail=f"PayPal API error ({e.code}). {str(message)[:300]}") from None
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"PayPal API request failed. {str(e)}") from None


def _iso_date(iso: Optional[str]) -> str:
    if not iso:
        return dt.datetime.utcnow().date().isoformat()
    try:
        return dt.datetime.fromisoformat(iso.replace("Z", "+00:00")).date().isoformat()
    except ValueError:
        return dt.datetime.utcnow().date().isoformat()


def _generate_public_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_urlsafe(10).replace('-', '').replace('_', '')}"


class PayPalCreateOrderRequest(BaseModel):
    amount: float
    currency: Optional[str] = None
    donorName: Optional[str] = None
    type: str = "General Care"
    message: Optional[str] = None
    sponsorshipPeriod: Optional[str] = None
    targetChildIds: Optional[List[str]] = None


class PayPalCaptureOrderRequest(BaseModel):
    orderId: str
    donorName: Optional[str] = None
    type: Optional[str] = None
    message: Optional[str] = None
    sponsorshipPeriod: Optional[str] = None
    targetChildIds: Optional[List[str]] = None


@api_app.get("/paypal/config")
async def paypal_config():
    client_id = (os.environ.get("PAYPAL_CLIENT_ID") or "").strip()
    client_secret = (os.environ.get("PAYPAL_CLIENT_SECRET") or "").strip()
    env = (os.environ.get("PAYPAL_ENV") or "sandbox").strip().lower() or "sandbox"
    currency = _paypal_currency_default()
    configured = not _looks_like_placeholder(client_id) and not _looks_like_placeholder(client_secret)
    return {
        "configured": configured,
        "clientId": client_id if configured else "",
        "environment": env,
        "currency": currency,
    }


@api_app.post("/paypal/create-order")
async def paypal_create_order(payload: PayPalCreateOrderRequest):
    currency = (payload.currency or _paypal_currency_default()).strip().upper()

    try:
        amount_value = float(payload.amount)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid amount.") from None
    if amount_value <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than 0.")

    donation_meta = payload.dict()
    donation_meta["currency"] = currency

    order_body = {
        "intent": "CAPTURE",
        "purchase_units": [
            {
                "reference_id": _generate_public_id("o360"),
                "description": f"OrphanageCare360 donation - {payload.type}",
                "amount": {"currency_code": currency, "value": f"{amount_value:.2f}"},
            }
        ],
        "application_context": {
            "shipping_preference": "NO_SHIPPING",
            "user_action": "PAY_NOW",
        },
    }

    response = _paypal_json_request("POST", "/v2/checkout/orders", body=order_body)
    order_id = response.get("id")
    if not order_id:
        raise HTTPException(status_code=502, detail="PayPal create order failed. Missing order id.")

    with PAYPAL_PENDING_LOCK:
        PAYPAL_PENDING_ORDER_META[str(order_id)] = donation_meta

    return {"id": str(order_id)}


@api_app.post("/paypal/capture-order")
async def paypal_capture_order(payload: PayPalCaptureOrderRequest):
    order_id = payload.orderId.strip()
    if not order_id:
        raise HTTPException(status_code=400, detail="Missing orderId.")

    with PAYPAL_PENDING_LOCK:
        meta = PAYPAL_PENDING_ORDER_META.pop(order_id, None) or {}

    # Allow the client to re-send metadata (e.g. after a server restart).
    fallback = payload.dict()
    fallback.pop("orderId", None)
    for key, value in fallback.items():
        if value is not None:
            meta[key] = value

    response = _paypal_json_request("POST", f"/v2/checkout/orders/{urllib.parse.quote(order_id)}/capture", body={})

    paypal_status = response.get("status") or ""
    if str(paypal_status).upper() != "COMPLETED":
        raise HTTPException(status_code=400, detail=f"PayPal capture not completed (status={paypal_status}).")

    capture: Optional[Dict[str, Any]] = None
    purchase_units = response.get("purchase_units") or []
    if isinstance(purchase_units, list):
        for unit in purchase_units:
            if not isinstance(unit, dict):
                continue
            payments = unit.get("payments") or {}
            captures = payments.get("captures") or []
            if isinstance(captures, list) and captures and isinstance(captures[0], dict):
                capture = captures[0]
                break

    if not capture:
        raise HTTPException(status_code=502, detail="PayPal capture response missing capture details.")

    capture_id = str(capture.get("id") or order_id)
    amount_info = capture.get("amount") or {}
    currency = str(amount_info.get("currency_code") or meta.get("currency") or _paypal_currency_default()).upper()
    value_raw = amount_info.get("value")

    try:
        amount_value = float(value_raw)
    except (TypeError, ValueError):
        try:
            amount_value = float(meta.get("amount") or 0)
        except (TypeError, ValueError):
            amount_value = 0.0

    donation = {
        "id": capture_id,
        "donorName": meta.get("donorName") or "PayPal Donor",
        "amount": amount_value,
        "date": _iso_date(capture.get("create_time") or response.get("update_time") or response.get("create_time")),
        "type": meta.get("type") or "General Care",
        "message": meta.get("message"),
        "isFlagged": False,
        "reason": None,
        "sponsorshipPeriod": meta.get("sponsorshipPeriod"),
        "targetChildIds": meta.get("targetChildIds"),
        "paymentProvider": "paypal",
        "paypalOrderId": order_id,
        "paypalCaptureId": capture_id,
        "currency": currency,
    }

    def mut():
        already_saved = any(
            isinstance(existing, dict) and (
                existing.get("id") == donation["id"]
                or existing.get("paypalCaptureId") == donation["paypalCaptureId"]
            )
            for existing in DATABASE["donations"]
        )
        if not already_saved:
            DATABASE["donations"].append(donation)

    _db_write(mut)

    return {"status": "success", "donation": donation}

# Razorpay gateway (UPI + webhook)
def _razorpay_base_url() -> str:
    return (os.environ.get("RAZORPAY_BASE_URL") or "https://api.razorpay.com").strip().rstrip("/")


def _razorpay_currency_default() -> str:
    return (os.environ.get("RAZORPAY_CURRENCY") or "INR").strip().upper() or "INR"


def _razorpay_credentials() -> tuple[str, str]:
    key_id = (os.environ.get("RAZORPAY_KEY_ID") or "").strip()
    key_secret = (os.environ.get("RAZORPAY_KEY_SECRET") or "").strip()
    if _looks_like_placeholder(key_id) or _looks_like_placeholder(key_secret):
        raise HTTPException(
            status_code=503,
            detail="Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.",
        )
    return key_id, key_secret


def _razorpay_auth_header() -> str:
    key_id, key_secret = _razorpay_credentials()
    basic = base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
    return f"Basic {basic}"


def _razorpay_json_request(method: str, path: str, *, body: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    url = f"{_razorpay_base_url()}{path}"
    data = None if body is None else json.dumps(body).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Authorization": _razorpay_auth_header(),
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method=method,
    )

    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        err_raw = e.read().decode("utf-8", errors="replace")
        message = err_raw
        try:
            err_json = json.loads(err_raw)
            message = err_json.get("error", {}).get("description") or err_json.get("message") or err_raw
        except Exception:
            pass
        raise HTTPException(status_code=502, detail=f"Razorpay API error ({e.code}). {str(message)[:300]}") from None
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Razorpay API request failed. {str(e)}") from None


def _inr_to_paise(amount: float) -> int:
    try:
        decimal_amount = Decimal(str(amount))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid amount.") from None
    if decimal_amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be greater than 0.")
    paise = (decimal_amount * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    return int(paise)


def _date_from_unix_ts(ts: Any) -> str:
    try:
        value = int(ts)
    except (TypeError, ValueError):
        return dt.datetime.utcnow().date().isoformat()
    return dt.datetime.utcfromtimestamp(value).date().isoformat()


def _extract_o360_notes(notes: Any) -> Dict[str, Any]:
    if not isinstance(notes, dict):
        return {}

    donor_name = notes.get("o360_donorName") or notes.get("donorName")
    donation_type = notes.get("o360_type") or notes.get("type")
    message = notes.get("o360_message") or notes.get("message")
    sponsorship_period = notes.get("o360_sponsorshipPeriod") or notes.get("sponsorshipPeriod")

    target_child_ids: Optional[List[str]] = None
    raw_target = notes.get("o360_targetChildIds") or notes.get("targetChildIds")
    if isinstance(raw_target, str) and raw_target.strip():
        try:
            decoded = json.loads(raw_target)
            if isinstance(decoded, list):
                target_child_ids = [str(x) for x in decoded]
        except Exception:
            target_child_ids = None

    return {
        "donorName": donor_name,
        "type": donation_type,
        "message": message,
        "sponsorshipPeriod": sponsorship_period,
        "targetChildIds": target_child_ids,
    }


class RazorpayCreateOrderRequest(BaseModel):
    amount: float
    currency: Optional[str] = None
    donorName: Optional[str] = None
    type: str = "General Care"
    message: Optional[str] = None
    sponsorshipPeriod: Optional[str] = None
    targetChildIds: Optional[List[str]] = None


class RazorpayVerifyPaymentRequest(BaseModel):
    orderId: str
    paymentId: str
    signature: str


@api_app.get("/razorpay/config")
async def razorpay_config():
    key_id = (os.environ.get("RAZORPAY_KEY_ID") or "").strip()
    key_secret = (os.environ.get("RAZORPAY_KEY_SECRET") or "").strip()
    currency = _razorpay_currency_default()
    configured = not _looks_like_placeholder(key_id) and not _looks_like_placeholder(key_secret)
    return {
        "configured": configured,
        "keyId": key_id if configured else "",
        "currency": currency,
    }


@api_app.post("/razorpay/create-order")
async def razorpay_create_order(payload: RazorpayCreateOrderRequest):
    key_id, _ = _razorpay_credentials()
    currency = (payload.currency or _razorpay_currency_default()).strip().upper()
    amount_paise = _inr_to_paise(payload.amount)

    notes: Dict[str, str] = {}
    if payload.donorName:
        notes["o360_donorName"] = payload.donorName[:250]
    if payload.type:
        notes["o360_type"] = str(payload.type)[:250]
    if payload.message:
        notes["o360_message"] = str(payload.message)[:500]
    if payload.sponsorshipPeriod:
        notes["o360_sponsorshipPeriod"] = str(payload.sponsorshipPeriod)[:100]
    if payload.targetChildIds:
        notes["o360_targetChildIds"] = json.dumps([str(x) for x in payload.targetChildIds])[:500]

    order_body = {
        "amount": amount_paise,
        "currency": currency,
        "receipt": _generate_public_id("o360"),
        "payment_capture": 1,
        "notes": notes,
    }

    response = _razorpay_json_request("POST", "/v1/orders", body=order_body)
    order_id = response.get("id")
    if not order_id:
        raise HTTPException(status_code=502, detail="Razorpay create order failed. Missing order id.")

    return {
        "orderId": str(order_id),
        "keyId": key_id,
        "amount": response.get("amount") or amount_paise,
        "currency": response.get("currency") or currency,
    }


@api_app.post("/razorpay/verify-payment")
async def razorpay_verify_payment(payload: RazorpayVerifyPaymentRequest):
    order_id = payload.orderId.strip()
    payment_id = payload.paymentId.strip()
    signature = payload.signature.strip()
    if not order_id or not payment_id or not signature:
        raise HTTPException(status_code=400, detail="Missing orderId/paymentId/signature.")

    _, key_secret = _razorpay_credentials()
    message = f"{order_id}|{payment_id}".encode("utf-8")
    expected = hmac.new(key_secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
    if not secrets.compare_digest(expected, signature):
        raise HTTPException(status_code=400, detail="Invalid Razorpay signature.")

    payment = _razorpay_json_request("GET", f"/v1/payments/{urllib.parse.quote(payment_id)}")
    if str(payment.get("order_id") or "") != order_id:
        raise HTTPException(status_code=400, detail="Payment does not match order.")

    status = str(payment.get("status") or "").lower()
    captured = bool(payment.get("captured"))
    if status != "captured" and not captured:
        raise HTTPException(status_code=400, detail=f"Payment not captured (status={status}).")

    order = _razorpay_json_request("GET", f"/v1/orders/{urllib.parse.quote(order_id)}")
    meta = _extract_o360_notes(order.get("notes"))

    amount_paise = payment.get("amount") or 0
    try:
        amount_value = float(amount_paise) / 100.0
    except (TypeError, ValueError):
        amount_value = 0.0

    donation = {
        "id": payment_id,
        "donorName": meta.get("donorName") or "UPI Donor",
        "amount": amount_value,
        "date": _date_from_unix_ts(payment.get("created_at")),
        "type": meta.get("type") or "General Care",
        "message": meta.get("message"),
        "isFlagged": False,
        "reason": None,
        "sponsorshipPeriod": meta.get("sponsorshipPeriod"),
        "targetChildIds": meta.get("targetChildIds"),
        "paymentProvider": "razorpay",
        "razorpayOrderId": order_id,
        "razorpayPaymentId": payment_id,
        "razorpayMethod": payment.get("method"),
        "currency": (payment.get("currency") or _razorpay_currency_default()),
    }

    def mut():
        already_saved = any(
            isinstance(existing, dict) and (
                existing.get("id") == donation["id"]
                or existing.get("razorpayPaymentId") == donation["razorpayPaymentId"]
            )
            for existing in DATABASE["donations"]
        )
        if not already_saved:
            DATABASE["donations"].append(donation)

    _db_write(mut)

    return {"status": "success", "donation": donation}


@api_app.post("/razorpay/webhook")
async def razorpay_webhook(request: FastAPIRequest):
    secret = (os.environ.get("RAZORPAY_WEBHOOK_SECRET") or "").strip()
    if _looks_like_placeholder(secret):
        raise HTTPException(status_code=503, detail="Webhook secret is not configured.")

    signature = request.headers.get("X-Razorpay-Signature") or request.headers.get("x-razorpay-signature")
    if not signature:
        raise HTTPException(status_code=400, detail="Missing X-Razorpay-Signature header.")

    body = await request.body()
    expected = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    if not secrets.compare_digest(expected, signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature.")

    try:
        payload = json.loads(body.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload.") from None

    event = str(payload.get("event") or "")
    root = payload.get("payload") or {}
    payment_entity = (root.get("payment") or {}).get("entity") or {}
    order_entity = (root.get("order") or {}).get("entity") or {}

    if not isinstance(payment_entity, dict):
        payment_entity = {}
    if not isinstance(order_entity, dict):
        order_entity = {}

    if event != "payment.captured":
        return {"status": "ignored", "event": event}

    payment_id = str(payment_entity.get("id") or "").strip()
    order_id = str(payment_entity.get("order_id") or order_entity.get("id") or "").strip()
    if not payment_id or not order_id:
        return {"status": "ignored", "event": event}

    amount_paise = payment_entity.get("amount") or 0
    try:
        amount_value = float(amount_paise) / 100.0
    except (TypeError, ValueError):
        amount_value = 0.0

    meta = _extract_o360_notes(order_entity.get("notes") or {})

    donation = {
        "id": payment_id,
        "donorName": meta.get("donorName") or "UPI Donor",
        "amount": amount_value,
        "date": _date_from_unix_ts(payment_entity.get("created_at")),
        "type": meta.get("type") or "General Care",
        "message": meta.get("message"),
        "isFlagged": False,
        "reason": None,
        "sponsorshipPeriod": meta.get("sponsorshipPeriod"),
        "targetChildIds": meta.get("targetChildIds"),
        "paymentProvider": "razorpay",
        "razorpayOrderId": order_id,
        "razorpayPaymentId": payment_id,
        "razorpayMethod": payment_entity.get("method"),
        "currency": (payment_entity.get("currency") or _razorpay_currency_default()),
        "source": "razorpay_webhook",
    }

    def mut():
        already_saved = any(
            isinstance(existing, dict) and (
                existing.get("id") == donation["id"]
                or existing.get("razorpayPaymentId") == donation["razorpayPaymentId"]
            )
            for existing in DATABASE["donations"]
        )
        if not already_saved:
            DATABASE["donations"].append(donation)

    _db_write(mut)

    return {"status": "success"}

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)
