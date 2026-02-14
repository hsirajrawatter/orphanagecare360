# OrphanageCare360

A full-stack orphanage management platform with:

- role-based staff and donor dashboards
- child/staff/medical/attendance/resource/request management
- donation and sponsorship workflows
- PayPal + Razorpay payment gateways
- offline, explainable child risk prediction using scikit-learn
- AI-assisted chat, reports, and inspirational content with Gemini + local fallbacks

## Core functionality

### 1. Access and roles
- `DONOR` guest mode (public-facing impact and sponsorship views)
- staff roles: `ADMIN`, `CARETAKER`, `DOCTOR`, `TEACHER`
- tab visibility and actions are role-gated in the UI

### 2. Operational modules
- **Dashboard**: live KPIs, urgent alerts, stock status, and funding projections
- **Children**: add/edit/delete profiles, health data capture, BMI-based status
- **Attendance**: manual attendance logging with daily stats and history
- **Medical**: records for children and staff (diagnosis, treatment, prescriptions, cost, severity)
- **Staff**: directory and profile management
- **Requests**: internal ticket workflow (pending/approved/rejected)
- **Inventory**: stock tracking + predictive depletion/requirement estimation
- **Insights**: chart-based operational intelligence and strategic report generation
- **Risk Center**: child risk scoring, explainable factors, alerts, and model metadata
- **Donations/Sponsorship**: manual entry (staff) + real payment flows (donors)

### 3. Payments
- **PayPal** order creation + capture flow
- **Razorpay** order creation + signature verification + webhook ingestion
- donation anomaly flagging via local fraud-detection heuristic

### 4. AI and analytics
- **Offline ML risk engine** (backend): RandomForest + LogisticRegression explainability
- **Local predictive models** (frontend services): resource forecasting, health triage, fraud checks
- **Gemini integrations** (optional): chatbot, strategic report text, behavioral note analysis, daily quote
- robust fallback behavior when AI key is missing/unavailable

## Tech stack

### Frontend
- React 19
- TypeScript
- Vite
- Recharts
- Tailwind utility styling (CDN in `index.html`)
- Font Awesome icons
- `@google/genai`

### Backend
- FastAPI
- Pydantic
- Uvicorn
- JSON file persistence (local) with atomic writes
- Optional Vercel KV/Upstash REST persistence with distributed locking

### ML
- scikit-learn
- NumPy
- joblib

## Project structure

```text
.
|-- App.tsx
|-- server.py
|-- api/index.py
|-- ml/
|   |-- child_risk.py
|   `-- train_child_risk_model.py
|-- pages/
|-- components/
|-- services/
|   |-- api.ts
|   `-- aiModels.ts
|-- types.ts
|-- requirements.txt
|-- requirements-ml.txt
`-- vercel.json
```

## Local setup

### Prerequisites
- Node.js 18+
- Python 3.10+

### 1. Install frontend dependencies

```bash
npm install
```

### 2. Install backend dependencies

Minimal backend:

```bash
pip install -r requirements.txt
```

With offline ML risk engine:

```bash
pip install -r requirements-ml.txt
```

### 3. Configure environment variables

Create `.env.local` (and/or `.env`) next to `server.py`.

#### Frontend
- `VITE_API_BASE_URL` (optional in dev; default is `http://127.0.0.1:8000/api`)
- `GEMINI_API_KEY` (optional; enables AI model calls)

#### Backend core/persistence
- `PORT` (default `8000`)
- `O360_DB_PATH` (optional custom JSON DB path)
- `O360_KV_DB_KEY` (default `o360:db`)
- `O360_KV_LOCK_KEY` (default `o360:db:lock`)
- `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or Upstash equivalents below)
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`

#### Risk system
- `O360_CHILD_RISK_MODEL_PATH` (optional model bundle output path)
- `O360_SYSTEM_TOKEN` (required only for protected `/api/risk/recalculate`)

#### PayPal (optional)
- `PAYPAL_ENV` (`sandbox` or `live`)
- `PAYPAL_CLIENT_ID`
- `PAYPAL_CLIENT_SECRET`
- `PAYPAL_CURRENCY` (default `INR`)
- `PAYPAL_BASE_URL` (optional override)

#### Razorpay (optional)
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `RAZORPAY_CURRENCY` (default `INR`)
- `RAZORPAY_BASE_URL` (optional override)

### 4. Start backend

```bash
python server.py
```

Backend runs at:
- `http://127.0.0.1:8000`
- API base: `http://127.0.0.1:8000/api`

### 5. Start frontend

```bash
npm run dev
```

## NPM scripts

- `npm run dev` - start Vite dev server
- `npm run build` - production build
- `npm run preview` - preview production build locally

## API overview

Base path: `/api`

### Dashboard
- `GET /dashboard`

### Child risk
- `GET /risk/children`
- `GET /risk/child/{child_id}`
- `GET /risk/alerts`
- `GET /risk/meta`
- `POST /risk/recalculate` (requires `X-O360-System-Token`)

### CRUD modules
- children: `GET/POST /children`, `PUT/DELETE /children/{id}`
- attendance: `GET/POST /attendance`, `PUT/DELETE /attendance/{id}`
- staff: `GET/POST /staff`, `PUT/DELETE /staff/{id}`
- medical: `GET/POST /medical`, `PUT/DELETE /medical/{id}`
- resources: `GET/POST /resources`, `PUT/DELETE /resources/{id}`
- requests: `POST /requests`, `PUT/DELETE /requests/{id}`
- donations: `GET/POST /donations`, `DELETE /donations/{id}`

### Payment APIs
- PayPal:
  - `GET /paypal/config`
  - `POST /paypal/create-order`
  - `POST /paypal/capture-order`
- Razorpay:
  - `GET /razorpay/config`
  - `POST /razorpay/create-order`
  - `POST /razorpay/verify-payment`
  - `POST /razorpay/webhook`

## Offline ML risk model

Implemented in `ml/child_risk.py`:

- feature extraction from children, attendance, medical, inventory, and risk history
- pseudo-label inference when explicit labels are unavailable
- ensemble-style pipeline for risk scoring and explainability
- auto-refresh on startup, request cycle, and relevant data mutations
- persistent outputs in DB keys:
  - `child_risk`
  - `child_risk_history`
  - `alerts`
  - `child_risk_meta`

Train and save a model bundle manually:

```bash
python -m ml.train_child_risk_model --db orphancare360_db.json --out ml/models/child_risk_model.joblib
```

## Deployment notes

### Vercel
- `vercel.json` rewrites `/api/:path*` to `/api/index` (imports `server.app`)
- in serverless mode, local file writes are non-durable
- on Vercel, write operations require KV configuration for reliable persistence

### Recommended production architecture
- Frontend on Vercel
- Backend on a persistent host (or Vercel + KV correctly configured)
- Persistent database/storage for long-term durability and scale

## Important development notes

- Current staff login password in UI is hardcoded (`1234`) and intended only for demo/local usage.
- CORS is permissive (`*`) in current backend config.
- `python_backend/README.md` contains conceptual notes for additional offline AI directions and is not the active backend implementation.
