# AI Cloud Cost Detective

An AI-powered tool that scans your Azure Resource Groups and uses Gemini AI to detect cost issues — over-provisioned resources, idle assets, misconfigurations — with actionable fix commands.

## Tech Stack

| Layer      | Technology                          |
|------------|-------------------------------------|
| Frontend   | React + Vite + TypeScript + Tailwind |
| Backend    | Python FastAPI                      |
| Auth       | Custom JWT (bcrypt + PyJWT)         |
| Azure Data | Azure CLI                           |
| AI Engine  | Gemini AI Studio (gemini-2.5-flash) |
| Storage    | In-memory (no database required)   |
| Live Feed  | FastAPI WebSocket                   |

## Prerequisites

- Azure CLI installed + logged in (`az login`)
- Python 3.10+
- Node.js 18+
- Gemini API key (from https://aistudio.google.com/app/apikey)

## Setup

### Backend

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
# Edit .env: add GEMINI_API_KEY and JWT_SECRET
uvicorn main:app --reload
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 — sign up, pick a resource group, run analysis.

## What It Detects

- Over-provisioned VMs, App Services, databases
- Unused orphaned disks, unattached public IPs, idle load balancers
- Misconfigurations (wrong tier, missing auto-shutdown)
- Storage waste (retention policies, lifecycle rules)
