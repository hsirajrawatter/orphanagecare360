from __future__ import annotations

import datetime as dt
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np
from joblib import dump as joblib_dump
from joblib import load as joblib_load
from sklearn.decomposition import PCA
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import MaxAbsScaler, StandardScaler

RiskLevel = str  # "LOW" | "MEDIUM" | "HIGH"


@dataclass(frozen=True)
class ChildFeatureRow:
    child_id: str
    child_name: str
    features: Dict[str, Any]


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        if value is None:
            return default
        if isinstance(value, bool):
            return float(value)
        return float(value)
    except Exception:
        return default


def _safe_int(value: Any, default: int = 0) -> int:
    try:
        if value is None:
            return default
        if isinstance(value, bool):
            return int(value)
        return int(float(value))
    except Exception:
        return default


def _parse_date(value: Any) -> Optional[dt.date]:
    if not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw:
        return None
    raw = raw[:10]
    try:
        return dt.date.fromisoformat(raw)
    except Exception:
        return None


def _days_between(a: dt.date, b: dt.date) -> int:
    return (a - b).days


def _window(records: Iterable[Dict[str, Any]], *, start: dt.date, end: dt.date, date_key: str = "date") -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for r in records:
        d = _parse_date(r.get(date_key))
        if d is None:
            continue
        if start <= d <= end:
            out.append(r)
    return out


def _count_consecutive_absences(records: Sequence[Dict[str, Any]]) -> int:
    # Count the *current* consecutive absences ending at the most recent record.
    if not records:
        return 0
    ordered = sorted(records, key=lambda r: str(r.get("date") or ""))
    streak = 0
    for r in reversed(ordered):
        status = str(r.get("status") or "").strip()
        if status.lower() == "absent":
            streak += 1
            continue
        break
    return streak


def _attendance_percentage(records: Sequence[Dict[str, Any]]) -> float:
    if not records:
        return 0.0
    present = 0
    total = 0
    for r in records:
        status = str(r.get("status") or "").strip().lower()
        if not status:
            continue
        total += 1
        if status in {"present", "late"}:
            present += 1
    if total <= 0:
        return 0.0
    return (present / total) * 100.0


def _notes_count(records: Sequence[Dict[str, Any]]) -> int:
    count = 0
    for r in records:
        note = r.get("notes")
        if isinstance(note, str) and note.strip():
            count += 1
    return count


def _extract_food_shortage_signals(resources: Sequence[Dict[str, Any]]) -> Dict[str, int]:
    critical_any = 0
    critical_food = 0
    for res in resources:
        try:
            category = str(res.get("category") or "").strip()
            stock = _safe_float(res.get("stock"), 0.0)
            threshold = _safe_float(res.get("threshold"), 0.0)
            prediction = res.get("prediction") or {}
            days_remaining = None
            if isinstance(prediction, dict):
                dr = prediction.get("daysRemaining")
                if dr is not None:
                    try:
                        days_remaining = int(dr)
                    except Exception:
                        days_remaining = None
            is_critical = False
            if days_remaining is not None:
                is_critical = days_remaining < 3
            else:
                is_critical = stock <= threshold

            if is_critical:
                critical_any += 1
                if category.lower() == "food":
                    critical_food += 1
        except Exception:
            continue
    return {
        "resource_critical_count_now": int(critical_any),
        "food_shortage_count_now": int(critical_food),
        "food_shortage_flag_now": int(1 if critical_food > 0 else 0),
    }


def _bmi_category(bmi: float) -> str:
    # Simple, explainable categorization used as a model feature.
    if bmi <= 0:
        return "unknown"
    if bmi < 16:
        return "severe_underweight"
    if bmi < 18.5:
        return "underweight"
    if bmi < 25:
        return "normal"
    if bmi < 30:
        return "overweight"
    return "obese"


def _health_status_ordinal(status: str) -> int:
    s = (status or "").strip().lower()
    if s == "critical":
        return 2
    if s in {"at risk", "atrisk", "risk"}:
        return 1
    return 0


def _text_matches_any(text: str, needles: Sequence[str]) -> bool:
    lowered = text.lower()
    return any(n in lowered for n in needles)


def extract_child_feature_rows(
    database: Dict[str, List[Dict[str, Any]]],
    *,
    as_of: Optional[dt.date] = None,
) -> List[ChildFeatureRow]:
    """Builds a per-child feature vector using only persisted DB values."""
    today = as_of or dt.datetime.utcnow().date()

    children = database.get("children", [])
    attendance_all = database.get("attendance", [])
    medical_all = database.get("medical", [])
    resources_all = database.get("resources", [])
    history_all = database.get("child_risk_history", [])

    resource_signals = _extract_food_shortage_signals(resources_all)

    rows: List[ChildFeatureRow] = []

    # Pre-index medical and attendance for speed.
    attendance_by_child: Dict[str, List[Dict[str, Any]]] = {}
    for rec in attendance_all:
        cid = str(rec.get("childId") or "").strip()
        if not cid:
            continue
        attendance_by_child.setdefault(cid, []).append(rec)

    medical_by_child: Dict[str, List[Dict[str, Any]]] = {}
    for rec in medical_all:
        if str(rec.get("personType") or "").strip().lower() != "child":
            continue
        cid = str(rec.get("personId") or "").strip()
        if not cid:
            continue
        medical_by_child.setdefault(cid, []).append(rec)

    history_by_child: Dict[str, List[Dict[str, Any]]] = {}
    for rec in history_all:
        cid = str(rec.get("childId") or "").strip()
        if not cid:
            continue
        history_by_child.setdefault(cid, []).append(rec)

    for child in children:
        child_id = str(child.get("id") or "").strip()
        if not child_id:
            continue
        child_name = str(child.get("name") or "").strip() or "Unknown"

        health = child.get("health") or {}
        education = child.get("education") or {}
        behavior = child.get("behavior") or {}

        age = _safe_int(child.get("age"), 0)
        gender = str(child.get("gender") or "Unknown").strip() or "Unknown"
        is_sponsored = 1 if bool(child.get("isSponsored")) else 0

        bmi = _safe_float(health.get("bmi"), 0.0)
        health_status = str(health.get("status") or "Normal").strip() or "Normal"

        # Attendance features (30d window + previous 30d for trend)
        att_records = attendance_by_child.get(child_id, [])
        window_end = today
        window_start = today - dt.timedelta(days=29)
        prev_end = window_start - dt.timedelta(days=1)
        prev_start = prev_end - dt.timedelta(days=29)
        att_30 = _window(att_records, start=window_start, end=window_end, date_key="date")
        att_prev = _window(att_records, start=prev_start, end=prev_end, date_key="date")

        att_pct_30 = _attendance_percentage(att_30)
        att_pct_prev = _attendance_percentage(att_prev)
        att_trend = att_pct_30 - att_pct_prev
        consecutive_absences = _count_consecutive_absences(att_30)
        notes_count = _notes_count(att_30)

        # Fallback: if no attendance records exist, use the child's stored education.attendance.
        if len(att_30) == 0 and len(att_prev) == 0:
            att_pct_30 = _safe_float(education.get("attendance"), 0.0)
            att_trend = 0.0
            consecutive_absences = 0
            notes_count = 0

        # Medical/health alerts (90d window)
        med_records = medical_by_child.get(child_id, [])
        med_90 = _window(med_records, start=today - dt.timedelta(days=89), end=today, date_key="date")
        health_alert_count = len(med_90)
        fever_alert_count = 0
        malnutrition_flag = 0
        for r in med_90:
            diag = str(r.get("diagnosis") or "")
            treatment = str(r.get("treatment") or "")
            prescriptions = r.get("prescriptions") or []
            if not isinstance(prescriptions, list):
                prescriptions = []
            pres_text = " ".join(str(x) for x in prescriptions)
            combined = f"{diag} {treatment} {pres_text}".strip()
            if combined:
                if _text_matches_any(combined, ("fever", "pyrexia")):
                    fever_alert_count += 1
                if _text_matches_any(combined, ("malnutrition", "underweight", "anemia", "anaemia")):
                    malnutrition_flag = 1

        if bmi > 0 and bmi < 18.5:
            malnutrition_flag = 1

        health_alert_frequency = health_alert_count / 3.0  # per-month approx over 90 days

        # Education
        avg_test_score = _safe_float(education.get("marks"), 0.0)
        learning_level = str(education.get("level") or "Unknown").strip() or "Unknown"

        # Trend features from stored history (if available).
        recent_score_trend = 0.0
        negative_behavior_count_30d = 0
        food_shortage_days_30d = 0
        prev_rows = sorted(
            history_by_child.get(child_id, []),
            key=lambda r: str(r.get("lastUpdated") or ""),
        )
        if prev_rows:
            last = prev_rows[-1]
            last_features = (last.get("features") or {}) if isinstance(last.get("features"), dict) else {}
            recent_score_trend = avg_test_score - _safe_float(last_features.get("avg_test_score"), avg_test_score)

            # Behavior history over last 30 days
            cutoff = today - dt.timedelta(days=29)
            for hr in prev_rows:
                d = _parse_date(hr.get("lastUpdated"))
                if d is None or d < cutoff:
                    continue
                sent = str((hr.get("features") or {}).get("behavior_sentiment") or "")
                if sent and sent.strip().lower() != "normal":
                    negative_behavior_count_30d += 1

                if _safe_int((hr.get("features") or {}).get("food_shortage_flag_now"), 0) == 1:
                    food_shortage_days_30d += 1

        # Behavior
        behavior_sentiment = str(behavior.get("sentiment") or "Normal").strip() or "Normal"
        behavior_score = _safe_float(behavior.get("score"), 0.0)
        stress_flag = 1 if behavior_sentiment.strip().lower() in {"stress", "aggression"} else 0

        features: Dict[str, Any] = {
            # Demographics
            "age": age,
            "gender": gender,
            "is_sponsored": is_sponsored,
            # Attendance
            "attendance_percentage_30d": float(round(att_pct_30, 2)),
            "consecutive_absences_30d": consecutive_absences,
            "monthly_attendance_trend": float(round(att_trend, 2)),
            "caretaker_notes_frequency": notes_count,
            # Health
            "bmi": float(round(bmi, 2)),
            "bmi_category": _bmi_category(bmi),
            "health_status": health_status,
            "fever_alert_count": fever_alert_count,
            "malnutrition_flag": malnutrition_flag,
            "health_alert_frequency": float(round(health_alert_frequency, 3)),
            # Education
            "average_test_score": float(round(avg_test_score, 2)),
            "recent_score_trend": float(round(recent_score_trend, 2)),
            "learning_level": learning_level,
            # Behavior
            "sentiment_score": float(round(behavior_score, 2)),
            "behavior_sentiment": behavior_sentiment,
            "negative_behavior_count": negative_behavior_count_30d,
            "stress_flags": stress_flag,
            # Care signals
            "food_shortage_days": food_shortage_days_30d,
            **resource_signals,
        }

        # Normalize booleans as ints for stable ML input.
        for key in ("is_sponsored", "malnutrition_flag", "stress_flags", "food_shortage_flag_now"):
            features[key] = _safe_int(features.get(key), 0)

        rows.append(ChildFeatureRow(child_id=child_id, child_name=child_name, features=features))

    return rows


def infer_pseudo_labels(rows: Sequence[ChildFeatureRow]) -> Tuple[List[RiskLevel], str]:
    """Infer LOW/MEDIUM/HIGH labels from the current dataset when no ground-truth labels exist.

    This uses PCA on standardized numeric signals to create a data-driven "risk axis"
    and then splits children into tertiles (LOW/MEDIUM/HIGH). If the dataset is too
    small to be meaningful, it falls back to an explainable health-status mapping.
    """
    if len(rows) < 3:
        labels: List[RiskLevel] = []
        for r in rows:
            hs = str(r.features.get("health_status") or "Normal")
            ord_ = _health_status_ordinal(hs)
            labels.append("HIGH" if ord_ == 2 else ("MEDIUM" if ord_ == 1 else "LOW"))
        return labels, "health_status_fallback"

    numeric_keys = [
        "attendance_percentage_30d",
        "consecutive_absences_30d",
        "monthly_attendance_trend",
        "average_test_score",
        "recent_score_trend",
        "bmi",
        "fever_alert_count",
        "health_alert_frequency",
        "sentiment_score",
        "negative_behavior_count",
        "stress_flags",
        "caretaker_notes_frequency",
        "food_shortage_days",
        "food_shortage_count_now",
        "resource_critical_count_now",
    ]

    X = np.array([[float(_safe_float(r.features.get(k), 0.0)) for k in numeric_keys] for r in rows], dtype=float)
    scaler = StandardScaler()
    Xs = scaler.fit_transform(X)

    pca = PCA(n_components=1, random_state=42)
    scores = pca.fit_transform(Xs).reshape(-1)

    # Orient so that higher scores correlate with worse (non-normal) health status when possible.
    hs_ord = np.array([_health_status_ordinal(str(r.features.get("health_status") or "")) for r in rows], dtype=float)
    if np.std(hs_ord) > 0 and np.std(scores) > 0:
        corr = float(np.corrcoef(scores, hs_ord)[0, 1])
        if np.isfinite(corr) and corr < 0:
            scores = -scores

    q1, q2 = np.quantile(scores, [1 / 3, 2 / 3])
    if not np.isfinite(q1) or not np.isfinite(q2) or q1 == q2:
        # Degenerate case: use the fallback mapping.
        labels: List[RiskLevel] = []
        for r in rows:
            ord_ = _health_status_ordinal(str(r.features.get("health_status") or "Normal"))
            labels.append("HIGH" if ord_ == 2 else ("MEDIUM" if ord_ == 1 else "LOW"))
        return labels, "health_status_fallback"

    labels_out: List[RiskLevel] = []
    for s in scores:
        if s <= q1:
            labels_out.append("LOW")
        elif s <= q2:
            labels_out.append("MEDIUM")
        else:
            labels_out.append("HIGH")
    return labels_out, "pca_tertiles"


def train_models(
    rows: Sequence[ChildFeatureRow],
    labels: Sequence[RiskLevel],
    *,
    random_state: int = 42,
) -> Dict[str, Any]:
    """Train offline scikit-learn models from current DB state."""
    if len(rows) != len(labels):
        raise ValueError("rows/labels length mismatch")

    X = [r.features for r in rows]
    y = [str(x).upper() for x in labels]
    unique = sorted(set(y))

    # If the dataset is too small / degenerate, return a lightweight bundle without classifiers.
    if len(unique) < 2 or len(y) < 5:
        return {
            "version": "o360-child-risk-v1",
            "trained_at": dt.datetime.utcnow().isoformat(timespec="seconds") + "Z",
            "label_source": "fallback",
            "classes": unique,
            "rf": None,
            "lr": None,
            "feature_importance": [],
        }

    rf = Pipeline(
        steps=[
            ("vectorizer", DictVectorizer(sparse=True)),
            ("scaler", MaxAbsScaler()),
            (
                "model",
                RandomForestClassifier(
                    n_estimators=300,
                    random_state=random_state,
                    class_weight="balanced_subsample",
                    min_samples_leaf=1,
                ),
            ),
        ]
    )
    lr = Pipeline(
        steps=[
            ("vectorizer", DictVectorizer(sparse=True)),
            ("scaler", MaxAbsScaler()),
            (
                "model",
                LogisticRegression(
                    max_iter=2000,
                    class_weight="balanced",
                    multi_class="auto",
                    random_state=random_state,
                ),
            ),
        ]
    )

    rf.fit(X, y)
    lr.fit(X, y)

    classes = list(rf.named_steps["model"].classes_)
    feature_importance: List[Dict[str, Any]] = []
    try:
        vec: DictVectorizer = rf.named_steps["vectorizer"]
        model: RandomForestClassifier = rf.named_steps["model"]
        names = vec.get_feature_names_out()
        importances = getattr(model, "feature_importances_", None)
        if importances is not None and len(importances) == len(names):
            pairs = sorted(zip(importances, names), key=lambda x: float(x[0]), reverse=True)
            feature_importance = [
                {"feature": str(name), "importance": float(imp)}
                for imp, name in pairs[:40]
                if float(imp) > 0
            ]
    except Exception:
        feature_importance = []

    return {
        "version": "o360-child-risk-v1",
        "trained_at": dt.datetime.utcnow().isoformat(timespec="seconds") + "Z",
        "label_source": "ml",
        "classes": classes,
        "rf": rf,
        "lr": lr,
        "feature_importance": feature_importance,
    }


def save_model(bundle: Dict[str, Any], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    joblib_dump(bundle, path)


def load_model(path: Path) -> Dict[str, Any]:
    return joblib_load(path)


def _severity_value(level: RiskLevel) -> float:
    lvl = str(level).upper()
    if lvl == "HIGH":
        return 1.0
    if lvl == "MEDIUM":
        return 0.5
    return 0.0


def _humanize_factor(feature_name: str, raw_features: Dict[str, Any]) -> str:
    # DictVectorizer encodes categoricals as "key=value". Numerics stay as "key".
    if "=" in feature_name:
        key, val = feature_name.split("=", 1)
        if key == "health_status":
            return f"Health status: {val}"
        if key == "behavior_sentiment":
            return f"Behavior: {val}"
        if key == "bmi_category":
            return f"BMI category: {val.replace('_', ' ')}"
        if key == "learning_level":
            return f"Learning level: {val}"
        if key == "gender":
            return f"Gender: {val}"
        return f"{key.replace('_', ' ').title()}: {val}"

    key = feature_name
    val = raw_features.get(key)
    if key == "attendance_percentage_30d":
        return f"Attendance (30d): {float(_safe_float(val)):.1f}%"
    if key == "monthly_attendance_trend":
        return f"Attendance trend: {float(_safe_float(val)):+.1f} pts"
    if key == "consecutive_absences_30d":
        return f"Consecutive absences (30d): {_safe_int(val)}"
    if key == "average_test_score":
        return f"Average test score: {float(_safe_float(val)):.1f}"
    if key == "recent_score_trend":
        return f"Recent score trend: {float(_safe_float(val)):+.1f}"
    if key == "bmi":
        return f"BMI: {float(_safe_float(val)):.1f}"
    if key == "fever_alert_count":
        return f"Fever alerts (90d): {_safe_int(val)}"
    if key == "health_alert_frequency":
        return f"Health alert frequency: {float(_safe_float(val)):.2f}/mo"
    if key == "sentiment_score":
        return f"Behavior severity score: {float(_safe_float(val)):.1f}"
    if key == "negative_behavior_count":
        return f"Negative behavior flags (30d): {_safe_int(val)}"
    if key == "caretaker_notes_frequency":
        return f"Caretaker notes (30d): {_safe_int(val)}"
    if key == "food_shortage_count_now":
        return f"Food items in shortage: {_safe_int(val)}"
    if key == "resource_critical_count_now":
        return f"Critical inventory items: {_safe_int(val)}"
    if key == "malnutrition_flag":
        return "Possible malnutrition flag"
    if key == "stress_flags":
        return "Stress / aggression flag"
    return f"{key.replace('_', ' ').title()}: {val}"


def _recommended_actions(features: Dict[str, Any], risk_level: RiskLevel) -> List[str]:
    actions: List[str] = []

    att = _safe_float(features.get("attendance_percentage_30d"), 0.0)
    streak = _safe_int(features.get("consecutive_absences_30d"), 0)
    marks = _safe_float(features.get("average_test_score"), 0.0)
    health_status = str(features.get("health_status") or "")
    fever = _safe_int(features.get("fever_alert_count"), 0)
    malnutrition = _safe_int(features.get("malnutrition_flag"), 0)
    stress = _safe_int(features.get("stress_flags"), 0)
    food_shortage = _safe_int(features.get("food_shortage_flag_now"), 0)

    if risk_level.upper() == "HIGH":
        actions.append("Immediate multi-disciplinary review (caretaker + doctor + teacher).")

    if att and att < 75 or streak >= 3:
        actions.append("Attendance intervention: contact caretaker/guardian, identify barriers, and set a 2-week follow-up.")
    if marks and marks < 50:
        actions.append("Academic support: assign remedial plan and weekly teacher check-ins.")
    if _health_status_ordinal(health_status) >= 1 or fever > 0:
        actions.append("Health review: schedule medical check-up and monitor vitals for 7 days.")
    if malnutrition == 1:
        actions.append("Nutrition support: diet review + supplementation plan (track weight weekly).")
    if stress == 1:
        actions.append("Behavioral support: counseling session and daily caregiver check-ins.")
    if food_shortage == 1:
        actions.append("Care signal: prioritize food inventory restock to maintain consistent meals.")

    # Keep list short and deduplicated.
    deduped: List[str] = []
    seen = set()
    for a in actions:
        if a not in seen:
            seen.add(a)
            deduped.append(a)
    return deduped[:6]


def predict_risks(
    rows: Sequence[ChildFeatureRow],
    bundle: Dict[str, Any],
    *,
    top_k_factors: int = 5,
) -> List[Dict[str, Any]]:
    rf: Optional[Pipeline] = bundle.get("rf")
    lr: Optional[Pipeline] = bundle.get("lr")

    X = [r.features for r in rows]

    # Fallback path: if we couldn't train, use inferred labels from current health status.
    if rf is None:
        inferred, _ = infer_pseudo_labels(rows)
        out: List[Dict[str, Any]] = []
        for row, lvl in zip(rows, inferred):
            actions = _recommended_actions(row.features, lvl)
            out.append(
                {
                    "childId": row.child_id,
                    "childName": row.child_name,
                    "riskLevel": lvl,
                    "riskScore": float(_severity_value(lvl)),
                    "mainFactors": [
                        _humanize_factor("health_status=" + str(row.features.get("health_status") or "Normal"), row.features)
                    ],
                    "recommendedActions": actions,
                    "model": {"type": "fallback", "version": bundle.get("version"), "trainedAt": bundle.get("trained_at")},
                    "features": row.features,
                }
            )
        return out

    proba = rf.predict_proba(X)
    classes = list(rf.named_steps["model"].classes_)

    out: List[Dict[str, Any]] = []
    for idx, row in enumerate(rows):
        row_proba = proba[idx]
        class_to_prob = {str(c): float(p) for c, p in zip(classes, row_proba)}
        pred_level: RiskLevel = str(rf.predict([row.features])[0])

        risk_score = 0.0
        for level, p in class_to_prob.items():
            risk_score += p * _severity_value(level)

        # Explainability: use LR per-sample contributions when available; otherwise global-ish RF factors.
        factors: List[str] = []
        if lr is not None:
            vectorizer: DictVectorizer = lr.named_steps["vectorizer"]
            scaler: MaxAbsScaler = lr.named_steps["scaler"]
            model: LogisticRegression = lr.named_steps["model"]

            x_raw = vectorizer.transform([row.features])
            x_scaled = scaler.transform(x_raw)
            lr_classes = list(model.classes_)
            try:
                class_index = lr_classes.index(pred_level)
            except ValueError:
                class_index = int(np.argmax(model.predict_proba([row.features])[0]))

            coef = model.coef_[class_index]
            # Only consider non-zero features for this sample.
            x_coo = x_scaled.tocoo()
            scored: List[Tuple[float, str]] = []
            feature_names = vectorizer.get_feature_names_out()
            for col, val in zip(x_coo.col, x_coo.data):
                contrib = float(val) * float(coef[col])
                scored.append((abs(contrib), str(feature_names[col])))
            scored.sort(reverse=True, key=lambda x: x[0])
            for _, fname in scored[:top_k_factors]:
                factors.append(_humanize_factor(fname, row.features))

        if not factors:
            factors = [_humanize_factor("health_status=" + str(row.features.get("health_status") or "Normal"), row.features)]

        actions = _recommended_actions(row.features, pred_level)

        out.append(
            {
                "childId": row.child_id,
                "childName": row.child_name,
                "riskLevel": pred_level,
                "riskScore": float(round(risk_score, 4)),
                "mainFactors": factors[:top_k_factors],
                "recommendedActions": actions,
                "model": {
                    "type": "random_forest",
                    "version": bundle.get("version"),
                    "trainedAt": bundle.get("trained_at"),
                    "labelSource": bundle.get("label_source"),
                },
                "features": row.features,
            }
        )

    return out


def load_database_json(path: Path) -> Dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def train_and_save_from_db(db_path: Path, out_path: Path) -> Dict[str, Any]:
    data = load_database_json(db_path)
    rows = extract_child_feature_rows(data)
    labels, label_source = infer_pseudo_labels(rows)
    bundle = train_models(rows, labels)
    bundle["label_source"] = label_source if bundle.get("label_source") != "fallback" else bundle.get("label_source")
    save_model(bundle, out_path)
    return bundle
