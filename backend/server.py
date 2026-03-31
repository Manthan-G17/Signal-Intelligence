from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, UploadFile, File, Form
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
import hashlib
import asyncio
from urllib.parse import urljoin, urlparse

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

class IntegrationSaveRequest(BaseModel):
    config: dict

class WhatsAppBroadcastRequest(BaseModel):
    message: str
    phone_numbers: List[str]

class IndexTBCrawlRequest(BaseModel):
    max_pages: int = 50
    recrawl_days: int = 7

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

# --- Crawl System ---
crawl_state = {
    "running": False, "progress": 0, "total": 0, "current_url": "",
    "leads_found": 0, "pages_crawled": 0, "errors": 0,
    "started_at": None, "completed_at": None
}

INDEXTB_PROMPT = """You are an elite industrial intelligence analyst for Gujarat's warehouse leasing market.
Analyzing content from iNDEXTb (Industrial Extension Bureau of Gujarat).

YOUR CLIENT: A warehouse leasing company providing industrial warehouse/godown space on LEASE/RENT to companies in Gujarat.

INTELLIGENCE RULES:
1. Company signing MoU to set up plant = POTENTIAL TENANT (warehouse_score 70+)
2. Expansion/new facility announcement = WAREHOUSE DEMAND SIGNAL (warehouse_score 65+)
3. Logistics/3PL/manufacturing mention = HIGH-VALUE LEAD (warehouse_score 80+)
4. >100 Cr manufacturing investment = warehouse_score 85+
5. E-commerce fulfillment/distribution center = warehouse_score 85+
6. Track: GIDC, SIR, Aslali-Kheda, Sanand, Mundra, Hazira, DMIC corridor
7. IGNORE: General policy text without specific companies, tourism, pure IT/software
8. Wednesday MoU series = goldmine for new tenant leads

Return ONLY valid JSON array:
[{"title":"Company - description","industry":"sector","company_type":"manufacturing/logistics/3PL/ecommerce/MNC",
"company_name":"exact name","origin_hint":"Indian/Japanese/etc","location":"city/GIDC/SIR",
"stage":"Planning/Expansion/Operational","investment_amount":"amount if mentioned",
"land_requirement":"acres if mentioned","warehouse_demand":"small/medium/large/mega",
"timeline":"Immediate/Short/Mid/Long","property_value_crores":"",
"warehouse_score":0,"residential_score":0,"urgency_score":0,
"insight":"2-line actionable insight","recommended_action":"contact/monitor/ignore",
"is_expired":false,"opportunity_type":"warehouse_lease"}]
Return [] if no leads. Be PRECISE - don't invent companies."""

WHATSAPP_PROMPT = """You are a real estate lead extraction AI for a Gujarat property business.
Processing WhatsApp broker/agent group messages.

CLIENT BUSINESS: 1) Warehouse LEASING (godowns on rent) 2) Residential property SALES (flats, plots, bungalows in Crores)

EXTRACT WHERE:
- Someone NEEDS/LOOKING FOR warehouse space (tenant lead)
- Someone LOOKING TO BUY residential property (buyer lead)
- Broker has CLIENT needing specific property

DO NOT EXTRACT: Sellers, rental residential, chatter, greetings, forwards, jokes, news

Return JSON array:
[{"title":"Brief requirement","contact_name":"name if found","contact_phone":"phone if found",
"location":"area/city","property_type":"warehouse/flat/plot/bungalow",
"budget":"budget if mentioned","requirement_details":"specifics",
"industry":"","company_type":"","origin_hint":"","company_name":"",
"investment_amount":"","land_requirement":"","stage":"",
"warehouse_demand":"","timeline":"Immediate/Short/Mid/Long",
"property_value_crores":"","warehouse_score":0,"residential_score":0,"urgency_score":0,
"insight":"actionable note","recommended_action":"contact/monitor/ignore",
"is_expired":false,"opportunity_type":"warehouse_lease/residential_sale"}]
Return [] if no valid leads."""

async def analyze_with_prompt(text: str, source: str, prompt: str) -> list:
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"scan_{uuid.uuid4().hex[:8]}",
            system_message=prompt
        ).with_model("anthropic", "claude-sonnet-4-6")
        user_msg = UserMessage(text=f"Source: {source}\n\nDATA:\n{text[:8000]}")
        response = await chat.send_message(user_msg)
        response_text = response.strip()
        if response_text.startswith("```"):
            lines = response_text.split("\n")
            response_text = "\n".join(lines[1:-1])
        leads = json.loads(response_text)
        if not isinstance(leads, list):
            leads = [leads]
        return leads
    except json.JSONDecodeError:
        logger.error(f"AI JSON parse error for {source}")
        return []
    except Exception as e:
        logger.error(f"AI error: {e}")
        return []

async def crawl_page(url: str) -> tuple:
    try:
        async with httpx.AsyncClient(timeout=30, follow_redirects=True) as client_http:
            headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
            resp = await client_http.get(url, headers=headers)
            resp.raise_for_status()
            soup = BeautifulSoup(resp.text, "html.parser")
            links = set()
            for a in soup.find_all("a", href=True):
                full_url = urljoin(url, a["href"])
                parsed = urlparse(full_url)
                if "indextb.com" in parsed.netloc and parsed.scheme in ("http", "https"):
                    clean = f"{parsed.scheme}://{parsed.netloc}{parsed.path}".rstrip("/")
                    if not any(clean.endswith(ext) for ext in ('.pdf','.jpg','.png','.gif','.svg','.css','.js','.xml','.zip','.doc','.xls')):
                        links.add(clean)
            for tag in soup(["script", "style", "nav", "noscript", "iframe"]):
                tag.decompose()
            text = soup.get_text(separator="\n", strip=True)
            return text[:10000], list(links)
    except Exception as e:
        logger.error(f"Page crawl error {url}: {e}")
        return "", []

def build_lead_doc(ld, scan_id, source, source_url, user_id):
    classification = classify_lead(ld)
    return {
        "id": str(uuid.uuid4()), "scan_id": scan_id, "source": source,
        "source_url": source_url,
        "title": ld.get("title", f"{source} Lead"),
        "company_name": ld.get("company_name", ""),
        "industry": ld.get("industry", ""),
        "company_type": ld.get("company_type", ""),
        "origin_hint": ld.get("origin_hint", ""),
        "location": ld.get("location", ""),
        "stage": ld.get("stage", ""),
        "investment_amount": ld.get("investment_amount", ""),
        "land_requirement": ld.get("land_requirement", ""),
        "warehouse_demand": ld.get("warehouse_demand", ""),
        "timeline": ld.get("timeline", ""),
        "property_value_crores": ld.get("property_value_crores", ""),
        "warehouse_score": ld.get("warehouse_score", 0),
        "residential_score": ld.get("residential_score", 0),
        "urgency_score": ld.get("urgency_score", 0),
        "insight": ld.get("insight", ""),
        "recommended_action": ld.get("recommended_action", "monitor"),
        "opportunity_type": ld.get("opportunity_type", "warehouse_lease"),
        "classification": classification,
        "is_expired": ld.get("is_expired", False),
        "contact_info": {"name": ld.get("contact_name",""), "phone": ld.get("contact_phone","")} if ld.get("contact_name") or ld.get("contact_phone") else None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user_id
    }

async def run_full_crawl(user_id: str, max_pages: int, recrawl_days: int):
    global crawl_state
    crawl_state = {
        "running": True, "progress": 0, "total": 0, "current_url": "",
        "leads_found": 0, "pages_crawled": 0, "errors": 0,
        "started_at": datetime.now(timezone.utc).isoformat(), "completed_at": None
    }
    visited = set()
    priority = [
        "https://indextb.com", "https://indextb.com/notice-board",
        "https://indextb.com/success-story", "https://indextb.com/sector",
        "https://indextb.com/industrial-policy",
        "https://indextb.com/page/industries-and-mines-sector",
    ]
    to_visit = list(priority)
    scan_id = str(uuid.uuid4())
    cutoff = (datetime.now(timezone.utc) - timedelta(days=recrawl_days)).isoformat()

    while to_visit and len(visited) < max_pages and crawl_state["running"]:
        url = to_visit.pop(0)
        if url in visited:
            continue
        existing = await db.crawled_pages.find_one({"url": url, "crawled_at": {"$gte": cutoff}})
        if existing:
            visited.add(url)
            crawl_state["progress"] = len(visited)
            continue
        crawl_state["current_url"] = url
        try:
            text, links = await crawl_page(url)
            if not text or len(text.strip()) < 100:
                visited.add(url)
                continue
            content_hash = hashlib.md5(text.encode()).hexdigest()
            existing_hash = await db.crawled_pages.find_one({"url": url, "content_hash": content_hash})
            leads_count = 0
            if not existing_hash:
                ai_leads = await analyze_with_prompt(text, f"IndexTB: {url}", INDEXTB_PROMPT)
                for ld in ai_leads:
                    if ld.get("recommended_action") == "ignore":
                        continue
                    doc = build_lead_doc(ld, scan_id, "indextb", url, user_id)
                    await db.leads.insert_one(doc)
                    leads_count += 1
                if ai_leads:
                    await db.usage.update_one({"user_id": user_id}, {"$inc": {"total_scans": 1, "total_leads": leads_count, "ai_calls": 1}}, upsert=True)
            await db.crawled_pages.update_one(
                {"url": url},
                {"$set": {"content_hash": content_hash, "crawled_at": datetime.now(timezone.utc).isoformat(), "leads_count": leads_count, "user_id": user_id, "text_preview": text[:200]}},
                upsert=True
            )
            for link in links:
                if link not in visited and link not in to_visit:
                    to_visit.append(link)
            crawl_state["leads_found"] += leads_count
            crawl_state["pages_crawled"] += 1
        except Exception as e:
            logger.error(f"Crawl error {url}: {e}")
            crawl_state["errors"] += 1
        visited.add(url)
        crawl_state["progress"] = len(visited)
        crawl_state["total"] = len(visited) + len(to_visit)
        await asyncio.sleep(1.5)

    await db.scans.insert_one({
        "id": scan_id, "type": "indextb_full_crawl",
        "input_summary": f"Full crawl - {crawl_state['pages_crawled']} pages, {crawl_state['leads_found']} leads",
        "leads_found": crawl_state["leads_found"], "status": "completed",
        "created_at": crawl_state.get("started_at", datetime.now(timezone.utc).isoformat()),
        "created_by": user_id
    })
    crawl_state["running"] = False
    crawl_state["completed_at"] = datetime.now(timezone.utc).isoformat()

async def crawl_indextb(url: str) -> str:
    text, _ = await crawl_page(url)
    if not text:
        raise HTTPException(status_code=400, detail="Failed to crawl URL")
    return text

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
    # Estimated billing: ~₹1.25 per AI call (Claude Sonnet 4.6)
    est_billing = round(ai_calls * 1.25, 2)

    recent_scans = await db.scans.find({"created_by": uid}, {"_id": 0}).sort("created_at", -1).to_list(5)

    return {
        "total_leads": total_leads,
        "hot_leads": hot_leads,
        "warm_leads": warm_leads,
        "cold_leads": cold_leads,
        "total_scans": total_scans,
        "ai_calls": ai_calls,
        "est_billing_inr": est_billing,
        "recent_scans": recent_scans
    }

# --- Integration Endpoints ---
@api_router.put("/integrations/{integration_type}")
async def save_integration(integration_type: str, req: IntegrationSaveRequest, request: Request):
    user = await get_current_user(request)
    await db.integrations.update_one(
        {"type": integration_type, "user_id": user["id"]},
        {"$set": {"type": integration_type, "config": req.config, "user_id": user["id"], "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    return {"message": f"{integration_type} integration saved"}

@api_router.get("/integrations")
async def list_integrations(request: Request):
    user = await get_current_user(request)
    integrations = await db.integrations.find({"user_id": user["id"]}, {"_id": 0}).to_list(20)
    for integ in integrations:
        if "config" in integ:
            for k in list(integ["config"].keys()):
                val = str(integ["config"][k])
                if len(val) > 8 and k not in ("webhook_verify_token",):
                    integ["config"][k] = val[:4] + "..." + val[-4:]
    return integrations

@api_router.get("/integrations/{integration_type}")
async def get_integration(integration_type: str, request: Request):
    user = await get_current_user(request)
    integ = await db.integrations.find_one({"type": integration_type, "user_id": user["id"]}, {"_id": 0})
    if not integ:
        return {"type": integration_type, "config": {}, "configured": False}
    masked = dict(integ)
    if "config" in masked:
        for k in list(masked["config"].keys()):
            val = str(masked["config"][k])
            if len(val) > 8 and k not in ("webhook_verify_token",):
                masked["config"][k] = val[:4] + "..." + val[-4:]
    masked["configured"] = True
    return masked

@api_router.delete("/integrations/{integration_type}")
async def delete_integration(integration_type: str, request: Request):
    user = await get_current_user(request)
    await db.integrations.delete_one({"type": integration_type, "user_id": user["id"]})
    return {"message": f"{integration_type} integration removed"}

# --- IndexTB Full Crawl Endpoints ---
@api_router.post("/indextb/crawl")
async def start_crawl(req: IndexTBCrawlRequest, request: Request):
    user = await get_current_user(request)
    if crawl_state.get("running"):
        raise HTTPException(status_code=409, detail="Crawl already running. Stop it first.")
    asyncio.create_task(run_full_crawl(user["id"], req.max_pages, req.recrawl_days))
    return {"message": "Full site crawl started", "max_pages": req.max_pages}

@api_router.post("/indextb/stop")
async def stop_crawl(request: Request):
    await get_current_user(request)
    crawl_state["running"] = False
    return {"message": "Crawl stop requested"}

@api_router.get("/indextb/status")
async def get_crawl_status(request: Request):
    await get_current_user(request)
    return crawl_state

@api_router.get("/indextb/pages")
async def get_crawled_pages(request: Request, limit: int = 100):
    user = await get_current_user(request)
    pages = await db.crawled_pages.find({"user_id": user["id"]}, {"_id": 0}).sort("crawled_at", -1).to_list(limit)
    return pages

# --- WhatsApp Endpoints ---
@api_router.get("/whatsapp/webhook")
async def wa_verify(request: Request):
    mode = request.query_params.get("hub.mode")
    token = request.query_params.get("hub.verify_token")
    challenge = request.query_params.get("hub.challenge")
    integ = await db.integrations.find_one({"type": "whatsapp"})
    vt = integ["config"].get("webhook_verify_token", "") if integ and "config" in integ else ""
    if mode == "subscribe" and token == vt:
        return Response(content=challenge, media_type="text/plain")
    raise HTTPException(status_code=403, detail="Verification failed")

@api_router.post("/whatsapp/webhook")
async def wa_receive(request: Request):
    try:
        body = await request.json()
        for entry in body.get("entry", []):
            for change in entry.get("changes", []):
                if change.get("field") == "messages":
                    value = change.get("value", {})
                    contacts = {c.get("wa_id", ""): c.get("profile", {}).get("name", "") for c in value.get("contacts", [])}
                    for msg in value.get("messages", []):
                        text = ""
                        if msg.get("type") == "text":
                            text = msg.get("text", {}).get("body", "")
                        elif msg.get("type") == "image":
                            text = msg.get("image", {}).get("caption", "")
                        if text:
                            await db.whatsapp_messages.insert_one({
                                "id": str(uuid.uuid4()),
                                "wa_message_id": msg.get("id", ""),
                                "from_number": msg.get("from", ""),
                                "from_name": contacts.get(msg.get("from", ""), "Unknown"),
                                "text": text,
                                "msg_type": msg.get("type", "text"),
                                "wa_timestamp": msg.get("timestamp", ""),
                                "processed": False,
                                "received_at": datetime.now(timezone.utc).isoformat()
                            })
    except Exception as e:
        logger.error(f"Webhook error: {e}")
    return {"status": "ok"}

@api_router.get("/whatsapp/messages")
async def get_wa_messages(request: Request, hours_back: int = 24, limit: int = 200):
    await get_current_user(request)
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=hours_back)).isoformat()
    msgs = await db.whatsapp_messages.find({"received_at": {"$gte": cutoff}}, {"_id": 0}).sort("received_at", -1).to_list(limit)
    total = await db.whatsapp_messages.count_documents({"received_at": {"$gte": cutoff}})
    unprocessed = await db.whatsapp_messages.count_documents({"received_at": {"$gte": cutoff}, "processed": False})
    return {"messages": msgs, "total": total, "unprocessed": unprocessed}

@api_router.post("/whatsapp/scan")
async def scan_wa(request: Request, hours_back: int = 24):
    user = await get_current_user(request)
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=hours_back)).isoformat()
    msgs = await db.whatsapp_messages.find({"processed": False, "received_at": {"$gte": cutoff}}, {"_id": 0}).to_list(500)
    if not msgs:
        return {"message": "No new unprocessed messages", "leads_found": 0, "messages_processed": 0}
    combined = "\n---\n".join([f"From: {m.get('from_name', m.get('from_number','Unknown'))}\nMessage: {m['text']}" for m in msgs])
    scan_id = str(uuid.uuid4())
    ai_leads = await analyze_with_prompt(combined, "WhatsApp Messages", WHATSAPP_PROMPT)
    stored = []
    for ld in ai_leads:
        if ld.get("recommended_action") == "ignore":
            continue
        doc = build_lead_doc(ld, scan_id, "whatsapp", None, user["id"])
        doc["raw_text"] = combined[:2000]
        await db.leads.insert_one(doc)
        doc.pop("_id", None)
        stored.append(doc)
    msg_ids = [m["id"] for m in msgs]
    await db.whatsapp_messages.update_many({"id": {"$in": msg_ids}}, {"$set": {"processed": True}})
    await db.scans.insert_one({"id": scan_id, "type": "whatsapp_auto", "input_summary": f"Auto-scanned {len(msgs)} messages ({hours_back}h)", "leads_found": len(stored), "status": "completed", "created_at": datetime.now(timezone.utc).isoformat(), "created_by": user["id"]})
    await db.usage.update_one({"user_id": user["id"]}, {"$inc": {"total_scans": 1, "total_leads": len(stored), "ai_calls": 1}}, upsert=True)
    return {"scan_id": scan_id, "messages_processed": len(msgs), "leads_found": len(stored), "leads": stored}

@api_router.post("/whatsapp/groups")
async def add_wa_group(request: Request):
    user = await get_current_user(request)
    body = await request.json()
    doc = {
        "id": str(uuid.uuid4()),
        "name": body.get("name", "").strip(),
        "group_id": body.get("group_id", "").strip(),
        "user_id": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.whatsapp_groups.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api_router.get("/whatsapp/groups")
async def list_wa_groups(request: Request):
    user = await get_current_user(request)
    groups = await db.whatsapp_groups.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return groups

@api_router.delete("/whatsapp/groups/{gid}")
async def delete_wa_group(gid: str, request: Request):
    user = await get_current_user(request)
    await db.whatsapp_groups.delete_one({"id": gid, "user_id": user["id"]})
    return {"message": "Group removed"}

@api_router.post("/whatsapp/send-to-groups")
async def send_to_groups(request: Request):
    user = await get_current_user(request)
    form = await request.form()
    message = form.get("message", "")
    group_ids_raw = form.get("group_ids", "[]")
    group_ids = json.loads(group_ids_raw) if isinstance(group_ids_raw, str) else []
    file = form.get("file")

    integ = await db.integrations.find_one({"type": "whatsapp", "user_id": user["id"]})
    if not integ or not integ.get("config"):
        raise HTTPException(status_code=400, detail="WhatsApp Business API not configured. Add credentials in Integrations.")
    config = integ["config"]
    phone_id = config.get("phone_number_id")
    token = config.get("access_token")
    if not phone_id or not token:
        raise HTTPException(status_code=400, detail="WhatsApp credentials incomplete")

    # Upload media if file attached
    media_id = None
    file_content_type = ""
    file_name = ""
    if file and file.filename:
        file_name = file.filename
        file_content_type = file.content_type or ""
        media_data = await file.read()
        async with httpx.AsyncClient(timeout=60) as http:
            resp = await http.post(
                f"https://graph.facebook.com/v21.0/{phone_id}/media",
                headers={"Authorization": f"Bearer {token}"},
                files={"file": (file_name, media_data, file_content_type)},
                data={"messaging_product": "whatsapp"}
            )
            if resp.status_code == 200:
                media_id = resp.json().get("id")
            else:
                logger.error(f"Media upload failed: {resp.text}")

    groups = await db.whatsapp_groups.find({"id": {"$in": group_ids}, "user_id": user["id"]}, {"_id": 0}).to_list(100)
    results = []
    async with httpx.AsyncClient(timeout=30) as http:
        for group in groups:
            gid = group.get("group_id", "")
            try:
                payload = {"messaging_product": "whatsapp", "to": gid}
                if media_id:
                    if "image" in file_content_type:
                        payload["type"] = "image"
                        payload["image"] = {"id": media_id}
                        if message:
                            payload["image"]["caption"] = message
                    else:
                        payload["type"] = "document"
                        payload["document"] = {"id": media_id, "filename": file_name}
                        if message:
                            payload["document"]["caption"] = message
                else:
                    payload["type"] = "text"
                    payload["text"] = {"body": message}
                resp = await http.post(
                    f"https://graph.facebook.com/v21.0/{phone_id}/messages",
                    headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                    json=payload
                )
                results.append({"group": group["name"], "group_id": gid, "status": "sent" if resp.status_code == 200 else "failed", "code": resp.status_code})
            except Exception as e:
                results.append({"group": group["name"], "group_id": gid, "status": "error", "error": str(e)})
    await db.scans.insert_one({"id": str(uuid.uuid4()), "type": "whatsapp_group_message", "input_summary": f"Sent to {len(groups)} groups", "leads_found": 0, "status": "completed", "created_at": datetime.now(timezone.utc).isoformat(), "created_by": user["id"]})
    sent = len([r for r in results if r["status"] == "sent"])
    return {"sent": sent, "failed": len(results) - sent, "total": len(results), "results": results}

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
    await db.crawled_pages.create_index("url")
    await db.crawled_pages.create_index("user_id")
    await db.whatsapp_messages.create_index("received_at")
    await db.integrations.create_index([("type", 1), ("user_id", 1)], unique=True)
    await db.whatsapp_groups.create_index("user_id")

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
