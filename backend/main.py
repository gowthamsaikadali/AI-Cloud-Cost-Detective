from fastapi import FastAPI, HTTPException, Depends, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel
import jwt
import uuid
import json
import asyncio
from datetime import datetime, timedelta
from typing import Optional
from dotenv import load_dotenv
import os

try:
    from passlib.context import CryptContext
    pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
    def hash_password(pw: str) -> str:
        return pwd_context.hash(pw)
    def verify_password(pw: str, hashed: str) -> bool:
        return pwd_context.verify(pw, hashed)
except ImportError:
    import bcrypt
    def hash_password(pw: str) -> str:
        return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()
    def verify_password(pw: str, hashed: str) -> bool:
        return bcrypt.checkpw(pw.encode(), hashed.encode())

from azure_scanner import get_resource_groups, get_resources_in_group, AzureCLIError
from ai_analyzer import analyze_resources

load_dotenv()

app = FastAPI(title="AI Cloud Cost Detective")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

JWT_SECRET = os.getenv("JWT_SECRET", "dev-secret-key-costdetective-2024")
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_HOURS = 24

print(f"[startup] JWT_SECRET loaded: {'from .env' if os.getenv('JWT_SECRET') else 'using default'}")
print(f"[startup] GEMINI_API_KEY: {'set ✓' if os.getenv('GEMINI_API_KEY') else 'MISSING ✗'}")

# In-memory user store (replaces PostgreSQL)
users_db: dict[str, dict] = {}  # email -> {password_hash, id, created_at}

# In-memory analysis history per user
analysis_history: dict[str, list] = {}  # user_id -> [analysis_records]

# Active WebSocket connections
websocket_connections: dict[str, WebSocket] = {}

security = HTTPBearer()


# ─── Auth Helpers ───────────────────────────────────────────────────────────────

def create_jwt(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.utcnow() + timedelta(hours=JWT_EXPIRY_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_jwt(token: str) -> dict:
    try:
        # Strip "Bearer " prefix if accidentally included
        token = token.strip()
        if token.lower().startswith("bearer "):
            token = token[7:].strip()
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired — please log in again")
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Invalid token: {str(e)}")


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    return decode_jwt(credentials.credentials)


# ─── Schemas ────────────────────────────────────────────────────────────────────

class SignupRequest(BaseModel):
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class AnalyzeRequest(BaseModel):
    resource_group: str


# ─── Auth Endpoints ─────────────────────────────────────────────────────────────

@app.post("/api/auth/signup")
def signup(req: SignupRequest):
    if req.email in users_db:
        raise HTTPException(status_code=400, detail="Email already registered")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    user_id = str(uuid.uuid4())
    hashed = hash_password(req.password)
    users_db[req.email] = {
        "id": user_id,
        "email": req.email,
        "password_hash": hashed,
        "created_at": datetime.utcnow().isoformat(),
    }
    token = create_jwt(user_id, req.email)
    return {"token": token, "email": req.email}


@app.post("/api/auth/login")
def login(req: LoginRequest):
    user = users_db.get(req.email)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_jwt(user["id"], req.email)
    return {"token": token, "email": req.email}


# ─── Azure Resource Groups ───────────────────────────────────────────────────────

@app.get("/api/resource-groups")
def list_resource_groups(current_user: dict = Depends(get_current_user)):
    try:
        groups = get_resource_groups()
        return {"resource_groups": groups}
    except AzureCLIError as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── Analysis ───────────────────────────────────────────────────────────────────

@app.post("/api/analyze")
async def analyze(req: AnalyzeRequest, current_user: dict = Depends(get_current_user)):
    analysis_id = str(uuid.uuid4())
    user_id = current_user["sub"]

    async def send_progress(message: str):
        ws = websocket_connections.get(analysis_id)
        if ws:
            try:
                await ws.send_text(json.dumps({"status": message, "analysis_id": analysis_id}))
            except Exception:
                pass

    try:
        await send_progress("Fetching resource groups...")
        await asyncio.sleep(0.3)

        await send_progress(f"Scanning resources in {req.resource_group}...")
        resources = get_resources_in_group(req.resource_group)

        await send_progress("Analyzing costs with Gemini AI...")
        analysis = await analyze_resources(resources, req.resource_group)

        # Store in memory (no DB)
        record = {
            "id": analysis_id,
            "resource_group": req.resource_group,
            "resources_scanned": len(resources),
            "issues_found": len(analysis.get("issues", [])),
            "estimated_savings": analysis.get("estimated_savings", "N/A"),
            "analysis_result": analysis,
            "created_at": datetime.utcnow().isoformat(),
        }
        if user_id not in analysis_history:
            analysis_history[user_id] = []
        analysis_history[user_id].insert(0, record)

        await send_progress("Analysis complete")
        await asyncio.sleep(0.2)

        ws = websocket_connections.get(analysis_id)
        if ws:
            await ws.send_text(json.dumps({"status": "done", "analysis_id": analysis_id}))

        return {"analysis_id": analysis_id, **record}

    except AzureCLIError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")


@app.get("/api/history")
def get_history(current_user: dict = Depends(get_current_user)):
    user_id = current_user["sub"]
    records = analysis_history.get(user_id, [])
    return {"history": records}


# ─── WebSocket ──────────────────────────────────────────────────────────────────

@app.websocket("/ws/progress/{analysis_id}")
async def websocket_progress(websocket: WebSocket, analysis_id: str):
    await websocket.accept()
    websocket_connections[analysis_id] = websocket
    try:
        while True:
            await asyncio.sleep(1)
    except WebSocketDisconnect:
        pass
    finally:
        websocket_connections.pop(analysis_id, None)


# ─── Debug (no auth needed) ─────────────────────────────────────────────────────

@app.get("/api/debug/az")
def debug_az():
    """Check if az CLI is accessible from the backend process."""
    import shutil, sys, os, subprocess as sp
    which = shutil.which("az")
    path_env = os.environ.get("PATH", "")
    result = {"which_az": which, "PATH": path_env, "platform": sys.platform}
    if which:
        try:
            r = sp.run([which, "version"], capture_output=True, text=True, timeout=10)
            result["az_version_output"] = r.stdout[:300]
            result["az_version_rc"] = r.returncode
        except Exception as e:
            result["az_version_error"] = str(e)
    return result
