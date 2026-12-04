"""E&R Internal Training Platform - Backend pytest suite.

Covers: health, auth, customers (CRUD + bulk import), trainings (CRUD with
nested equipment/logistics), ENR catalog, OCR (Claude Sonnet 4.5 Vision),
report generation + download (DOCX/PDF), and dashboard stats.
"""
import io
import os
import base64
import pytest
import requests
from PIL import Image, ImageDraw, ImageFont
from openpyxl import Workbook
from docx import Document

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") if os.environ.get("REACT_APP_BACKEND_URL") else None
if not BASE_URL:
    # Read from frontend env file
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
                break

ADMIN_EMAIL = "admin@enr.com.tr"
ADMIN_PASSWORD = "admin123"

# ---------- Fixtures ----------
@pytest.fixture(scope="session")
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def token(api):
    r = api.post(f"{BASE_URL}/api/auth/login",
                 json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, f"Login failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def auth_headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# ---------- Health ----------
class TestHealth:
    def test_root(self, api):
        r = api.get(f"{BASE_URL}/api/")
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "ok"


# ---------- Auth ----------
class TestAuth:
    def test_login_admin(self, api):
        r = api.post(f"{BASE_URL}/api/auth/login",
                     json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200
        data = r.json()
        assert "access_token" in data and len(data["access_token"]) > 20
        assert data["user"]["email"] == ADMIN_EMAIL

    def test_login_bad_password(self, api):
        r = api.post(f"{BASE_URL}/api/auth/login",
                     json={"email": ADMIN_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_me(self, api, auth_headers):
        r = api.get(f"{BASE_URL}/api/auth/me", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["email"] == ADMIN_EMAIL

    def test_me_unauth(self, api):
        r = requests.get(f"{BASE_URL}/api/auth/me")
        assert r.status_code == 401

    def test_register_new_user(self, api):
        import uuid as _u
        email = f"TEST_{_u.uuid4().hex[:8]}@example.com"
        r = api.post(f"{BASE_URL}/api/auth/register",
                     json={"email": email, "password": "pass1234", "name": "Test User"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["user"]["email"].lower() == email.lower()
        assert "access_token" in data


# ---------- Customers ----------
created_customer_ids = []

class TestCustomers:
    def test_create_customer_1(self, api, auth_headers):
        payload = {"company_name": "TEST_Şirket A", "contact_person": "Ali Yıldız",
                   "email": "ali@a.com", "phone": "5551112233"}
        r = api.post(f"{BASE_URL}/api/customers", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["company_name"] == "TEST_Şirket A"
        assert d["id"]
        created_customer_ids.append(d["id"])

    def test_create_customer_2(self, api, auth_headers):
        r = api.post(f"{BASE_URL}/api/customers",
                     json={"company_name": "TEST_Şirket B"}, headers=auth_headers)
        assert r.status_code == 200
        created_customer_ids.append(r.json()["id"])

    def test_list_customers(self, api, auth_headers):
        r = api.get(f"{BASE_URL}/api/customers", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        ids = {c["id"] for c in data}
        for cid in created_customer_ids:
            assert cid in ids

    def test_get_customer(self, api, auth_headers):
        cid = created_customer_ids[0]
        r = api.get(f"{BASE_URL}/api/customers/{cid}", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["id"] == cid

    def test_update_customer_and_persist(self, api, auth_headers):
        cid = created_customer_ids[0]
        r = api.put(f"{BASE_URL}/api/customers/{cid}",
                    json={"sector": "Eğitim"}, headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["sector"] == "Eğitim"
        r2 = api.get(f"{BASE_URL}/api/customers/{cid}", headers=auth_headers)
        assert r2.json()["sector"] == "Eğitim"

    def test_delete_customer(self, api, auth_headers):
        cid = created_customer_ids.pop()
        r = api.delete(f"{BASE_URL}/api/customers/{cid}", headers=auth_headers)
        assert r.status_code == 200
        r2 = api.get(f"{BASE_URL}/api/customers/{cid}", headers=auth_headers)
        assert r2.status_code == 404


# ---------- Bulk Import ----------
def _make_xlsx_bytes():
    wb = Workbook()
    ws = wb.active
    ws.append(["firma", "yetkili", "email", "telefon"])
    ws.append(["TEST_BulkXLSX_1", "Ahmet", "ahmet@x.com", "0555000001"])
    ws.append(["TEST_BulkXLSX_2", "Mehmet", "mehmet@x.com", "0555000002"])
    bio = io.BytesIO()
    wb.save(bio)
    return bio.getvalue()


def _make_docx_bytes():
    doc = Document()
    table = doc.add_table(rows=1, cols=4)
    hdr = table.rows[0].cells
    hdr[0].text = "firma"
    hdr[1].text = "yetkili"
    hdr[2].text = "email"
    hdr[3].text = "telefon"
    for i, row in enumerate([("TEST_BulkDOCX_1", "Ayşe", "ayse@x.com", "05550010"),
                              ("TEST_BulkDOCX_2", "Fatma", "fatma@x.com", "05550011")], 1):
        cells = table.add_row().cells
        for j, v in enumerate(row):
            cells[j].text = v
    bio = io.BytesIO()
    doc.save(bio)
    return bio.getvalue()


XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


def _xlsx_headerless_single():
    wb = Workbook()
    ws = wb.active
    for name in ["TEST_HLS_Alpha", "TEST_HLS_Beta", "TEST_HLS_Gamma"]:
        ws.append([name])
    bio = io.BytesIO(); wb.save(bio); return bio.getvalue()


def _xlsx_headerless_multi():
    """Multi-column without header row; email + phone interleaved."""
    wb = Workbook()
    ws = wb.active
    ws.append(["TEST_HLM_Co1", "Veli", "veli@hlm.com", "05551112222"])
    ws.append(["TEST_HLM_Co2", "+905330000000", "Ayse", "ayse@hlm.com"])
    bio = io.BytesIO(); wb.save(bio); return bio.getvalue()


def _xlsx_multi_sheet():
    wb = Workbook()
    ws1 = wb.active
    ws1.title = "Sayfa1"
    ws1.append(["firma", "yetkili", "e-posta", "telefon"])
    ws1.append(["TEST_MS_Sheet1A", "Ali", "a@ms.com", "0555000111"])
    ws2 = wb.create_sheet("Sayfa2")
    ws2.append(["şirket", "yetkili", "gsm"])
    ws2.append(["TEST_MS_Sheet2A", "Veli", "0555000222"])
    bio = io.BytesIO(); wb.save(bio); return bio.getvalue()


def _xlsx_expanded_headers():
    wb = Workbook()
    ws = wb.active
    ws.append(["şirket", "yetkili", "gsm", "sektör"])
    ws.append(["TEST_EH_Co1", "Mehmet", "0555111000", "Üretim"])
    ws2 = wb.create_sheet("S2")
    ws2.append(["müşteri", "cep", "alan"])
    ws2.append(["TEST_EH_Co2", "05559990000", "Lojistik"])
    bio = io.BytesIO(); wb.save(bio); return bio.getvalue()


class TestBulkImport:
    """Customer bulk-import: multi-file, headerless, multi-sheet, expanded headers."""

    def _post(self, token, files_payload):
        return requests.post(
            f"{BASE_URL}/api/customers/bulk-import",
            files=files_payload,
            headers={"Authorization": f"Bearer {token}"},
        )

    def test_xlsx_import_with_headers(self, token):
        r = self._post(token, [("files", ("customers.xlsx", _make_xlsx_bytes(), XLSX_MIME))])
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["files_processed"] == 1
        assert "file_results" in data and len(data["file_results"]) == 1
        assert data["file_results"][0]["error"] is None
        rl = requests.get(f"{BASE_URL}/api/customers",
                          headers={"Authorization": f"Bearer {token}"})
        names = {c["company_name"] for c in rl.json()}
        assert "TEST_BulkXLSX_1" in names or "TEST_BulkXLSX_2" in names

    def test_docx_import(self, token):
        r = self._post(token, [("files", ("customers.docx", _make_docx_bytes(), DOCX_MIME))])
        assert r.status_code == 200, r.text
        rl = requests.get(f"{BASE_URL}/api/customers",
                          headers={"Authorization": f"Bearer {token}"})
        names = {c["company_name"] for c in rl.json()}
        assert "TEST_BulkDOCX_1" in names or "TEST_BulkDOCX_2" in names

    def test_headerless_single_column(self, token):
        r = self._post(token, [("files", ("hl_single.xlsx", _xlsx_headerless_single(), XLSX_MIME))])
        assert r.status_code == 200, r.text
        data = r.json()
        rl = requests.get(f"{BASE_URL}/api/customers",
                          headers={"Authorization": f"Bearer {token}"})
        names = {c["company_name"] for c in rl.json()}
        # All 3 headerless-single names should be present after import (or already there)
        for n in ["TEST_HLS_Alpha", "TEST_HLS_Beta", "TEST_HLS_Gamma"]:
            assert n in names, f"Headerless single-col name {n} missing"
        assert data["file_results"][0]["imported"] + data["file_results"][0]["skipped"] == 3

    def test_headerless_multi_auto_detect(self, token):
        r = self._post(token, [("files", ("hl_multi.xlsx", _xlsx_headerless_multi(), XLSX_MIME))])
        assert r.status_code == 200, r.text
        rl = requests.get(f"{BASE_URL}/api/customers",
                          headers={"Authorization": f"Bearer {token}"})
        rows = {c["company_name"]: c for c in rl.json()}
        c1 = rows.get("TEST_HLM_Co1")
        c2 = rows.get("TEST_HLM_Co2")
        assert c1 is not None and c2 is not None
        # email/phone auto-detected regardless of column position
        assert c1.get("email") == "veli@hlm.com"
        assert c1.get("phone") == "05551112222"
        assert c2.get("email") == "ayse@hlm.com"
        assert c2.get("phone") == "+905330000000"

    def test_multi_sheet_xlsx(self, token):
        r = self._post(token, [("files", ("ms.xlsx", _xlsx_multi_sheet(), XLSX_MIME))])
        assert r.status_code == 200, r.text
        rl = requests.get(f"{BASE_URL}/api/customers",
                          headers={"Authorization": f"Bearer {token}"})
        names = {c["company_name"] for c in rl.json()}
        assert "TEST_MS_Sheet1A" in names, "Sheet1 row not imported"
        assert "TEST_MS_Sheet2A" in names, "Sheet2 row not imported — multi-sheet parsing broken"

    def test_expanded_header_synonyms(self, token):
        r = self._post(token, [("files", ("eh.xlsx", _xlsx_expanded_headers(), XLSX_MIME))])
        assert r.status_code == 200, r.text
        rl = requests.get(f"{BASE_URL}/api/customers",
                          headers={"Authorization": f"Bearer {token}"})
        rows = {c["company_name"]: c for c in rl.json()}
        c1 = rows.get("TEST_EH_Co1")
        c2 = rows.get("TEST_EH_Co2")
        assert c1 is not None, "şirket header not recognized"
        assert c2 is not None, "müşteri header not recognized"
        assert c1.get("phone") == "0555111000"  # gsm -> phone
        assert c1.get("sector") == "Üretim"     # sektör -> sector
        assert c2.get("phone") == "05559990000"  # cep -> phone
        assert c2.get("sector") == "Lojistik"   # alan -> sector

    def test_multiple_files_in_one_request(self, token):
        payload = [
            ("files", ("multi_a.xlsx", _make_xlsx_bytes(), XLSX_MIME)),
            ("files", ("multi_b.xlsx", _xlsx_expanded_headers(), XLSX_MIME)),
        ]
        r = self._post(token, payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["files_processed"] == 2
        assert len(data["file_results"]) == 2
        for fr in data["file_results"]:
            assert fr["error"] is None

    def test_mixed_valid_invalid_files(self, token):
        payload = [
            ("files", ("good.xlsx", _make_xlsx_bytes(), XLSX_MIME)),
            ("files", ("bad.txt", b"not an excel file", "text/plain")),
        ]
        r = self._post(token, payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["files_processed"] == 2
        results_by_file = {fr["file"]: fr for fr in data["file_results"]}
        assert results_by_file["bad.txt"]["error"] is not None
        assert results_by_file["bad.txt"]["imported"] == 0
        # Good file should still be processed without error
        assert results_by_file["good.xlsx"]["error"] is None

    def test_empty_file_list_returns_400(self, token):
        r = requests.post(
            f"{BASE_URL}/api/customers/bulk-import",
            headers={"Authorization": f"Bearer {token}"},
        )
        # FastAPI returns 422 when required field missing — accept either
        assert r.status_code in (400, 422), r.text


# ---------- Trainings ----------
training_id_holder = {}

class TestTrainings:
    def test_create_training(self, api, auth_headers):
        payload = {"name": "TEST_Eğitim X", "category": "Liderlik",
                   "description": "Test eğitimi", "participant_count": 10}
        r = api.post(f"{BASE_URL}/api/trainings", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["name"] == "TEST_Eğitim X"
        assert "equipment" in data and isinstance(data["equipment"], list)
        assert "logistics" in data and isinstance(data["logistics"], dict)
        training_id_holder["id"] = data["id"]

    def test_list_trainings(self, api, auth_headers):
        r = api.get(f"{BASE_URL}/api/trainings", headers=auth_headers)
        assert r.status_code == 200
        ids = {t["id"] for t in r.json()}
        assert training_id_holder["id"] in ids

    def test_update_training_equipment_logistics(self, api, auth_headers):
        tid = training_id_holder["id"]
        eq = [{"name": "Projeksiyon", "quantity": 1, "checked": True}]
        logi = {"location": "İstanbul", "venue_name": "Marriott",
                "accommodation": "5 yıldız", "accommodation_checked": True}
        r = api.put(f"{BASE_URL}/api/trainings/{tid}",
                    json={"equipment": eq, "logistics": logi, "status": "devam-ediyor"},
                    headers=auth_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        assert len(d["equipment"]) == 1
        assert d["equipment"][0]["name"] == "Projeksiyon"
        assert d["equipment"][0]["checked"] is True
        assert d["logistics"]["location"] == "İstanbul"
        assert d["logistics"]["venue_name"] == "Marriott"
        assert d["status"] == "devam-ediyor"

        # Persistence check via GET
        r2 = api.get(f"{BASE_URL}/api/trainings/{tid}", headers=auth_headers)
        assert r2.json()["logistics"]["venue_name"] == "Marriott"

    def test_delete_training(self, api, auth_headers):
        # create then delete a temp one
        r = api.post(f"{BASE_URL}/api/trainings",
                     json={"name": "TEST_DeleteMe", "category": "x"},
                     headers=auth_headers)
        tid = r.json()["id"]
        rd = api.delete(f"{BASE_URL}/api/trainings/{tid}", headers=auth_headers)
        assert rd.status_code == 200
        rg = api.get(f"{BASE_URL}/api/trainings/{tid}", headers=auth_headers)
        assert rg.status_code == 404


# ---------- ENR Catalog ----------
class TestENRCatalog:
    def test_catalog(self, api, auth_headers):
        r = api.get(f"{BASE_URL}/api/enr/catalog", headers=auth_headers)
        assert r.status_code == 200, r.text
        items = r.json()
        assert isinstance(items, list)
        assert len(items) >= 5
        first = items[0]
        for k in ("name", "category", "description"):
            assert k in first

    def test_search(self, api, auth_headers):
        r = api.get(f"{BASE_URL}/api/enr/search?q=lider", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        assert "results" in data
        assert isinstance(data["results"], list)


# ---------- OCR ----------
def _make_ocr_image_b64():
    img = Image.new("RGB", (640, 240), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    text_lines = [
        "Engeller:",
        "1. Para",
        "2. Zaman",
        "3. Is stresi",
        "4. Empati",
    ]
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 28)
    except Exception:
        font = ImageFont.load_default()
    y = 10
    for line in text_lines:
        draw.text((20, y), line, fill=(0, 0, 0), font=font)
        y += 40
    # Add some shapes to give visual variance
    draw.rectangle([(500, 20), (620, 220)], outline=(0, 0, 0), width=3)
    bio = io.BytesIO()
    img.save(bio, format="JPEG", quality=85)
    return base64.b64encode(bio.getvalue()).decode("ascii")


report_id_holder = {}

class TestOCR:
    def test_ocr_with_real_image(self, api, auth_headers):
        b64 = _make_ocr_image_b64()
        r = api.post(f"{BASE_URL}/api/notes/ocr",
                     json={"images_base64": [b64], "training_name": "Test"},
                     headers=auth_headers, timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["image_count"] == 1
        assert "extracted_text" in data
        assert len(data["extracted_text"]) > 0


# ---------- Reports ----------
class TestReports:
    def test_generate_report(self, api, auth_headers):
        payload = {
            "notes_text": "Engeller: 1. Para 2. Zaman 3. İş stresi 4. Aile zamanı 5. Güven kavramı 6. Empati 7. Stephen Covey yetileri",
            "training_name": "Olumlu İş İlişkileri Eğitimi",
            "trainer": "M. Rifat BAYRAÇ",
            "training_date": "2024-04-29",
            "customer_name": "Test Şirket A.Ş.",
            "participant_count": 12,
        }
        r = api.post(f"{BASE_URL}/api/reports/generate",
                     json=payload, headers=auth_headers, timeout=120)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["training_name"] == payload["training_name"]
        content = data["content"]
        assert isinstance(content, str) and len(content) > 100
        # Expect at least some of these section headings
        keywords = ["Eğitim", "Amac", "İçeri", "Son Söz"]
        found = sum(1 for k in keywords if k.lower() in content.lower())
        assert found >= 2, f"Expected key sections in report. Content snippet: {content[:300]}"
        report_id_holder["id"] = data["id"]

    def test_download_docx(self, api, auth_headers):
        rid = report_id_holder.get("id")
        if not rid:
            pytest.skip("No report id")
        r = requests.get(f"{BASE_URL}/api/reports/{rid}/download?format=docx",
                         headers={"Authorization": auth_headers["Authorization"]},
                         timeout=60)
        assert r.status_code == 200
        assert r.content[:2] == b"PK"
        assert "wordprocessingml" in r.headers.get("content-type", "")

    def test_download_pdf(self, api, auth_headers):
        rid = report_id_holder.get("id")
        if not rid:
            pytest.skip("No report id")
        r = requests.get(f"{BASE_URL}/api/reports/{rid}/download?format=pdf",
                         headers={"Authorization": auth_headers["Authorization"]},
                         timeout=60)
        assert r.status_code == 200
        assert r.content[:4] == b"%PDF"
        assert "pdf" in r.headers.get("content-type", "")


# ---------- Customer Detail (iter 3) ----------
class TestCustomerDetail:
    """GET /api/customers/{id}/trainings and /reports endpoints."""
    def test_customer_trainings_empty_when_no_link(self, api, auth_headers):
        # Create customer with no trainings linked
        r = api.post(f"{BASE_URL}/api/customers",
                     json={"company_name": "TEST_NoLink_C"}, headers=auth_headers)
        cid = r.json()["id"]
        r2 = api.get(f"{BASE_URL}/api/customers/{cid}/trainings", headers=auth_headers)
        assert r2.status_code == 200
        assert r2.json() == []
        r3 = api.get(f"{BASE_URL}/api/customers/{cid}/reports", headers=auth_headers)
        assert r3.status_code == 200
        assert r3.json() == []

    def test_customer_trainings_nonexistent(self, api, auth_headers):
        # Non-existent customer should return empty list (200), not 404
        r = api.get(f"{BASE_URL}/api/customers/does-not-exist-xyz/trainings",
                    headers=auth_headers)
        assert r.status_code == 200
        assert r.json() == []
        r2 = api.get(f"{BASE_URL}/api/customers/does-not-exist-xyz/reports",
                     headers=auth_headers)
        assert r2.status_code == 200
        assert r2.json() == []

    def test_customer_trainings_linked(self, api, auth_headers):
        # Create customer, create training linked to that customer
        rc = api.post(f"{BASE_URL}/api/customers",
                      json={"company_name": "TEST_Linked_C"}, headers=auth_headers)
        cid = rc.json()["id"]
        rt = api.post(f"{BASE_URL}/api/trainings",
                      json={"name": "TEST_Linked_T",
                            "category": "x",
                            "customer_id": cid,
                            "start_date": "2026-02-15"},
                      headers=auth_headers)
        assert rt.status_code == 200, rt.text
        tid = rt.json()["id"]

        r = api.get(f"{BASE_URL}/api/customers/{cid}/trainings",
                    headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        assert len(items) >= 1
        assert any(t["id"] == tid for t in items)
        for t in items:
            assert t.get("customer_id") == cid

    def test_customer_reports_linked(self, api, auth_headers):
        # Use the already-generated report's training; create a customer for it
        rid = report_id_holder.get("id")
        if not rid:
            pytest.skip("No report from prior test")
        rep = api.get(f"{BASE_URL}/api/reports/{rid}", headers=auth_headers)
        training_id = rep.json().get("training_id", "")
        if not training_id:
            # Link by creating customer + training, then patch report's training_id is not exposed;
            # instead generate a fresh report with training_id we create
            rc = api.post(f"{BASE_URL}/api/customers",
                          json={"company_name": "TEST_ReportLink_C"}, headers=auth_headers)
            cid = rc.json()["id"]
            rt = api.post(f"{BASE_URL}/api/trainings",
                          json={"name": "TEST_ReportLink_T", "category": "x",
                                "customer_id": cid},
                          headers=auth_headers)
            tid = rt.json()["id"]
            gen = api.post(f"{BASE_URL}/api/reports/generate",
                           json={"notes_text": "Kısa not. Test.",
                                 "training_name": "TEST_ReportLink_T",
                                 "training_id": tid,
                                 "customer_name": "TEST_ReportLink_C"},
                           headers=auth_headers, timeout=180)
            assert gen.status_code == 200, gen.text
            r = api.get(f"{BASE_URL}/api/customers/{cid}/reports",
                        headers=auth_headers)
            assert r.status_code == 200
            assert len(r.json()) >= 1


# ---------- Report Letterhead (iter 3) ----------
class TestReportLetterhead:
    """Verify E&R logo image embedded in DOCX letterhead and PDF size."""

    def test_docx_has_embedded_logo_and_tagline(self, api, auth_headers):
        rid = report_id_holder.get("id")
        if not rid:
            pytest.skip("No report id from prior test")
        r = requests.get(f"{BASE_URL}/api/reports/{rid}/download?format=docx",
                         headers={"Authorization": auth_headers["Authorization"]},
                         timeout=60)
        assert r.status_code == 200
        import zipfile
        z = zipfile.ZipFile(io.BytesIO(r.content))
        names = z.namelist()
        # Logo embedded under word/media/image*
        media_files = [n for n in names if n.startswith("word/media/image")]
        assert len(media_files) >= 1, f"No embedded image in DOCX. Files: {names}"
        # document.xml contains tagline and footer text
        doc_xml = z.read("word/document.xml").decode("utf-8", errors="ignore")
        assert "Bilgiyi Davranışa Dönüştürüyoruz" in doc_xml, \
            "Tagline not found in document.xml"
        assert "E&amp;R Eğitim" in doc_xml or "E&R Eğitim" in doc_xml, \
            "Footer 'E&R Eğitim' not found"

    def test_pdf_size_and_signature(self, api, auth_headers):
        rid = report_id_holder.get("id")
        if not rid:
            pytest.skip("No report id from prior test")
        r = requests.get(f"{BASE_URL}/api/reports/{rid}/download?format=pdf",
                         headers={"Authorization": auth_headers["Authorization"]},
                         timeout=60)
        assert r.status_code == 200
        assert r.content[:4] == b"%PDF"
        assert len(r.content) > 40_000, f"PDF too small ({len(r.content)} bytes) — logo may not be embedded"


# ---------- Dashboard ----------
class TestDashboard:
    def test_stats(self, api, auth_headers):
        r = api.get(f"{BASE_URL}/api/dashboard/stats", headers=auth_headers)
        assert r.status_code == 200
        data = r.json()
        for k in ("customers", "trainings", "reports", "notes",
                  "upcoming_trainings", "recent_reports"):
            assert k in data
        assert isinstance(data["upcoming_trainings"], list)
        assert isinstance(data["recent_reports"], list)


# ---------- Calendar Import (iter 4) ----------
def _make_calendar_xlsx_bytes():
    """Build a minimal yearly-overview workbook with the same layout as
    /tmp/overview.xlsx (12 months x 4 cols starting col 1)."""
    wb = Workbook()
    # Sheet 1: events to import (uses default sheet & rename)
    ws = wb.active
    ws.title = "TEST_TRAINER"
    # Row 2: month labels at cols 1,5,9,...
    months = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN",
              "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"]
    for i, m in enumerate(months):
        ws.cell(row=2, column=1 + i * 4, value=m)
    # January: day 15 + day 16 same event (multi-day), day 20 different
    # column block for OCAK starts at col 1: col1=weekday, col2=day, col3=marker, col4=event
    ws.cell(row=3, column=2, value=15)
    ws.cell(row=3, column=4, value="İzmir toplantı")
    ws.cell(row=4, column=2, value=16)
    ws.cell(row=4, column=4, value="İzmir toplantı")
    ws.cell(row=5, column=2, value=17)
    ws.cell(row=5, column=4, value="YENİ YIL BAYRAMI")  # holiday filtered
    ws.cell(row=6, column=2, value=18)
    ws.cell(row=6, column=4, value="xxx")  # placeholder filtered
    ws.cell(row=7, column=2, value=20)
    ws.cell(row=7, column=4, value="Liderlik Eğitimi")
    # April (col 13): 3 consecutive days
    ws.cell(row=3, column=14, value=7)
    ws.cell(row=3, column=16, value="Esbaş/ Vuca Çalıştayı")
    ws.cell(row=4, column=14, value=8)
    ws.cell(row=4, column=16, value="Esbaş/ Vuca Çalıştayı")
    ws.cell(row=5, column=14, value=9)
    ws.cell(row=5, column=16, value="Esbaş/ Vuca Çalıştayı")

    # Sheet 2: empty trainer
    wb.create_sheet("TEST_TRAINER_2")
    bio = io.BytesIO()
    wb.save(bio)
    return bio.getvalue()


class TestCalendarImport:
    """POST /api/trainings/calendar-sheets and /import-calendar."""

    def test_list_sheets(self, token):
        files = {"file": ("overview.xlsx", _make_calendar_xlsx_bytes(),
                          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        r = requests.post(f"{BASE_URL}/api/trainings/calendar-sheets",
                          files=files,
                          headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert "sheets" in data
        assert "TEST_TRAINER" in data["sheets"]
        assert "TEST_TRAINER_2" in data["sheets"]

    def test_list_sheets_rejects_non_xlsx(self, token):
        files = {"file": ("foo.txt", b"not excel", "text/plain")}
        r = requests.post(f"{BASE_URL}/api/trainings/calendar-sheets",
                          files=files,
                          headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 400

    def test_import_basic_with_grouping_and_holiday_filter(self, token):
        files = {"file": ("overview.xlsx", _make_calendar_xlsx_bytes(),
                          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        data = {"sheet_name": "TEST_TRAINER", "trainer": "TEST_Trainer", "year": "2026"}
        r = requests.post(f"{BASE_URL}/api/trainings/import-calendar",
                          files=files, data=data,
                          headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200, r.text
        body = r.json()
        # Total trainings should be 3: İzmir toplantı (15-16), Liderlik (20), Esbaş (Apr 7-8-9)
        total = body["imported"] + body["skipped"]
        assert total == 3, f"Expected 3 grouped trainings, got imported={body['imported']} skipped={body['skipped']}"
        # preview list always present
        assert "preview" in body and isinstance(body["preview"], list)

    def test_import_multi_day_grouping_in_db(self, token):
        # Import again (idempotent — same trainer+name+start_date) then query trainings
        files = {"file": ("overview.xlsx", _make_calendar_xlsx_bytes(),
                          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        data = {"sheet_name": "TEST_TRAINER", "trainer": "TEST_Trainer", "year": "2026"}
        requests.post(f"{BASE_URL}/api/trainings/import-calendar",
                      files=files, data=data,
                      headers={"Authorization": f"Bearer {token}"})

        rl = requests.get(f"{BASE_URL}/api/trainings",
                          headers={"Authorization": f"Bearer {token}"})
        assert rl.status_code == 200
        trainings = rl.json()
        izmir = [t for t in trainings if t.get("trainer") == "TEST_Trainer"
                 and "İzmir toplantı" in t.get("name", "")]
        assert len(izmir) >= 1
        assert izmir[0]["start_date"] == "2026-01-15"
        assert izmir[0]["end_date"] == "2026-01-16"
        assert izmir[0].get("source") == "calendar-import"

        esbas = [t for t in trainings if t.get("trainer") == "TEST_Trainer"
                 and "Esbaş" in t.get("name", "")]
        assert len(esbas) >= 1
        assert esbas[0]["start_date"] == "2026-04-07"
        assert esbas[0]["end_date"] == "2026-04-09"

        # Holiday name should NOT have been imported
        holiday = [t for t in trainings if "YENİ YIL BAYRAMI" in t.get("name", "")]
        assert len(holiday) == 0

    def test_import_invalid_sheet_name(self, token):
        files = {"file": ("overview.xlsx", _make_calendar_xlsx_bytes(),
                          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        data = {"sheet_name": "NON_EXISTING_SHEET", "trainer": "x", "year": "2026"}
        r = requests.post(f"{BASE_URL}/api/trainings/import-calendar",
                          files=files, data=data,
                          headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 400
        assert "detail" in r.json()

    def test_import_assigns_customer(self, token):
        # Create a customer first
        rc = requests.post(f"{BASE_URL}/api/customers",
                           json={"company_name": "TEST_CalendarCustomer"},
                           headers={"Authorization": f"Bearer {token}",
                                    "Content-Type": "application/json"})
        cid = rc.json()["id"]

        # Build a workbook with a unique trainer name so we can find new rows
        wb = Workbook()
        ws = wb.active
        ws.title = "CALCUST_TRAINER"
        months = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN",
                  "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"]
        for i, m in enumerate(months):
            ws.cell(row=2, column=1 + i * 4, value=m)
        import uuid as _u
        unique_event = f"CALCUST_Unique_Event_{_u.uuid4().hex[:8]}"
        ws.cell(row=3, column=2, value=5)
        ws.cell(row=3, column=4, value=unique_event)
        bio = io.BytesIO()
        wb.save(bio)

        files = {"file": ("ov.xlsx", bio.getvalue(),
                          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        data = {"sheet_name": "CALCUST_TRAINER", "trainer": "CALCUST_TRAINER",
                "year": "2026", "customer_id": cid,
                "customer_name": "TEST_CalendarCustomer"}
        r = requests.post(f"{BASE_URL}/api/trainings/import-calendar",
                          files=files, data=data,
                          headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["imported"] >= 1
        assert body["preview"][0]["customer_id"] == cid
        assert body["preview"][0]["customer_name"] == "TEST_CalendarCustomer"

        # Verify via customer's trainings endpoint
        rt = requests.get(f"{BASE_URL}/api/customers/{cid}/trainings",
                          headers={"Authorization": f"Bearer {token}"})
        assert rt.status_code == 200
        names = [t["name"] for t in rt.json()]
        assert any("CALCUST_Unique_Event" in n for n in names)
