"""MongoDB models with PyObjectId support."""
from datetime import datetime, timezone
from typing import Annotated, Optional, List, Any
from bson import ObjectId
from pydantic import BaseModel, BeforeValidator, ConfigDict, EmailStr, Field
import uuid


def _validate_object_id(v: Any) -> str:
    if isinstance(v, ObjectId):
        return str(v)
    if isinstance(v, str):
        return v
    raise ValueError(f"Invalid id type: {type(v)}")


PyObjectId = Annotated[str, BeforeValidator(_validate_object_id)]


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ============ Permissions ============
PERMISSION_DEFS = [
    {"key": "customers", "label": "Müşteriler", "group": "Modüller"},
    {"key": "last_contacts", "label": "Son Temaslar", "group": "Modüller"},
    {"key": "lead_finder", "label": "Müşteri Bul", "group": "Modüller"},
    {"key": "trainings", "label": "Eğitimler", "group": "Modüller"},
    {"key": "catalog", "label": "E&R Kataloğu", "group": "Modüller"},
    {"key": "notes", "label": "Not Analizi", "group": "Modüller"},
    {"key": "reports", "label": "Raporlar", "group": "Modüller"},
    {"key": "users", "label": "Kullanıcı Yönetimi", "group": "Modüller"},
    {"key": "can_delete", "label": "Silme Yetkisi", "group": "Özel Yetkiler"},
    {"key": "can_create_users", "label": "Kullanıcı Ekleme Yetkisi", "group": "Özel Yetkiler"},
]
ALL_PERMISSIONS = [p["key"] for p in PERMISSION_DEFS]
DEFAULT_PERMISSIONS = [
    "customers",
    "last_contacts",
    "trainings",
    "catalog",
    "notes",
    "reports",
]


# ============ Auth ============
class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str
    role: str = "user"
    permissions: Optional[List[str]] = None


class UserUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    password: Optional[str] = None
    permissions: Optional[List[str]] = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserPublic(BaseModel):
    id: str
    email: EmailStr
    name: str
    role: str
    created_at: str
    permissions: List[str] = Field(default_factory=list)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


# ============ Customer ============
CUSTOMER_TEMPERATURES = ["sıcak", "ılık", "soğuk", "pasif"]


class CustomerBase(BaseModel):
    company_name: str
    contact_person: Optional[str] = ""
    email: Optional[str] = ""
    email2: Optional[str] = ""
    phone: Optional[str] = ""
    address: Optional[str] = ""
    sector: Optional[str] = ""
    temperature: Optional[str] = ""
    notes: Optional[str] = ""


class CustomerCreate(CustomerBase):
    pass


class CustomerUpdate(BaseModel):
    company_name: Optional[str] = None
    contact_person: Optional[str] = None
    email: Optional[str] = None
    email2: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    sector: Optional[str] = None
    temperature: Optional[str] = None
    notes: Optional[str] = None


class Customer(CustomerBase):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    reminder_snoozed_until: Optional[str] = ""
    created_by: Optional[str] = ""
    created_by_name: Optional[str] = ""
    created_at: str = Field(default_factory=utcnow_iso)
    updated_at: str = Field(default_factory=utcnow_iso)


# ============ Customer Contacts & Files ============
REMINDER_MONTHS = {"sıcak": 2, "ılık": 4, "soğuk": 6, "pasif": 8}

CONTACT_TYPES = [
    "Telefon",
    "E-posta",
    "Toplantı",
    "Ziyaret",
    "Teklif Gönderildi",
    "Katalog Paylaşıldı",
    "İçerik Paylaşıldı",
    "Diğer",
]

# Paylaşım raporu kategorileri: temas türü veya açıklama metnindeki anahtar kelimelerle eşleşir
SHARE_CATEGORIES = {
    "teklif": {
        "label": "Teklif",
        "label_upper": "TEKLİF",
        "keywords": ["teklif", "proposal"],
    },
    "katalog": {
        "label": "Katalog",
        "label_upper": "KATALOG",
        "keywords": ["katalog", "catalog", "brosur", "brosür"],
    },
    "icerik": {
        "label": "İçerik",
        "label_upper": "İÇERİK",
        "keywords": ["icerik", "sunum", "dokuman", "makale", "egitim notu"],
    },
}


class ReminderSnoozeRequest(BaseModel):
    days: int = 7


class ContactCreate(BaseModel):
    date: str
    type: str = "Telefon"
    description: Optional[str] = ""


class ContactEntry(ContactCreate):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    customer_id: str = ""
    created_by: Optional[str] = ""
    created_by_name: Optional[str] = ""
    created_at: str = Field(default_factory=utcnow_iso)


class CustomerFileMeta(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    customer_id: str = ""
    filename: str = ""
    content_type: str = "application/octet-stream"
    size: int = 0
    category: str = "genel"
    uploaded_at: str = Field(default_factory=utcnow_iso)


# ============ Training ============
class EquipmentItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    quantity: int = 1
    checked: bool = False
    notes: Optional[str] = ""


class LogisticsInfo(BaseModel):
    location: Optional[str] = ""
    venue_name: Optional[str] = ""
    accommodation: Optional[str] = ""
    accommodation_checked: bool = False
    transportation: Optional[str] = ""
    transportation_checked: bool = False
    reservation_status: Optional[str] = "Beklemede"
    notes: Optional[str] = ""


class TrainingBase(BaseModel):
    name: str
    category: Optional[str] = ""
    description: Optional[str] = ""
    customer_id: Optional[str] = ""
    customer_name: Optional[str] = ""
    trainer: Optional[str] = ""
    start_date: Optional[str] = ""
    end_date: Optional[str] = ""
    participant_count: Optional[int] = 0
    status: str = "planlandı"  # planlandı, devam-ediyor, tamamlandı, iptal
    source: str = "manuel"  # manuel veya enr
    enr_source_url: Optional[str] = ""


class TrainingCreate(TrainingBase):
    equipment: List[EquipmentItem] = Field(default_factory=list)
    logistics: LogisticsInfo = Field(default_factory=LogisticsInfo)


class TrainingUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None
    trainer: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    participant_count: Optional[int] = None
    status: Optional[str] = None
    equipment: Optional[List[EquipmentItem]] = None
    logistics: Optional[LogisticsInfo] = None


class Training(TrainingBase):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    equipment: List[EquipmentItem] = Field(default_factory=list)
    logistics: LogisticsInfo = Field(default_factory=LogisticsInfo)
    created_at: str = Field(default_factory=utcnow_iso)
    updated_at: str = Field(default_factory=utcnow_iso)


# ============ Notes & Reports ============
class NoteUpload(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    training_id: Optional[str] = ""
    training_name: Optional[str] = ""
    extracted_text: str = ""
    raw_text: Optional[str] = ""
    image_count: int = 0
    created_at: str = Field(default_factory=utcnow_iso)


class OCRRequest(BaseModel):
    images_base64: List[str]
    training_id: Optional[str] = ""
    training_name: Optional[str] = ""


class ReportGenerateRequest(BaseModel):
    notes_text: str
    training_name: str
    trainer: Optional[str] = "M. Rifat BAYRAÇ"
    training_date: Optional[str] = ""
    customer_name: Optional[str] = ""
    training_id: Optional[str] = ""
    participant_count: Optional[int] = 0


class Report(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    training_id: Optional[str] = ""
    training_name: str
    trainer: str = ""
    training_date: str = ""
    customer_name: str = ""
    content: str = ""  # Markdown formatted report
    sections: dict = Field(default_factory=dict)
    raw_notes: str = ""
    created_at: str = Field(default_factory=utcnow_iso)


# ============ ENR Catalog ============
class ENRTraining(BaseModel):
    name: str
    category: str
    description: Optional[str] = ""
    source_url: str = "https://www.enr.com.tr"


# ============ Lead Finder ============
class LeadSearchRequest(BaseModel):
    sector: str
    query: Optional[str] = ""
    count: int = 10


class LeadExportRequest(BaseModel):
    sector: Optional[str] = ""
    leads: List[dict]
