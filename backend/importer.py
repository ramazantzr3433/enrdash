"""Bulk customer import from Excel and Word documents.

Robust to varied formats:
- Excel: parses all sheets. If a header row maps to known fields, uses it.
  Otherwise falls back to positional mapping (col1=company, col2=contact, col3=email, col4=phone, col5=address).
- Word: parses tables first, then falls back to one-company-per-paragraph.
"""
import io
import re
from typing import List, Dict, Tuple
from openpyxl import load_workbook
from docx import Document


HEADER_MAP = {
    "firma": "company_name",
    "şirket": "company_name",
    "şirketler": "company_name",
    "firma adı": "company_name",
    "firma adi": "company_name",
    "firma ismi": "company_name",
    "şirket adı": "company_name",
    "company": "company_name",
    "company name": "company_name",
    "müşteri": "company_name",
    "musteri": "company_name",
    "müşteri adı": "company_name",
    "ad": "company_name",
    "isim": "company_name",
    "name": "company_name",
    "unvan": "company_name",
    "ünvan": "company_name",
    "kurum": "company_name",
    "yetkili": "contact_person",
    "kişi": "contact_person",
    "ilgili kişi": "contact_person",
    "iletişim": "contact_person",
    "contact": "contact_person",
    "contact person": "contact_person",
    "yetkili kişi": "contact_person",
    "email": "email",
    "e-posta": "email",
    "e-mail": "email",
    "eposta": "email",
    "mail": "email",
    "telefon": "phone",
    "phone": "phone",
    "tel": "phone",
    "gsm": "phone",
    "cep": "phone",
    "mobil": "phone",
    "adres": "address",
    "address": "address",
    "sektör": "sector",
    "sektor": "sector",
    "sector": "sector",
    "alan": "sector",
    "not": "notes",
    "notes": "notes",
    "notlar": "notes",
    "açıklama": "notes",
    "aciklama": "notes",
}

# Positional fallback for headerless files (or unrecognized headers)
POSITIONAL_KEYS = ["company_name", "contact_person", "email", "phone", "address", "sector", "notes"]

EMAIL_RE = re.compile(r"^[\w.+-]+@[\w-]+\.[\w.-]+$")
PHONE_RE = re.compile(r"^[+()\d\s./-]{6,25}$")


def _normalize_header(h: str) -> str:
    # \u0307 = combining dot from lowercased Turkish İ
    return (h or "").strip().lower().replace("\u0307", "")


def _map_row(headers: List[str], row: List) -> Dict:
    record = {}
    for h, v in zip(headers, row):
        key = HEADER_MAP.get(_normalize_header(h))
        if key:
            record[key] = str(v).strip() if v is not None else ""
    return record


def _detect_headers(first_row: List[str]) -> Tuple[bool, List[str]]:
    """Return (has_known_headers, normalized_headers_list)."""
    headers = [str(h) if h is not None else "" for h in first_row]
    mapped = sum(1 for h in headers if HEADER_MAP.get(_normalize_header(h)))
    return mapped >= 1, headers


def _smart_positional(row: List) -> Dict:
    """Fallback when headers aren't recognized. Auto-detect email/phone column."""
    values = [str(v).strip() if v is not None else "" for v in row]
    if all(v == "" for v in values):
        return {}

    record = {k: "" for k in POSITIONAL_KEYS}
    used = [False] * len(values)

    # Auto-detect email and phone columns first
    for i, v in enumerate(values):
        if v and EMAIL_RE.match(v):
            record["email"] = v
            used[i] = True
        elif v and PHONE_RE.match(v) and any(ch.isdigit() for ch in v) and sum(ch.isdigit() for ch in v) >= 7:
            if not record["phone"]:
                record["phone"] = v
                used[i] = True

    # Fill remaining positional slots from leftover columns in order
    remaining = [values[i] for i in range(len(values)) if not used[i]]
    slot_order = ["company_name", "contact_person", "address", "sector", "notes"]
    for slot, val in zip(slot_order, remaining):
        if val:
            record[slot] = val

    return record


def _is_header_row(values: List[str]) -> bool:
    """Heuristic: a row is a header if multiple cells match known header names."""
    norm = [_normalize_header(str(v)) for v in values if v is not None]
    matches = sum(1 for n in norm if HEADER_MAP.get(n))
    return matches >= 1


def parse_excel(file_bytes: bytes) -> List[Dict]:
    """Parse ALL sheets of an Excel file with robust header detection."""
    wb = load_workbook(io.BytesIO(file_bytes), data_only=True)
    out: List[Dict] = []

    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        rows = [r for r in ws.iter_rows(values_only=True) if r]
        if not rows:
            continue

        # Skip leading empty rows
        while rows and all(v is None or str(v).strip() == "" for v in rows[0]):
            rows.pop(0)
        if not rows:
            continue

        has_headers, headers = _detect_headers(list(rows[0]))
        data_rows = rows[1:] if has_headers else rows

        for raw in data_rows:
            if raw is None:
                continue
            row_list = list(raw)
            if all(v is None or str(v).strip() == "" for v in row_list):
                continue
            # Skip rows that look like another header (re-detect mid-sheet)
            if _is_header_row(row_list):
                continue

            if has_headers:
                rec = _map_row(headers, row_list)
                # If header mapping produced no company_name, fall back to positional
                if not rec.get("company_name"):
                    rec = _smart_positional(row_list)
            else:
                rec = _smart_positional(row_list)

            if rec.get("company_name"):
                out.append(rec)

    return out


def parse_docx(file_bytes: bytes) -> List[Dict]:
    """Parse Word document - try tables first, then paragraph lists."""
    doc = Document(io.BytesIO(file_bytes))
    out: List[Dict] = []

    for table in doc.tables:
        if not table.rows:
            continue
        first_row_values = [cell.text for cell in table.rows[0].cells]
        has_headers, headers = _detect_headers(first_row_values)
        data_rows_iter = table.rows[1:] if has_headers else table.rows

        for row in data_rows_iter:
            values = [cell.text for cell in row.cells]
            if all(v.strip() == "" for v in values):
                continue
            if _is_header_row(values):
                continue

            if has_headers:
                rec = _map_row(headers, values)
                if not rec.get("company_name"):
                    rec = _smart_positional(values)
            else:
                rec = _smart_positional(values)

            if rec.get("company_name"):
                out.append(rec)

    if not out:
        for para in doc.paragraphs:
            txt = para.text.strip()
            if not txt:
                continue
            if 1 < len(txt) < 200:
                out.append({"company_name": txt})

    return out
