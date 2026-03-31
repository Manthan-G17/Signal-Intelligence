from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import json
import uuid
import bcrypt
import jwt
import httpx
from bs4 import BeautifulSoup
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel, Field
from typing import Optional, List
from bson import ObjectId
from emergentintegrations.llm.chat import LlmChat, UserMessage

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Config
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = "HS256"

# LLM Key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

app = FastAPI()
api_router = APIRouter(prefix="/api")

# --- Password Utils ---
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))

# --- JWT Utils ---
def create_access_token(user_id: str, email: str) -> str:
    payload = {"sub": user_id, "email": email, "exp": datetime.now(timezone.utc) + timedelta(hours=24), "type": "access"}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def create_refresh_token(user_id: str) -> str:
    payload = {"sub": user_id, "exp": datetime.now(timezone.utc) + timedelta(days=7), "type": "refresh"}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

# --- Auth Helper ---
async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return {"id": str(user["_id"]), "email": user["email"], "name": user.get("name", ""), "role": user.get("role", "user")}
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# --- Pydantic Models ---
class LoginRequest(BaseModel):
    email: str
    password: str

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

class ScanIndexTBRequest(BaseModel):
    url: str

class ScanWhatsAppRequest(BaseModel):
    text: str

class ContactInfoUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    notes: Optional[str] = None

# --- Auth Endpoints ---
@api_router.post("/auth/login")
async def login(req: LoginRequest, response: Response):
    email = req.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    user_id = str(user["_id"])
    access_token = create_access_token(user_id, email)
    refresh_token = create_refresh_token(user_id)
    response.set_cookie(key="access_token", value=access_token, httponly=True, secure=False, samesite="lax", max_age=86400, path="/")
    response.set_cookie(key="refresh_token", value=refresh_token, httponly=True, secure=False, samesite="lax", max_age=604800, path="/")
    return {"id": user_id, "email": user["email"], "name": user.get("name", ""), "role": user.get("role", "user"), "token": access_token}

@api_router.get("/auth/me")
async def get_me(request: Request):
    user = await get_current_user(request)
    return user

@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"message": "Logged out"}

@api_router.put("/auth/change-password")
async def change_password(req: ChangePasswordRequest, request: Request):
    user = await get_current_user(request)
    db_user = await db.users.find_one({"_id": ObjectId(user["id"])})
    if not verify_password(req.current_password, db_user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    new_hash = hash_password(req.new_password)
    await db.users.update_one({"_id": ObjectId(user["id"])}, {"$set": {"password_hash": new_hash}})
    return {"message": "Password changed successfully"}

# --- AI Analysis ---
SYSTEM_PROMPT = """You are an industrial intelligence and real estate demand prediction engine focused on Gujarat, India.
Your task is to extract HIGH-VALUE business signals from the given input.

STRICT INSTRUCTIONS:
- Do NOT guess randomly
- If unsure, reduce confidence score
- Be precise, structured, and business-relevant
- Focus on warehouse LEASE/RENT demand (companies looking for warehouse space to lease)
- Focus on residential property SEEKERS (people/brokers looking for properties to buy)
- IGNORE buying opportunities for warehouses (we don't buy, we lease out)
- IGNORE property sellers (we need seekers/buyers for our properties)
- If the data seems outdated or mentions past dates, mark as expired

Extract the following:
1. Industry Type
2. Company Type (logistics, manufacturing, MNC, etc.)
3. Possible Company Origin (Indian / Japanese / German / etc.)
4. Location (city, cluster, GIDC, SIR, port etc. in Gujarat)
5. Project Stage: Planning / Expansion / Operational
6. Estimated Land Requirement (if mentioned)
7. Estimated Warehouse Demand (sq ft range: small <20k, medium 20k-100k, large 100k+)
8. Timeline: Immediate (0-3 months) / Short (3-9 months) / Mid (9-18 months) / Long (18+ months)
9. Property value if residential (in Crores INR)

CLASSIFICATION SCORES (0-100):
A. Warehouse Opportunity Score - How likely this represents a warehouse LEASE demand
B. Residential Opportunity Score - How likely this represents a residential property SEEKER
C. Urgency Score - How urgent is the requirement

Return ONLY valid JSON array. Each item in the array is one lead/opportunity found:
[{
  "industry": "",
  "company_type": "",
  "origin_hint": "",
  "location": "",
  "stage": "",
  "land_requirement": "",
  "warehouse_demand": "",
  "timeline": "",
  "property_value_crores": "",
  "warehouse_score": 0,
  "residential_score": 0,
  "urgency_score": 0,
  "insight": "max 2 lines actionable insight",
  "recommended_action": "contact / monitor / ignore",
  "is_expired": false,
  "title": "short descriptive title for this lead",
  "opportunity_type": "warehouse_lease / residential_sale / both"
}]

If no valid opportunities found, return: []
If data seems expired or outdated, set is_expired to true.
Only return leads where someone NEEDS warehouse space (lease demand) or SEEKS to buy residential property."""

async def analyze_with_ai(text: str, source: str) -> list:
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"scan_{uuid.uuid4().hex[:8]}",
            system_message=SYSTEM_PROMPT
        ).with_model("anthropic", "claude-sonnet-4-6")

        user_msg = UserMessage(text=f"Source: {source}\n\nDATA:\n{text[:8000]}")
        response = await chat.send_message(user_msg)

        # Parse JSON from response
        response_text = response.strip()
        if response_text.startswith("```"):
            lines = response_text.split("\n")
            response_text = "\n".join(lines[1:-1])

        leads = json.loads(response_text)
        if not isinstance(leads, list):
            leads = [leads]
        return leads
    except json.JSONDecodeError as e:
        logger.error(f"AI JSON parse error: {e}, response: {response_text[:200] if 'response_text' in dir() else 'N/A'}")
        return []
    except Exception as e:
        logger.error(f"AI analysis error: {e}")
        return []

def classify_lead(lead: dict) -> str:
    ws = lead.get("warehouse_score", 0)
    rs = lead.get("residential_score", 0)
    us = lead.get("urgency_score", 0)
    max_score = max(ws, rs)
    if max_score > 70 and us > 60:
        return "hot"
    elif max_score > 40:
        return "warm"
    return "cold"

# --- Crawl IndexTB ---
async def crawl_indextb(url: str) -> str:
    try:
        async with httpx.AsyncClient(timeout=30, follow_redirects=True) as client_http:
            headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
            resp = await client_http.get(url, headers=headers)
            resp.raise_for_status()
            soup = BeautifulSoup(resp.text, "html.parser")
            for tag in soup(["script", "style", "nav", "footer", "header"]):
                tag.decompose()
            text = soup.get_text(separator="\n", strip=True)
            return text[:10000]
    except Exception as e:
        logger.error(f"Crawl error: {e}")
        raise HTTPException(status_code=400, detail=f"Failed to crawl URL: {str(e)}")

# --- Scan Endpoints ---
@api_router.post("/scan/indextb")
async def scan_indextb(req: ScanIndexTBRequest, request: Request):
    user = await get_current_user(request)
    scan_id = str(uuid.uuid4())

    # Crawl the URL
    text = await crawl_indextb(req.url)

    # AI Analysis
    ai_leads = await analyze_with_ai(text, f"IndexTB: {req.url}")

    # Store leads
    stored_leads = []
    for lead_data in ai_leads:
        lead_id = str(uuid.uuid4())
        classification = classify_lead(lead_data)
        lead_doc = {
            "id": lead_id,
            "scan_id": scan_id,
            "source": "indextb",
            "source_url": req.url,
            "title": lead_data.get("title", "IndexTB Opportunity"),
            "industry": lead_data.get("industry", ""),
            "company_type": lead_data.get("company_type", ""),
            "origin_hint": lead_data.get("origin_hint", ""),
            "location": lead_data.get("location", ""),
            "stage": lead_data.get("stage", ""),
            "land_requirement": lead_data.get("land_requirement", ""),
            "warehouse_demand": lead_data.get("warehouse_demand", ""),
            "timeline": lead_data.get("timeline", ""),
            "property_value_crores": lead_data.get("property_value_crores", ""),
            "warehouse_score": lead_data.get("warehouse_score", 0),
            "residential_score": lead_data.get("residential_score", 0),
            "urgency_score": lead_data.get("urgency_score", 0),
            "insight": lead_data.get("insight", ""),
            "recommended_action": lead_data.get("recommended_action", "monitor"),
            "opportunity_type": lead_data.get("opportunity_type", "warehouse_lease"),
            "classification": classification,
            "is_expired": lead_data.get("is_expired", False),
            "contact_info": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "created_by": user["id"]
        }
        await db.leads.insert_one(lead_doc)
        stored_leads.append(lead_doc)

    # Store scan activity
    scan_doc = {
        "id": scan_id,
        "type": "indextb",
        "input_summary": req.url[:100],
        "leads_found": len(stored_leads),
        "status": "completed" if stored_leads else "no_leads",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user["id"]
    }
    await db.scans.insert_one(scan_doc)

    # Update usage
    await db.usage.update_one(
        {"user_id": user["id"]},
        {"$inc": {"total_scans": 1, "total_leads": len(stored_leads), "ai_calls": 1}},
        upsert=True
    )

    # Remove _id from response
    for lead in stored_leads:
        lead.pop("_id", None)

    return {"scan_id": scan_id, "leads_found": len(stored_leads), "leads": stored_leads}

@api_router.post("/scan/whatsapp")
async def scan_whatsapp(req: ScanWhatsAppRequest, request: Request):
    user = await get_current_user(request)
    scan_id = str(uuid.uuid4())

    # AI Analysis
    ai_leads = await analyze_with_ai(req.text, "WhatsApp Business Group Message")

    # Store leads
    stored_leads = []
    for lead_data in ai_leads:
        lead_id = str(uuid.uuid4())
        classification = classify_lead(lead_data)
        lead_doc = {
            "id": lead_id,
            "scan_id": scan_id,
            "source": "whatsapp",
            "source_url": None,
            "raw_text": req.text[:2000],
            "title": lead_data.get("title", "WhatsApp Lead"),
            "industry": lead_data.get("industry", ""),
            "company_type": lead_data.get("company_type", ""),
            "origin_hint": lead_data.get("origin_hint", ""),
            "location": lead_data.get("location", ""),
            "stage": lead_data.get("stage", ""),
            "land_requirement": lead_data.get("land_requirement", ""),
            "warehouse_demand": lead_data.get("warehouse_demand", ""),
            "timeline": lead_data.get("timeline", ""),
            "property_value_crores": lead_data.get("property_value_crores", ""),
            "warehouse_score": lead_data.get("warehouse_score", 0),
            "residential_score": lead_data.get("residential_score", 0),
            "urgency_score": lead_data.get("urgency_score", 0),
            "insight": lead_data.get("insight", ""),
            "recommended_action": lead_data.get("recommended_action", "monitor"),
            "opportunity_type": lead_data.get("opportunity_type", "residential_sale"),
            "classification": classification,
            "is_expired": lead_data.get("is_expired", False),
            "contact_info": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "created_by": user["id"]
        }
        await db.leads.insert_one(lead_doc)
        stored_leads.append(lead_doc)

    # Store scan activity
    scan_doc = {
        "id": scan_id,
        "type": "whatsapp",
        "input_summary": req.text[:100],
        "leads_found": len(stored_leads),
        "status": "completed" if stored_leads else "no_leads",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user["id"]
    }
    await db.scans.insert_one(scan_doc)

    # Update usage
    await db.usage.update_one(
        {"user_id": user["id"]},
        {"$inc": {"total_scans": 1, "total_leads": len(stored_leads), "ai_calls": 1}},
        upsert=True
    )

    for lead in stored_leads:
        lead.pop("_id", None)

    return {"scan_id": scan_id, "leads_found": len(stored_leads), "leads": stored_leads}

# --- Leads Endpoints ---
@api_router.get("/leads")
async def get_leads(request: Request, classification: Optional[str] = None, hide_expired: bool = False, source: Optional[str] = None):
    user = await get_current_user(request)
    query = {"created_by": user["id"]}
    if classification and classification != "all":
        query["classification"] = classification
    if hide_expired:
        query["is_expired"] = {"$ne": True}
    if source:
        query["source"] = source

    leads = await db.leads.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    return leads

@api_router.get("/leads/{lead_id}")
async def get_lead(lead_id: str, request: Request):
    await get_current_user(request)
    lead = await db.leads.find_one({"id": lead_id}, {"_id": 0})
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    return lead

@api_router.put("/leads/{lead_id}/contact")
async def update_lead_contact(lead_id: str, contact: ContactInfoUpdate, request: Request):
    await get_current_user(request)
    contact_data = contact.model_dump(exclude_none=True)
    result = await db.leads.update_one({"id": lead_id}, {"$set": {"contact_info": contact_data}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Lead not found")
    return {"message": "Contact info updated"}

@api_router.delete("/leads/{lead_id}")
async def delete_lead(lead_id: str, request: Request):
    await get_current_user(request)
    result = await db.leads.delete_one({"id": lead_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Lead not found")
    return {"message": "Lead deleted"}

@api_router.put("/leads/{lead_id}/expire")
async def toggle_expire_lead(lead_id: str, request: Request):
    await get_current_user(request)
    lead = await db.leads.find_one({"id": lead_id})
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    new_val = not lead.get("is_expired", False)
    await db.leads.update_one({"id": lead_id}, {"$set": {"is_expired": new_val}})
    return {"message": f"Lead {'expired' if new_val else 'restored'}", "is_expired": new_val}

# --- Activity & Stats ---
@api_router.get("/activity")
async def get_activity(request: Request, limit: int = 50):
    user = await get_current_user(request)
    scans = await db.scans.find({"created_by": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return scans

@api_router.get("/dashboard/stats")
async def get_dashboard_stats(request: Request):
    user = await get_current_user(request)
    uid = user["id"]

    total_leads = await db.leads.count_documents({"created_by": uid})
    hot_leads = await db.leads.count_documents({"created_by": uid, "classification": "hot"})
    warm_leads = await db.leads.count_documents({"created_by": uid, "classification": "warm"})
    cold_leads = await db.leads.count_documents({"created_by": uid, "classification": "cold"})
    total_scans = await db.scans.count_documents({"created_by": uid})

    usage = await db.usage.find_one({"user_id": uid}, {"_id": 0})
    ai_calls = usage.get("ai_calls", 0) if usage else 0
    # Estimated billing: ~$0.015 per AI call (Claude Sonnet 4.6 pricing estimate)
    est_billing = round(ai_calls * 0.015, 2)

    recent_scans = await db.scans.find({"created_by": uid}, {"_id": 0}).sort("created_at", -1).to_list(5)

    return {
        "total_leads": total_leads,
        "hot_leads": hot_leads,
        "warm_leads": warm_leads,
        "cold_leads": cold_leads,
        "total_scans": total_scans,
        "ai_calls": ai_calls,
        "est_billing_usd": est_billing,
        "recent_scans": recent_scans
    }

# --- App Setup ---
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.environ.get("FRONTEND_URL", "http://localhost:3000")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Startup ---
@app.on_event("startup")
async def startup():
    # Create indexes
    await db.users.create_index("email", unique=True)
    await db.leads.create_index("created_by")
    await db.leads.create_index("classification")
    await db.scans.create_index("created_by")

    # Seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@example.com").lower().strip()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        hashed = hash_password(admin_password)
        await db.users.insert_one({
            "email": admin_email,
            "password_hash": hashed,
            "name": "Manthan Gohel",
            "role": "admin",
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        logger.info(f"Admin user seeded: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}})
        logger.info(f"Admin password updated: {admin_email}")

    # Write test credentials
    os.makedirs("/app/memory", exist_ok=True)
    with open("/app/memory/test_credentials.md", "w") as f:
        f.write("# Test Credentials\n\n")
        f.write(f"## Admin\n- Email: {admin_email}\n- Password: {admin_password}\n- Role: admin\n\n")
        f.write("## Auth Endpoints\n- POST /api/auth/login\n- GET /api/auth/me\n- POST /api/auth/logout\n- PUT /api/auth/change-password\n")

@app.on_event("shutdown")
async def shutdown():
    client.close()
