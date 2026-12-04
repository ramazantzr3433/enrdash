"""E&R Internal Training Management - FastAPI backend."""
import os
import io
import re
import base64
import logging
from pathlib import Path
from urllib.parse import quote
from typing import List, Optional
from datetime import datetime, timezone, timedelta, date as date_cls
from dateutil.relativedelta import relativedelta

# Load .env BEFORE any other module imports os.environ values at module-level
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from fastapi import (
    FastAPI,
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form,
    status,
)
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient

from models import (
    UserCreate,
    UserUpdate,
    UserLogin,
    UserPublic,
    TokenResponse,
    PERMISSION_DEFS,
    ALL_PERMISSIONS,
    DEFAULT_PERMISSIONS,
    Customer,
    CustomerCreate,
    CustomerUpdate,
    ContactCreate,
    ContactEntry,
    ReminderSnoozeRequest,
    REMINDER_MONTHS,
    SHARE_CATEGORIES,
    CustomerFileMeta,
    Training,
    TrainingCreate,
    TrainingUpdate,
    EquipmentItem,
    LogisticsInfo,
    NoteUpload,
    OCRRequest,
    ReportGenerateRequest,
    Report,
    ENRTraining,
    LeadSearchRequest,
    LeadExportRequest,
    utcnow_iso,
)
from auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user_token,
)
from importer import parse_excel, parse_docx
from calendar_importer import parse_yearly_calendar, list_sheets as list_calendar_sheets
from scraper import fetch_enr_catalog
from llm_service import (
    extract_text_from_images,
    generate_report,
    parse_report_sections,
    find_leads,
)
from report_export import export_to_docx, export_to_pdf
import uuid


class PrefixedDatabase:
    """`db.customers` -> `<prefix>customers` koleksiyonu.

    Ortak veritabanında (ör. tikabasa_s) E&R koleksiyonlarını `enr_` önekiyle
    ayırmak için kullanılır.
    """

    def __init__(self, database, prefix: str):
        self._database = database
        self._prefix = prefix

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        return self._database[f"{self._prefix}{name}"]

    def __getitem__(self, name):
        return self._database[f"{self._prefix}{name}"]


mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = PrefixedDatabase(client[os.environ["DB_NAME"]], os.environ.get("COLLECTION_PREFIX", ""))


app = FastAPI(title="E&R Internal Training Platform", version="1.0.0")
api_router = APIRouter(prefix="/api")


# ============ Helpers ============
def _clean_doc(doc):
    if doc and "_id" in doc:
        doc.pop("_id", None)
    return doc


async def _get_user_by_id(user_id: str):
    doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    return doc


def _effective_permissions(user: dict) -> List[str]:
    """Admin has everything; users with no permissions field fall back to defaults."""
    if user.get("role") == "admin":
        return list(ALL_PERMISSIONS)
    perms = user.get("permissions")
    if perms is None:
        return list(DEFAULT_PERMISSIONS)
    return [p for p in perms if p in ALL_PERMISSIONS]


async def get_current_user(payload: dict = Depends(get_current_user_token)) -> dict:
    user = await _get_user_by_id(payload["sub"])
    if not user:
        raise HTTPException(status_code=401, detail="Kullanıcı bulunamadı")
    user["permissions"] = _effective_permissions(user)
    return user


def require_perm(perm: str):
    async def _dep(user: dict = Depends(get_current_user)) -> dict:
        if perm not in user["permissions"]:
            raise HTTPException(status_code=403, detail="Bu işlem için yetkiniz yok")
        return user

    return _dep


def _user_public(doc: dict) -> UserPublic:
    return UserPublic(
        id=doc["id"],
        email=doc["email"],
        name=doc["name"],
        role=doc.get("role", "user"),
        created_at=doc["created_at"],
        permissions=_effective_permissions(doc),
    )


# ============ Health ============
@api_router.get("/")
async def root():
    return {"message": "E&R Internal Training Platform API", "status": "ok"}


# ============ Auth ============
@api_router.post("/auth/register", response_model=TokenResponse)
async def register(payload: UserCreate):
    """Bootstrap only: allowed when no users exist yet. First user becomes admin."""
    user_count = await db.users.count_documents({})
    if user_count > 0:
        raise HTTPException(
            status_code=403,
            detail="Kayıt kapalı. Yeni kullanıcı yalnızca yönetici tarafından Kullanıcılar sayfasından eklenebilir.",
        )

    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "email": payload.email.lower(),
        "name": payload.name,
        "role": "admin",
        "permissions": list(ALL_PERMISSIONS),
        "password_hash": hash_password(payload.password),
        "created_at": utcnow_iso(),
    }
    await db.users.insert_one(user_doc)

    token = create_access_token(user_id, payload.email.lower())
    return TokenResponse(access_token=token, user=_user_public(user_doc))


@api_router.post("/auth/login", response_model=TokenResponse)
async def login(payload: UserLogin):
    doc = await db.users.find_one({"email": payload.email.lower()}, {"_id": 0})
    if not doc or not verify_password(payload.password, doc.get("password_hash") or ""):
        raise HTTPException(status_code=401, detail="E-posta veya şifre hatalı")

    token = create_access_token(doc["id"], doc["email"])
    return TokenResponse(access_token=token, user=_user_public(doc))


@api_router.get("/auth/me", response_model=UserPublic)
async def me(user: dict = Depends(get_current_user)):
    return _user_public(user)


# ============ User Management ============
@api_router.get("/permissions")
async def list_permissions(_: dict = Depends(get_current_user)):
    return {"permissions": PERMISSION_DEFS, "defaults": DEFAULT_PERMISSIONS}


@api_router.get("/users", response_model=List[UserPublic])
async def list_users(_: dict = Depends(require_perm("users"))):
    docs = await db.users.find({}, {"_id": 0}).sort("created_at", 1).to_list(500)
    return [_user_public(d) for d in docs]


@api_router.post("/users", response_model=UserPublic)
async def create_user(payload: UserCreate, _: dict = Depends(require_perm("can_create_users"))):
    email = payload.email.lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Bu e-posta zaten kayıtlı")

    role = payload.role if payload.role in ("admin", "user") else "user"
    perms = (
        list(ALL_PERMISSIONS)
        if role == "admin"
        else [p for p in (payload.permissions or []) if p in ALL_PERMISSIONS]
    )
    user_doc = {
        "id": str(uuid.uuid4()),
        "email": email,
        "name": payload.name,
        "role": role,
        "permissions": perms,
        "password_hash": hash_password(payload.password),
        "created_at": utcnow_iso(),
    }
    await db.users.insert_one(user_doc)
    return _user_public(user_doc)


@api_router.put("/users/{user_id}", response_model=UserPublic)
async def update_user(
    user_id: str, payload: UserUpdate, current: dict = Depends(require_perm("users"))
):
    doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")

    updates = {}
    if payload.name is not None:
        updates["name"] = payload.name
    if payload.role is not None and payload.role in ("admin", "user"):
        updates["role"] = payload.role
    if payload.permissions is not None:
        updates["permissions"] = [p for p in payload.permissions if p in ALL_PERMISSIONS]
    if updates.get("role") == "admin":
        updates["permissions"] = list(ALL_PERMISSIONS)
    if payload.password:
        if len(payload.password) < 6:
            raise HTTPException(status_code=400, detail="Şifre en az 6 karakter olmalı")
        updates["password_hash"] = hash_password(payload.password)

    if doc["id"] == current["id"] and updates.get("role") == "user":
        raise HTTPException(status_code=400, detail="Kendi yönetici yetkinizi kaldıramazsınız")

    if updates:
        await db.users.update_one({"id": user_id}, {"$set": updates})
    fresh = await db.users.find_one({"id": user_id}, {"_id": 0})
    return _user_public(fresh)


@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, current: dict = Depends(require_perm("users"))):
    if user_id == current["id"]:
        raise HTTPException(status_code=400, detail="Kendi hesabınızı silemezsiniz")
    doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    if doc.get("role") == "admin":
        admin_count = await db.users.count_documents({"role": "admin"})
        if admin_count <= 1:
            raise HTTPException(status_code=400, detail="Son yönetici hesabı silinemez")
    await db.users.delete_one({"id": user_id})
    return {"deleted": True}


# ============ Customers ============
@api_router.get("/customers", response_model=List[Customer])
async def list_customers(_: dict = Depends(get_current_user_token)):
    docs = await db.customers.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return [Customer(**d) for d in docs]


@api_router.post("/customers", response_model=Customer)
async def create_customer(payload: CustomerCreate, user: dict = Depends(get_current_user)):
    customer = Customer(
        **payload.model_dump(),
        created_by=user["id"],
        created_by_name=user.get("name") or user.get("email", ""),
    )
    await db.customers.insert_one(customer.model_dump())
    return customer


@api_router.get("/customers/template")
async def download_customer_template(_: dict = Depends(get_current_user_token)):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = "Müşteriler"
    headers = ["Firma İsmi", "Yetkili Kişi", "Sektör", "E-posta", "Telefon", "Adres", "Notlar"]
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="0A2540")
    ws.append([
        "Örnek İlaç A.Ş.",
        "Ahmet Yılmaz",
        "İlaç",
        "ahmet.yilmaz@ornek.com",
        "+90 532 000 00 00",
        "Maslak, İstanbul",
        "Örnek satır — silip kendi verilerinizi girin",
    ])
    for col, w in zip("ABCDEFG", [28, 22, 16, 30, 20, 34, 40]):
        ws.column_dimensions[col].width = w

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename*=UTF-8''musteri_sablonu.xlsx"},
    )


@api_router.get("/customers/last-contacts")
async def customers_last_contacts(
    start: Optional[str] = None,
    end: Optional[str] = None,
    _: dict = Depends(require_perm("last_contacts")),
):
    customers = await db.customers.find({}, {"_id": 0}).to_list(2000)
    query = {}
    if start:
        query.setdefault("date", {})["$gte"] = start
    if end:
        query.setdefault("date", {})["$lte"] = end
    contacts = await db.customer_contacts.find(query, {"_id": 0}).to_list(10000)

    latest = {}
    counts = {}
    for c in contacts:
        cid = c.get("customer_id")
        counts[cid] = counts.get(cid, 0) + 1
        cur = latest.get(cid)
        if not cur or (c.get("date", ""), c.get("created_at", "")) > (
            cur.get("date", ""),
            cur.get("created_at", ""),
        ):
            latest[cid] = c

    out = []
    for cust in customers:
        lc = latest.get(cust["id"])
        out.append(
            {
                "customer_id": cust["id"],
                "company_name": cust.get("company_name", ""),
                "contact_person": cust.get("contact_person", ""),
                "last_contact": (
                    {
                        "date": lc.get("date", ""),
                        "type": lc.get("type", ""),
                        "description": lc.get("description", ""),
                    }
                    if lc
                    else None
                ),
                "contact_count": counts.get(cust["id"], 0),
            }
        )

    with_contact = sorted(
        [o for o in out if o["last_contact"]],
        key=lambda o: o["last_contact"]["date"],
        reverse=True,
    )
    without_contact = sorted(
        [o for o in out if not o["last_contact"]],
        key=lambda o: (o["company_name"] or "").lower(),
    )
    return with_contact + without_contact


# ============ Lead Finder ============
@api_router.post("/leads/search")
async def search_leads(payload: LeadSearchRequest, _: dict = Depends(require_perm("lead_finder"))):
    if not payload.sector.strip():
        raise HTTPException(status_code=400, detail="Sektör seçmelisiniz")
    count = max(5, min(payload.count or 10, 20))

    existing = await db.customers.find({}, {"_id": 0, "company_name": 1}).to_list(2000)
    exclude = [c.get("company_name", "") for c in existing if c.get("company_name")]

    try:
        leads = await find_leads(payload.sector.strip(), (payload.query or "").strip(), exclude, count)
    except Exception as e:
        logging.exception("Lead search failed")
        raise HTTPException(status_code=502, detail=f"AI araması başarısız oldu: {e}")

    existing_lower = {n.lower() for n in exclude}
    for lead in leads:
        lead["already_customer"] = lead["company_name"].lower() in existing_lower
    return {"sector": payload.sector, "leads": leads}


@api_router.post("/leads/export")
async def export_leads(payload: LeadExportRequest, _: dict = Depends(require_perm("lead_finder"))):
    if not payload.leads:
        raise HTTPException(status_code=400, detail="Dışa aktarılacak firma yok")

    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment

    wb = Workbook()
    ws = wb.active
    ws.title = "Potansiyel Müşteriler"
    headers = [
        "Firma İsmi", "Açıklama", "Şehir", "Web Sitesi", "E-posta", "Telefon",
        "LinkedIn Şirket Sayfası", "Hedef Unvanlar", "LinkedIn Kişi Arama Linkleri",
    ]
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="0A2540")

    for lead in payload.leads:
        name = str(lead.get("company_name", "")).strip()
        titles = [str(t).strip() for t in (lead.get("target_titles") or []) if str(t).strip()]
        search_links = "\n".join(
            f"{t}: https://www.linkedin.com/search/results/people/?keywords={quote(f'{name} {t}')}"
            for t in titles
        )
        ws.append([
            name,
            str(lead.get("description", "")),
            str(lead.get("city", "")),
            str(lead.get("website", "")),
            str(lead.get("email", "")),
            str(lead.get("phone", "")),
            str(lead.get("linkedin_company", "")),
            ", ".join(titles),
            search_links,
        ])

    for col, w in zip("ABCDEFGHI", [28, 45, 14, 28, 28, 20, 38, 34, 60]):
        ws.column_dimensions[col].width = w
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    sector_slug = quote((payload.sector or "liste").replace(" ", "_"))
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''musteri_bul_{sector_slug}.xlsx"},
    )


# ============ Paylaşım Raporu (Teklif / Katalog / İçerik) ============
_TR_TRANS = str.maketrans("İIŞĞÜÖÇşğüöçı", "iisguocsguoci")


def _tr_norm(text: Optional[str]) -> str:
    return str(text or "").translate(_TR_TRANS).lower()


def _share_categories_of(contact: dict) -> List[str]:
    blob = _tr_norm(f"{contact.get('type', '')} {contact.get('description', '')}")
    return [
        key for key, cfg in SHARE_CATEGORIES.items() if any(kw in blob for kw in cfg["keywords"])
    ]


def _fmt_tr_date(value: Optional[str]) -> str:
    d = _to_date(value)
    return d.strftime("%d.%m.%Y") if d else ""


async def _build_share_report(start: Optional[str], end: Optional[str], types: Optional[str]):
    selected = [t.strip() for t in (types or "").split(",") if t.strip() in SHARE_CATEGORIES]
    if not selected:
        selected = list(SHARE_CATEGORIES.keys())

    query: dict = {}
    if start or end:
        date_q = {}
        if start:
            date_q["$gte"] = start
        if end:
            date_q["$lte"] = end
        query["date"] = date_q

    contacts = await db.customer_contacts.find(query, {"_id": 0}).to_list(50000)

    grouped: dict = {}
    for ct in contacts:
        cats = [c for c in _share_categories_of(ct) if c in selected]
        if not cats:
            continue
        row = grouped.setdefault(ct["customer_id"], {"shares": {}, "count": 0})
        row["count"] += 1
        for cat in cats:
            prev = row["shares"].get(cat)
            if prev is None or (ct.get("date") or "") > (prev.get("date") or ""):
                row["shares"][cat] = {
                    "date": ct.get("date", ""),
                    "type": ct.get("type", ""),
                    "description": ct.get("description", ""),
                    "created_by_name": ct.get("created_by_name", ""),
                }

    customers = await db.customers.find(
        {"id": {"$in": list(grouped.keys())}}, {"_id": 0}
    ).to_list(5000)
    by_id = {c["id"]: c for c in customers}

    rows = []
    for cid, data in grouped.items():
        c = by_id.get(cid)
        if not c:
            continue
        rows.append(
            {
                "customer_id": cid,
                "company_name": c.get("company_name", ""),
                "contact_person": c.get("contact_person", ""),
                "sector": c.get("sector", ""),
                "address": c.get("address", ""),
                "temperature": c.get("temperature", ""),
                "created_by_name": c.get("created_by_name", ""),
                "share_creators": ", ".join(
                    sorted(
                        {
                            s.get("created_by_name", "")
                            for s in data["shares"].values()
                            if s.get("created_by_name")
                        }
                    )
                ),
                "share_count": data["count"],
                "shares": data["shares"],
                "categories": sorted(data["shares"].keys()),
            }
        )
    rows.sort(key=lambda r: _tr_norm(r["company_name"]))

    return {
        "selected": selected,
        "categories": {k: SHARE_CATEGORIES[k]["label"] for k in SHARE_CATEGORIES},
        "customer_count": len(rows),
        "share_count": sum(r["share_count"] for r in rows),
        "start": start or "",
        "end": end or "",
        "rows": rows,
    }


@api_router.get("/contacts/share-report")
async def share_report(
    start: Optional[str] = None,
    end: Optional[str] = None,
    types: Optional[str] = None,
    _: dict = Depends(get_current_user),
):
    return await _build_share_report(start, end, types)


@api_router.get("/contacts/share-report/export")
async def share_report_export(
    start: Optional[str] = None,
    end: Optional[str] = None,
    types: Optional[str] = None,
    _: dict = Depends(get_current_user),
):
    report = await _build_share_report(start, end, types)
    if not report["rows"]:
        raise HTTPException(status_code=400, detail="Seçilen tarih aralığında paylaşım kaydı yok")

    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment

    wb = Workbook()
    ws = wb.active
    ws.title = "Paylasim Raporu"

    selected = report["selected"]
    headers = ["ŞİRKET", "YETKİLİ", "SEKTÖR", "ADRES"]
    widths = [34, 24, 20, 34]
    for cat in selected:
        label = SHARE_CATEGORIES[cat]["label_upper"]
        headers += [f"{label} TARİHİ", f"{label} AÇIKLAMASI"]
        widths += [16, 46]
    headers += ["PAYLAŞIM TÜRLERİ", "TOPLAM PAYLAŞIM", "KAYDEDEN"]
    widths += [24, 16, 22]

    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="0A2540")
        cell.alignment = Alignment(vertical="center", wrap_text=True)

    for r in report["rows"]:
        line = [
            r["company_name"] or "",
            r["contact_person"] or "",
            r["sector"] or "",
            r["address"] or "",
        ]
        for cat in selected:
            share = r["shares"].get(cat)
            line += [
                _fmt_tr_date(share["date"]) if share else "",
                (share["description"] or "") if share else "",
            ]
        line += [
            ", ".join(SHARE_CATEGORIES[c]["label"] for c in r["categories"]),
            r["share_count"],
            r["share_creators"] or r["created_by_name"] or "Bilinmiyor",
        ]
        ws.append(line)

    for idx, w in enumerate(widths, start=1):
        ws.column_dimensions[ws.cell(row=1, column=idx).column_letter].width = w
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    ws.freeze_panes = "A2"

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    suffix = f"{report['start'] or 'tum'}_{report['end'] or 'tarihler'}"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''paylasim_raporu_{suffix}.xlsx"
        },
    )


# ============ Customer Contacts ============
@api_router.get("/customers/{customer_id}/contacts", response_model=List[ContactEntry])
async def list_customer_contacts(customer_id: str, _: dict = Depends(get_current_user_token)):
    docs = (
        await db.customer_contacts.find({"customer_id": customer_id}, {"_id": 0})
        .sort([("date", -1), ("created_at", -1)])
        .to_list(500)
    )
    return [ContactEntry(**d) for d in docs]


@api_router.post("/customers/{customer_id}/contacts", response_model=ContactEntry)
async def add_customer_contact(
    customer_id: str,
    payload: ContactCreate,
    user: dict = Depends(get_current_user),
):
    cust = await db.customers.find_one({"id": customer_id})
    if not cust:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    entry = ContactEntry(
        customer_id=customer_id,
        created_by=user["id"],
        created_by_name=user.get("name") or user.get("email", ""),
        **payload.model_dump(),
    )
    await db.customer_contacts.insert_one(entry.model_dump())
    await db.customers.update_one(
        {"id": customer_id}, {"$unset": {"reminder_snoozed_until": ""}}
    )
    return entry


@api_router.delete("/customers/{customer_id}/contacts/{contact_id}")
async def delete_customer_contact(
    customer_id: str, contact_id: str, _: dict = Depends(get_current_user_token)
):
    result = await db.customer_contacts.delete_one({"id": contact_id, "customer_id": customer_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Kayıt bulunamadı")
    return {"ok": True}


# ============ Contact Reminders ============
def _to_date(value: Optional[str]) -> Optional[date_cls]:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).date()
    except ValueError:
        try:
            return datetime.strptime(str(value)[:10], "%Y-%m-%d").date()
        except ValueError:
            return None


@api_router.get("/reminders")
async def list_reminders(_: dict = Depends(require_perm("customers"))):
    """Customers whose contact reminder is due, based on temperature interval."""
    today = datetime.now(timezone.utc).date()
    customers = await db.customers.find(
        {"temperature": {"$in": list(REMINDER_MONTHS.keys())}}, {"_id": 0}
    ).to_list(3000)
    ids = [c["id"] for c in customers]
    contacts = await db.customer_contacts.find(
        {"customer_id": {"$in": ids}}, {"_id": 0}
    ).to_list(20000)

    latest: dict = {}
    for ct in contacts:
        cid = ct.get("customer_id")
        current = latest.get(cid)
        if current is None or (ct.get("date") or "") > (current.get("date") or ""):
            latest[cid] = ct

    items = []
    snoozed = 0
    for c in customers:
        months = REMINDER_MONTHS[c["temperature"]]
        last = latest.get(c["id"])
        ref = _to_date(last.get("date")) if last else _to_date(c.get("created_at"))
        if ref is None:
            continue
        due = ref + relativedelta(months=months)
        if due > today:
            continue
        snooze_until = _to_date(c.get("reminder_snoozed_until"))
        if snooze_until and snooze_until >= today:
            snoozed += 1
            continue
        items.append(
            {
                "customer_id": c["id"],
                "company_name": c.get("company_name", ""),
                "contact_person": c.get("contact_person", ""),
                "phone": c.get("phone", ""),
                "email": c.get("email", ""),
                "temperature": c["temperature"],
                "interval_months": months,
                "last_contact_date": last.get("date") if last else None,
                "last_contact_type": last.get("type") if last else None,
                "reference_date": ref.isoformat(),
                "due_date": due.isoformat(),
                "days_overdue": (today - due).days,
                "never_contacted": last is None,
            }
        )

    items.sort(key=lambda x: (-x["days_overdue"], x["company_name"]))
    return {
        "count": len(items),
        "snoozed": snoozed,
        "intervals": REMINDER_MONTHS,
        "items": items,
    }


@api_router.post("/customers/{customer_id}/reminder-snooze")
async def snooze_reminder(
    customer_id: str,
    payload: ReminderSnoozeRequest,
    _: dict = Depends(require_perm("customers")),
):
    days = max(1, min(365, payload.days))
    until = (datetime.now(timezone.utc).date() + timedelta(days=days)).isoformat()
    result = await db.customers.update_one(
        {"id": customer_id},
        {"$set": {"reminder_snoozed_until": until, "updated_at": utcnow_iso()}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    return {"snoozed_until": until, "days": days}


# ============ Customer Files ============
MAX_CUSTOMER_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


@api_router.post("/customers/{customer_id}/files", response_model=CustomerFileMeta)
async def upload_customer_file(
    customer_id: str,
    file: UploadFile = File(...),
    category: str = Form("genel"),
    _: dict = Depends(get_current_user_token),
):
    cust = await db.customers.find_one({"id": customer_id})
    if not cust:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")

    content = await file.read()
    if len(content) > MAX_CUSTOMER_FILE_SIZE:
        raise HTTPException(status_code=400, detail="Dosya 10 MB'den büyük olamaz")
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Boş dosya yüklenemez")

    meta = CustomerFileMeta(
        customer_id=customer_id,
        filename=file.filename or "dosya",
        content_type=file.content_type or "application/octet-stream",
        size=len(content),
        category=(category or "genel").strip() or "genel",
    )
    doc = meta.model_dump()
    doc["content_b64"] = base64.b64encode(content).decode()
    await db.customer_files.insert_one(doc)
    return meta


@api_router.get("/customers/{customer_id}/files", response_model=List[CustomerFileMeta])
async def list_customer_files(
    customer_id: str,
    category: Optional[str] = None,
    _: dict = Depends(get_current_user_token),
):
    query = {"customer_id": customer_id}
    if category == "genel":
        query["$or"] = [{"category": "genel"}, {"category": {"$exists": False}}]
    elif category:
        query["category"] = category
    docs = (
        await db.customer_files.find(query, {"_id": 0, "content_b64": 0})
        .sort("uploaded_at", -1)
        .to_list(500)
    )
    return [CustomerFileMeta(**d) for d in docs]


@api_router.get("/customers/{customer_id}/files/{file_id}/download")
async def download_customer_file(
    customer_id: str, file_id: str, _: dict = Depends(get_current_user_token)
):
    doc = await db.customer_files.find_one({"id": file_id, "customer_id": customer_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Dosya bulunamadı")
    content = base64.b64decode(doc["content_b64"])
    fname = quote(doc.get("filename") or "dosya")
    return StreamingResponse(
        io.BytesIO(content),
        media_type=doc.get("content_type") or "application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{fname}"},
    )


@api_router.delete("/customers/{customer_id}/files/{file_id}")
async def delete_customer_file(
    customer_id: str, file_id: str, _: dict = Depends(get_current_user_token)
):
    result = await db.customer_files.delete_one({"id": file_id, "customer_id": customer_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Dosya bulunamadı")
    return {"ok": True}


@api_router.get("/customers/{customer_id}", response_model=Customer)
async def get_customer(customer_id: str, _: dict = Depends(get_current_user_token)):
    doc = await db.customers.find_one({"id": customer_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    return Customer(**doc)


async def _customer_training_query(customer_id: str) -> dict:
    """Match trainings by customer_id OR (fallback) exact customer_name."""
    cust = await db.customers.find_one({"id": customer_id}, {"_id": 0, "company_name": 1})
    query = {"customer_id": customer_id}
    name = (cust or {}).get("company_name", "").strip()
    if name:
        query = {
            "$or": [
                {"customer_id": customer_id},
                {"customer_name": {"$regex": f"^{re.escape(name)}$", "$options": "i"}},
            ]
        }
    return query


@api_router.get("/customers/{customer_id}/trainings", response_model=List[Training])
async def customer_trainings(customer_id: str, _: dict = Depends(get_current_user_token)):
    query = await _customer_training_query(customer_id)
    docs = (
        await db.trainings.find(query, {"_id": 0})
        .sort("start_date", -1)
        .to_list(500)
    )
    return [Training(**d) for d in docs]


@api_router.get("/customers/{customer_id}/reports", response_model=List[Report])
async def customer_reports(customer_id: str, _: dict = Depends(get_current_user_token)):
    # Reports may be linked via training_id; find trainings first, then reports for each
    query = await _customer_training_query(customer_id)
    trs = await db.trainings.find(query, {"_id": 0, "id": 1}).to_list(1000)
    ids = [t["id"] for t in trs]
    if not ids:
        return []
    docs = (
        await db.reports.find({"training_id": {"$in": ids}}, {"_id": 0})
        .sort("created_at", -1)
        .to_list(500)
    )
    return [Report(**d) for d in docs]


@api_router.put("/customers/{customer_id}", response_model=Customer)
async def update_customer(
    customer_id: str,
    payload: CustomerUpdate,
    _: dict = Depends(get_current_user_token),
):
    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    update_data["updated_at"] = utcnow_iso()
    result = await db.customers.find_one_and_update(
        {"id": customer_id},
        {"$set": update_data},
        return_document=True,
        projection={"_id": 0},
    )
    if not result:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    return Customer(**result)


@api_router.delete("/customers/{customer_id}")
async def delete_customer(customer_id: str, _: dict = Depends(require_perm("can_delete"))):
    result = await db.customers.delete_one({"id": customer_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Müşteri bulunamadı")
    await db.customer_contacts.delete_many({"customer_id": customer_id})
    await db.customer_files.delete_many({"customer_id": customer_id})
    return {"ok": True}


@api_router.post("/customers/bulk-import")
async def bulk_import_customers(
    files: List[UploadFile] = File(...),
    user: dict = Depends(get_current_user),
):
    if not files:
        raise HTTPException(status_code=400, detail="En az bir dosya yüklemelisiniz")

    all_rows: List[dict] = []
    file_results = []

    for file in files:
        filename = (file.filename or "").lower()
        try:
            content = await file.read()
        except Exception:
            file_results.append({"file": file.filename, "imported": 0, "skipped": 0, "error": "Dosya okunamadı"})
            continue

        try:
            if filename.endswith((".xlsx", ".xls")):
                rows = parse_excel(content)
            elif filename.endswith(".docx"):
                rows = parse_docx(content)
            else:
                file_results.append({
                    "file": file.filename,
                    "imported": 0,
                    "skipped": 0,
                    "error": "Sadece .xlsx, .xls veya .docx dosyaları desteklenir",
                })
                continue
        except Exception as e:
            file_results.append({
                "file": file.filename,
                "imported": 0,
                "skipped": 0,
                "error": f"Okuma hatası: {e}",
            })
            continue

        imported_this_file = 0
        skipped_this_file = 0
        for row in rows:
            existing = await db.customers.find_one({"company_name": row["company_name"]})
            if existing:
                skipped_this_file += 1
                continue
            customer = Customer(
                **row,
                created_by=user["id"],
                created_by_name=user.get("name") or user.get("email", ""),
            )
            await db.customers.insert_one(customer.model_dump())
            all_rows.append(row)
            imported_this_file += 1

        file_results.append({
            "file": file.filename,
            "imported": imported_this_file,
            "skipped": skipped_this_file,
            "error": None,
        })

    total_imported = sum(r["imported"] for r in file_results)
    total_skipped = sum(r["skipped"] for r in file_results)

    return {
        "imported": total_imported,
        "skipped": total_skipped,
        "files_processed": len(files),
        "file_results": file_results,
        "preview": all_rows[:10],
    }


# ============ Trainings ============
@api_router.get("/trainings", response_model=List[Training])
async def list_trainings(_: dict = Depends(get_current_user_token)):
    docs = await db.trainings.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return [Training(**d) for d in docs]


@api_router.post("/trainings", response_model=Training)
async def create_training(payload: TrainingCreate, _: dict = Depends(get_current_user_token)):
    training = Training(**payload.model_dump())
    await db.trainings.insert_one(training.model_dump())
    return training


@api_router.get("/trainings/{training_id}", response_model=Training)
async def get_training(training_id: str, _: dict = Depends(get_current_user_token)):
    doc = await db.trainings.find_one({"id": training_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Eğitim bulunamadı")
    return Training(**doc)


@api_router.put("/trainings/{training_id}", response_model=Training)
async def update_training(
    training_id: str,
    payload: TrainingUpdate,
    _: dict = Depends(get_current_user_token),
):
    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    update_data["updated_at"] = utcnow_iso()
    result = await db.trainings.find_one_and_update(
        {"id": training_id},
        {"$set": update_data},
        return_document=True,
        projection={"_id": 0},
    )
    if not result:
        raise HTTPException(status_code=404, detail="Eğitim bulunamadı")
    return Training(**result)


@api_router.delete("/trainings/{training_id}")
async def delete_training(training_id: str, _: dict = Depends(require_perm("can_delete"))):
    result = await db.trainings.delete_one({"id": training_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Eğitim bulunamadı")
    return {"ok": True}


@api_router.post("/trainings/calendar-sheets")
async def calendar_sheets(
    file: UploadFile = File(...),
    _: dict = Depends(get_current_user_token),
):
    filename = (file.filename or "").lower()
    if not filename.endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="Sadece .xlsx dosyaları desteklenir")
    content = await file.read()
    try:
        sheets = list_calendar_sheets(content)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Dosya okunamadı: {e}")
    return {"sheets": sheets}


@api_router.post("/trainings/import-calendar")
async def import_yearly_calendar(
    file: UploadFile = File(...),
    sheet_name: Optional[str] = Form(None),
    trainer: Optional[str] = Form(None),
    year: int = Form(2026),
    customer_id: Optional[str] = Form(None),
    customer_name: Optional[str] = Form(None),
    _: dict = Depends(get_current_user_token),
):
    filename = (file.filename or "").lower()
    if not filename.endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="Sadece .xlsx dosyaları desteklenir")
    content = await file.read()
    try:
        rows = parse_yearly_calendar(
            content, sheet_name=sheet_name, year=year, trainer=trainer
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Takvim okunamadı: {e}")

    if not rows:
        return {"imported": 0, "skipped": 0, "preview": []}

    created: List[Training] = []
    skipped = 0
    for row in rows:
        # Avoid trivial duplicates: same trainer + name + start_date
        existing = await db.trainings.find_one({
            "name": row["name"],
            "trainer": row["trainer"],
            "start_date": row["start_date"],
        })
        if existing:
            skipped += 1
            continue
        if customer_id:
            row["customer_id"] = customer_id
        if customer_name:
            row["customer_name"] = customer_name
        training = Training(**row)
        await db.trainings.insert_one(training.model_dump())
        created.append(training)

    return {
        "imported": len(created),
        "skipped": skipped,
        "preview": [c.model_dump() for c in created[:5]],
    }


# ============ ENR Catalog ============
@api_router.get("/enr/catalog", response_model=List[ENRTraining])
async def enr_catalog(_: dict = Depends(require_perm("catalog"))):
    items = await fetch_enr_catalog()
    return [ENRTraining(**i) for i in items]


@api_router.get("/enr/search")
async def enr_search(q: str, _: dict = Depends(require_perm("catalog"))):
    items = await fetch_enr_catalog()
    q_lower = q.lower()
    filtered = [
        i for i in items
        if q_lower in i["name"].lower() or q_lower in i["category"].lower()
    ]
    return {"results": filtered}


# ============ Notes / OCR ============
@api_router.post("/notes/ocr")
async def ocr_notes(payload: OCRRequest, _: dict = Depends(require_perm("notes"))):
    if not payload.images_base64:
        raise HTTPException(status_code=400, detail="En az bir görsel gönderilmelidir")
    if len(payload.images_base64) > 10:
        raise HTTPException(status_code=400, detail="En fazla 10 görsel yüklenebilir")

    try:
        text = await extract_text_from_images(payload.images_base64)
    except Exception as e:
        logging.exception("OCR error")
        raise HTTPException(status_code=500, detail=f"OCR hatası: {e}")

    note = NoteUpload(
        training_id=payload.training_id or "",
        training_name=payload.training_name or "",
        extracted_text=text,
        image_count=len(payload.images_base64),
    )
    await db.notes.insert_one(note.model_dump())

    return {
        "id": note.id,
        "extracted_text": text,
        "image_count": note.image_count,
    }


@api_router.get("/notes", response_model=List[NoteUpload])
async def list_notes(_: dict = Depends(require_perm("notes"))):
    docs = await db.notes.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [NoteUpload(**d) for d in docs]


# ============ Reports ============
@api_router.post("/reports/generate", response_model=Report)
async def gen_report(payload: ReportGenerateRequest, _: dict = Depends(get_current_user_token)):
    if not payload.notes_text or not payload.notes_text.strip():
        raise HTTPException(status_code=400, detail="Not metni boş olamaz")
    if not payload.training_name:
        raise HTTPException(status_code=400, detail="Eğitim adı gereklidir")

    try:
        markdown = await generate_report(
            notes_text=payload.notes_text,
            training_name=payload.training_name,
            trainer=payload.trainer or "",
            training_date=payload.training_date or "",
            customer_name=payload.customer_name or "",
            participant_count=payload.participant_count or 0,
        )
    except Exception as e:
        logging.exception("Report generation error")
        raise HTTPException(status_code=500, detail=f"Rapor üretim hatası: {e}")

    sections = parse_report_sections(markdown)

    report = Report(
        training_id=payload.training_id or "",
        training_name=payload.training_name,
        trainer=payload.trainer or "",
        training_date=payload.training_date or "",
        customer_name=payload.customer_name or "",
        content=markdown,
        sections=sections,
        raw_notes=payload.notes_text,
    )
    await db.reports.insert_one(report.model_dump())
    return report


@api_router.get("/reports", response_model=List[Report])
async def list_reports(_: dict = Depends(require_perm("reports"))):
    docs = await db.reports.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [Report(**d) for d in docs]


@api_router.get("/reports/{report_id}", response_model=Report)
async def get_report(report_id: str, _: dict = Depends(get_current_user_token)):
    doc = await db.reports.find_one({"id": report_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Rapor bulunamadı")
    return Report(**doc)


@api_router.delete("/reports/{report_id}")
async def delete_report(report_id: str, _: dict = Depends(require_perm("can_delete"))):
    result = await db.reports.delete_one({"id": report_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Rapor bulunamadı")
    return {"ok": True}


@api_router.get("/reports/{report_id}/download")
async def download_report(
    report_id: str,
    format: str = "docx",
    _: dict = Depends(get_current_user_token),
):
    doc = await db.reports.find_one({"id": report_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Rapor bulunamadı")

    title = f"{doc['training_name']} Değerlendirme Raporu"
    fmt = (format or "docx").lower()

    if fmt == "pdf":
        data = export_to_pdf(doc["content"], title=title)
        media = "application/pdf"
        ext = "pdf"
    else:
        data = export_to_docx(doc["content"], title=title)
        media = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ext = "docx"

    from urllib.parse import quote
    import re as _re
    raw_name = "".join(c for c in doc["training_name"] if c.isalnum() or c in " _-")[:80] or "rapor"
    # ASCII fallback for legacy clients - collapse whitespace from stripped Turkish chars
    ascii_name = raw_name.encode("ascii", "ignore").decode("ascii")
    ascii_name = _re.sub(r"\s+", "_", ascii_name).strip("_") or "rapor"
    ascii_filename = f"{ascii_name}_rapor.{ext}"
    utf8_filename = quote(f"{raw_name}_rapor.{ext}")

    def _iter():
        yield data

    return StreamingResponse(
        _iter(),
        media_type=media,
        headers={
            "Content-Disposition": (
                f'attachment; filename="{ascii_filename}"; '
                f"filename*=UTF-8''{utf8_filename}"
            )
        },
    )


# ============ Dashboard ============
@api_router.get("/dashboard/stats")
async def dashboard_stats(_: dict = Depends(get_current_user_token)):
    customers_count = await db.customers.count_documents({})
    trainings_count = await db.trainings.count_documents({})
    planned = await db.trainings.count_documents({"status": "planlandı"})
    completed = await db.trainings.count_documents({"status": "tamamlandı"})
    in_progress = await db.trainings.count_documents({"status": "devam-ediyor"})
    reports_count = await db.reports.count_documents({})
    notes_count = await db.notes.count_documents({})

    upcoming = await db.trainings.find(
        {"status": {"$in": ["planlandı", "devam-ediyor"]}},
        {"_id": 0},
    ).sort("start_date", 1).limit(5).to_list(5)

    recent_reports = await db.reports.find({}, {"_id": 0}).sort("created_at", -1).limit(5).to_list(5)

    return {
        "customers": customers_count,
        "trainings": trainings_count,
        "planned": planned,
        "completed": completed,
        "in_progress": in_progress,
        "reports": reports_count,
        "notes": notes_count,
        "upcoming_trainings": upcoming,
        "recent_reports": [
            {"id": r["id"], "training_name": r["training_name"], "created_at": r["created_at"]}
            for r in recent_reports
        ],
    }


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def startup_seed():
    await db.users.create_index("email", unique=True)
    admin_email = os.environ.get("ADMIN_EMAIL", "").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "")
    if admin_email and admin_password:
        existing = await db.users.find_one({"email": admin_email}, {"_id": 0})
        if existing is None:
            await db.users.insert_one(
                {
                    "id": str(uuid.uuid4()),
                    "email": admin_email,
                    "name": "Admin",
                    "role": "admin",
                    "permissions": list(ALL_PERMISSIONS),
                    "password_hash": hash_password(admin_password),
                    "created_at": utcnow_iso(),
                }
            )
            logger.info("Admin hesabı oluşturuldu: %s", admin_email)
        elif existing.get("role") != "admin":
            await db.users.update_one(
                {"email": admin_email},
                {"$set": {"role": "admin", "permissions": list(ALL_PERMISSIONS)}},
            )
    await db.users.update_many({"role": "admin"}, {"$set": {"permissions": ALL_PERMISSIONS}})


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
