"""Parse E&R yearly Overview Excel calendar (RIFAT BAYRAÇ-style sheets).

Layout per sheet:
- Row 1: Title
- Row 2: Month labels (OCAK, ŞUBAT, ..., ARALIK) at columns 1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45
- Rows 3..33: for each month, 4 columns:
    col+0 = weekday name (PERŞEMBE, CUMA, ...)
    col+1 = day number (1..31)
    col+2 = marker (often "I")
    col+3 = event description / holiday name

This parser:
- Extracts non-holiday events with their dates
- Groups consecutive same-name events into one multi-day training (start_date, end_date)
- Skips holidays (KURBAN BAYRAMI, RAMAZAN, etc.) and "xxx" placeholders
"""
import io
from typing import Dict, List, Optional, Tuple
from openpyxl import load_workbook
from datetime import date


MONTH_COLS = {
    "OCAK": 1, "ŞUBAT": 5, "MART": 9, "NİSAN": 13, "MAYIS": 17, "HAZİRAN": 21,
    "TEMMUZ": 25, "AĞUSTOS": 29, "EYLÜL": 33, "EKİM": 37, "KASIM": 41, "ARALIK": 45,
}
MONTH_NUM = {name: i + 1 for i, name in enumerate(MONTH_COLS.keys())}

HOLIDAY_KEYWORDS = [
    "YENİ YIL", "BAYRAMI", "BAYRAM ARİFESİ", "ÇOCUK BAYRAMI", "İŞÇİ BAYRAMI",
    "ZAFER BAYRAMI", "DEMOKRASİ GÜNÜ", "CUMHURİYET BAYRAMI", "KURBAN", "RAMAZAN",
    "ATATÜRK'Ü ANMA",
]

MEETING_KEYWORDS = ["TOPLANTI", "ZIYARETI", "ZİYARETİ", "ONLINE", "GÖRÜŞME"]


def _is_holiday_or_skip(text: str) -> bool:
    if not text:
        return True
    t = text.strip().upper()
    if t in ("XXX", "X"):
        return True
    if any(kw in t for kw in HOLIDAY_KEYWORDS):
        return True
    return False


def _normalize_event(text: str) -> str:
    """Strip parenthetical notes for grouping consecutive days (e.g. '(sabah gidiş)')."""
    return text.split("(")[0].strip().rstrip(",.").strip().upper()


def _classify(text: str) -> str:
    u = text.upper()
    if any(k in u for k in MEETING_KEYWORDS):
        return "Toplantı"
    return "Eğitim"


def list_sheets(file_bytes: bytes) -> List[str]:
    wb = load_workbook(io.BytesIO(file_bytes), data_only=True)
    return wb.sheetnames


def parse_yearly_calendar(
    file_bytes: bytes,
    sheet_name: Optional[str] = None,
    year: int = 2026,
    trainer: Optional[str] = None,
) -> List[Dict]:
    """Return list of grouped training dicts.

    Each dict:
        name: str
        category: 'Eğitim' | 'Toplantı'
        trainer: str
        start_date: 'YYYY-MM-DD'
        end_date: 'YYYY-MM-DD'
        source: 'calendar-import'
        status: 'planlandı'
        description: original raw text + sheet name
    """
    wb = load_workbook(io.BytesIO(file_bytes), data_only=True)
    target = sheet_name or wb.sheetnames[0]
    if target not in wb.sheetnames:
        raise ValueError(f"'{target}' adlı sayfa bulunamadı")
    ws = wb[target]

    # Collect (date, raw_text) for all event cells
    events: List[Tuple[date, str]] = []
    for month_name, col_start in MONTH_COLS.items():
        month_num = MONTH_NUM[month_name]
        for r in range(3, 34):
            day_val = ws.cell(row=r, column=col_start + 1).value
            if day_val is None:
                continue
            try:
                day = int(day_val)
            except (ValueError, TypeError):
                continue
            event_val = ws.cell(row=r, column=col_start + 3).value
            if not event_val:
                continue
            event_str = str(event_val).strip()
            if not event_str:
                continue
            if _is_holiday_or_skip(event_str):
                continue
            try:
                d = date(year, month_num, day)
            except ValueError:
                continue
            events.append((d, event_str))

    if not events:
        return []

    # Sort by date
    events.sort(key=lambda x: x[0])

    # Group consecutive same-name events
    groups: List[Dict] = []
    current = None
    for d, text in events:
        norm = _normalize_event(text)
        if (
            current
            and current["_norm"] == norm
            and (d - current["_last_date"]).days == 1
        ):
            current["_last_date"] = d
            current["end_date"] = d.isoformat()
        else:
            if current:
                groups.append({k: v for k, v in current.items() if not k.startswith("_")})
            current = {
                "_norm": norm,
                "_last_date": d,
                "name": text,
                "category": _classify(text),
                "trainer": trainer or target,
                "start_date": d.isoformat(),
                "end_date": d.isoformat(),
                "source": "calendar-import",
                "status": "planlandı",
                "description": f"{target} yıllık takvimden içe aktarıldı ({year}).",
            }
    if current:
        groups.append({k: v for k, v in current.items() if not k.startswith("_")})

    return groups
