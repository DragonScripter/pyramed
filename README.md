# PyraMed

PyraMed is a hospital operations simulator that models how healthcare software systems work together during the day-to-day operation of a hospital. It simulates patient registration, vital monitoring, clinical decision support, privacy auditing, and background processes, allowing IT-focused users to experience how changes and events within one system can affect the rest of the hospital.

> **Educational simulator.** All patient records and readings are simulated. PyraMed is not a medical device and must not be used to guide real clinical decisions.

---

## Who PyraMed Is For

- **IT students and recent graduates** learning how software supports hospital operations and healthcare data.
- **Software developers and IT professionals** exploring the workflows, system interactions, and technical challenges of hospital information systems.
- **Healthcare IT professionals** who want a simulated environment for exploring hospital software processes without real patient data.

## What You Can Explore

- **Patient registration and records:** how patient information enters the system.
- **Simulated vital-sign monitoring:** bedside charts and demo telemetry.
- **Clinical decision support and alerts:** simulated readings crossing configured thresholds.
- **Operations metrics and bed overview:** system-wide activity and hospital capacity.
- **Privacy activity and role-based access:** how access and permissions are represented.
- **Body-composition dashboard:** another kind of patient-related data.

## Live Demo

The deployed application is available at [https://pyramed.minte.tech/](https://pyramed.minte.tech/).

Use **Try the simulation** on the Welcome page for the public, unauthenticated demo route. For authenticated features, use the demo account credentials supplied by the project team through the approved password-sharing channel. Demo passwords and server-side secrets are intentionally not stored in this repository.

![PyraMed dashboard](docs/screenshot-1.png)

![PyraMed simulation flow](docs/screenshot-2.png)

## Example Workflow

1. Sign in and open the patient list.
2. Select a patient, or register a simulated patient if your role allows it.
3. Open the bedside chart and review the vital signs.
4. Explore alerts and clinical decision-support explanations.
5. Visit the operations terminal to review metrics and the bed overview.

Available pages and actions depend on your account role (for example, patient registration and role management are restricted to certain roles).

## Learning Goals

- How patient information is created and displayed across workflows.
- How simulated vital readings lead to alerts and decision-support results.
- How bedside monitoring and operations views present different perspectives on hospital activity.
- How authentication, roles, and activity logging fit into a healthcare software environment.

---

## Architecture

```text
React (Vite) frontend  →  .NET 10 Web API  →  Supabase (PostgreSQL + Realtime)
                                ↑
                  Background worker generating simulated vitals
```

## Tech Stack

- **Frontend:** React (Vite)
- **Backend:** C# (.NET 10 Web API + asynchronous background services)
- **Database:** Supabase (cloud PostgreSQL + Realtime event streams)
- **Routing & Deployment:** Nginx / Docker (staging phase)

---

## Running the Project

### Prerequisites
- Node.js (current LTS) and npm
- .NET 10 SDK
- Supabase configuration values for the `pyramed-dev` project, provided by the team

### Configuration
Never commit these files.
- **Frontend:** copy `frontend/.env.example` to `frontend/.env` and fill in the values.
- **Backend:** copy `backend/appsettings.Example.json` to `backend/appsettings.Development.json` and fill in the values.

### Docker deployment
Copy the root `.env.example` to `.env` and set the frontend, backend, and Cloudflare Tunnel values. The frontend Supabase URL and public anon key are embedded in its static build; keep server-side keys in backend variables only. Configure the Cloudflare Tunnel public hostname to route to `http://web:80`, then start the services with:

```bash
docker compose up --build
```

Only the Cloudflare Tunnel provides external ingress; the API and web services have no published host ports.

### Deployment smoke test

The API smoke test uses credentials supplied at runtime and does not write them to the repository. From the repository root, set the demo credentials in the current shell and run:

```powershell
$env:PYRAMED_DEMO_EMAIL = 'demo@example.com'
$env:PYRAMED_DEMO_PASSWORD = '<password-from-approved-channel>'
$env:PYRAMED_FORBIDDEN_EMAIL = 'provider@example.com'
$env:PYRAMED_FORBIDDEN_PASSWORD = '<password-from-approved-channel>'
./scripts/pyramed-smoke.ps1
```

The script verifies login, scenario start, all four scenario beats, normal and alert-producing vital changes, operations metrics, scenario reset, and an expected `403 Forbidden` response for the lower-privilege account. Do not replace the placeholders with real credentials in a committed file or shell history.

### External-network checklist

Run this checklist from a device outside the deployment LAN, such as a phone using mobile data:

- Open the HTTPS live URL and confirm the certificate is valid with no browser security warning.
- From the Welcome page, select **Try the simulation** and confirm the page loads without a login redirect.
- Sign in with the approved demo account and confirm `/api` requests succeed through the Nginx proxy.
- Check browser developer tools for CORS, mixed-content, failed preflight, or `502 Bad Gateway` errors.
- Exercise the simulation and confirm Alerts, Audit, and Operations views refresh as data changes.
- Confirm the API smoke test can reach the same public hostname from the external network.

## Known Limitations

- The public demo route uses simulated telemetry and does not require authentication; protected patient, audit, operations, and administration APIs still require a valid role and permission.
- The scripted scenario currently exposes four fixed server-side beats. Vital type and severity changes are represented by the scripted normal-vitals and abnormal-heart-rate/alert beats rather than arbitrary user-defined values.
- Supabase Realtime and the background vital simulator depend on the deployed Supabase project and container environment being available.
- The screenshot paths above are documentation placeholders until the corresponding images are added under `docs/`.
- The application is an educational simulator using synthetic data and must not be used for clinical decisions.

### Start the app
In two terminals:

```bash
# Frontend
cd frontend
npm install
npm run dev
```

```bash
# Backend
cd backend
dotnet watch run
```

---

## Team & Responsibilities

- **Jude Ma:** Project Lead, DevOps, and QA Lead (infrastructure, routing, security middleware, auditing loggers)
- **Gloria Ojiebun:** Full-Stack Engineer and Cloud Developer (patient registration, information aggregation, background vital simulation engine)
- **Yena Hong:** Full-Stack Engineer, QA Engineer, and Cloud Developer (real-time provider dashboards, clinical decision support rules, UI alert core)

---

## Contributing

### Project structure

```text
pyramed/
├── backend/
│   ├── Audit/
│   ├── BackgroundWorkers/   # Vital simulation loops
│   ├── Controllers/         # API routes
│   ├── DTO/
│   ├── Middleware/          # Security and auditing
│   ├── Models/              # Shared data structures
│   └── Services/            # Clinical rules engine
├── backend.Tests/
├── db/
├── docs/
├── frontend/
│   ├── public/
│   └── src/
│       ├── assets/
│       ├── components/
│       ├── config/
│       ├── context/
│       ├── hooks/
│       ├── pages/
│       └── utils/
├── nginx/
└── supabase/
    └── migrations/
```

### Git branching
- Do not push directly to `main`.
- Branch off `main` using your module name (e.g. `gloria/simulation-worker`, `yena/clinical-dashboard`).
- Open a Pull Request and get a peer review before merging.
