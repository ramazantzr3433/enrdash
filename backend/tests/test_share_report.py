"""Share report (Teklif / Katalog / İçerik) endpoints + Excel export tests."""
import io
import os
import uuid
from datetime import date

import pytest
import requests
from openpyxl import load_workbook

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip()
BASE_URL = BASE_URL.rstrip("/")

FULL_HEADERS = ["ŞİRKET", "YETKİLİ", "SEKTÖR", "ADRES", "TEKLİF TARİHİ", "TEKLİF AÇIKLAMASI",
                "KATALOG TARİHİ", "KATALOG AÇIKLAMASI", "İÇERİK TARİHİ", "İÇERİK AÇIKLAMASI",
                "PAYLAŞIM TÜRLERİ", "TOPLAM PAYLAŞIM", "KAYDEDEN"]


@pytest.fixture(scope="module")
def H():
    r = requests.post(f"{BASE_URL}/api/auth/login",
                      json={"email": "admin@enr.com.tr", "password": "admin123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _xlsx(resp):
    wb = load_workbook(io.BytesIO(resp.content))
    ws = wb.active
    return [list(r) for r in ws.iter_rows(values_only=True)]


# --- auth gating
def test_requires_auth():
    assert requests.get(f"{BASE_URL}/api/contacts/share-report").status_code in (401, 403)
    assert requests.get(f"{BASE_URL}/api/contacts/share-report/export").status_code in (401, 403)


# --- JSON summary
def test_summary_all(H):
    r = requests.get(f"{BASE_URL}/api/contacts/share-report", headers=H)
    assert r.status_code == 200
    d = r.json()
    assert set(d["selected"]) == {"teklif", "katalog", "icerik"}
    assert d["customer_count"] == len(d["rows"])
    assert d["customer_count"] > 100 and d["share_count"] >= d["customer_count"]
    ids = [x["customer_id"] for x in d["rows"]]
    assert len(ids) == len(set(ids)), "one row per customer"
    print("ALL:", d["customer_count"], d["share_count"])


def test_summary_teklif_only(H):
    d = requests.get(f"{BASE_URL}/api/contacts/share-report?types=teklif", headers=H).json()
    assert d["selected"] == ["teklif"]
    assert all(r["categories"] == ["teklif"] for r in d["rows"])
    full = requests.get(f"{BASE_URL}/api/contacts/share-report", headers=H).json()
    assert d["customer_count"] < full["customer_count"]
    print("TEKLIF:", d["customer_count"], d["share_count"])


def test_date_range_narrows(H):
    full = requests.get(f"{BASE_URL}/api/contacts/share-report", headers=H).json()
    dates = sorted(s["date"] for r in full["rows"] for s in r["shares"].values() if s["date"])
    mid = dates[len(dates) // 2]
    d = requests.get(f"{BASE_URL}/api/contacts/share-report?start={mid}", headers=H).json()
    assert d["share_count"] < full["share_count"]
    for r in d["rows"]:
        for s in r["shares"].values():
            assert s["date"] >= mid


# --- Excel export
def test_export_full_headers(H):
    r = requests.get(f"{BASE_URL}/api/contacts/share-report/export", headers=H)
    assert r.status_code == 200
    assert "spreadsheetml" in r.headers["content-type"]
    assert ".xlsx" in r.headers.get("content-disposition", "")
    rows = _xlsx(r)
    assert rows[0] == FULL_HEADERS
    summary = requests.get(f"{BASE_URL}/api/contacts/share-report", headers=H).json()
    assert len(rows) - 1 == summary["customer_count"]


def test_export_teklif_only_headers(H):
    r = requests.get(f"{BASE_URL}/api/contacts/share-report/export?types=teklif", headers=H)
    assert r.status_code == 200
    hdr = _xlsx(r)[0]
    assert hdr == ["ŞİRKET", "YETKİLİ", "SEKTÖR", "ADRES", "TEKLİF TARİHİ", "TEKLİF AÇIKLAMASI",
                   "PAYLAŞIM TÜRLERİ", "TOPLAM PAYLAŞIM", "KAYDEDEN"]


def test_export_empty_range_400(H):
    r = requests.get(f"{BASE_URL}/api/contacts/share-report/export?start=1990-01-01&end=1990-01-02",
                     headers=H)
    assert r.status_code == 400
    assert "paylaşım" in r.json()["detail"].lower()


# --- New contact type matching (type-based, no keyword in description)
def test_new_type_matching(H):
    today = date.today().isoformat()
    c = requests.post(f"{BASE_URL}/api/customers", headers=H,
                      json={"company_name": f"ZZ_TEST_{uuid.uuid4().hex[:6]}", "sector": "Test",
                            "address": "Test Adres"})
    assert c.status_code == 200, c.text
    cid = c.json()["id"]
    try:
        before = requests.get(f"{BASE_URL}/api/contacts/share-report?start={today}&end={today}",
                              headers=H).json()
        ct = requests.post(f"{BASE_URL}/api/customers/{cid}/contacts", headers=H,
                           json={"date": today, "type": "Teklif Gönderildi", "description": "mail atıldı"})
        assert ct.status_code == 200, ct.text
        ct2 = requests.post(f"{BASE_URL}/api/customers/{cid}/contacts", headers=H,
                            json={"date": today, "type": "İçerik Paylaşıldı", "description": "x"})
        assert ct2.status_code == 200
        after = requests.get(f"{BASE_URL}/api/contacts/share-report?start={today}&end={today}",
                             headers=H).json()
        assert after["customer_count"] == before["customer_count"] + 1
        assert after["share_count"] == before["share_count"] + 2
        row = next(r for r in after["rows"] if r["customer_id"] == cid)
        assert row["categories"] == ["icerik", "teklif"]
        assert row["created_by_name"]
        # export contains this customer with Turkish date + KAYDEDEN
        x = requests.get(f"{BASE_URL}/api/contacts/share-report/export?start={today}&end={today}",
                         headers=H)
        rows = _xlsx(x)
        mine = [r for r in rows if r[0] == c.json()["company_name"]]
        assert len(mine) == 1
        m = mine[0]
        assert m[2] == "Test" and m[3] == "Test Adres"
        assert m[4] == date.today().strftime("%d.%m.%Y")
        assert m[6] in (None, "")  # katalog empty
        assert m[11] == 2
        assert m[12] and m[12] != "Bilinmiyor"
    finally:
        for x in requests.get(f"{BASE_URL}/api/customers/{cid}/contacts", headers=H).json():
            requests.delete(f"{BASE_URL}/api/customers/{cid}/contacts/{x['id']}", headers=H)
        requests.delete(f"{BASE_URL}/api/customers/{cid}", headers=H)
