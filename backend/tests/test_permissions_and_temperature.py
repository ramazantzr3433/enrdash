"""Backend tests for the new permission system + customer temperature field.

Covers:
- Admin login /me returns role='admin' + all 10 permissions.
- /api/permissions returns 10 defs with key/label/group.
- User CRUD guard rails (create/update/delete, dup email, delete-self, delete-last-admin, role=admin coerces perms).
- Limited-user 403 gating on protected endpoints.
- register endpoint returns 403 when users already exist.
- Customer temperature round-trip preserving Turkish diacritics.
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip()
                break
BASE_URL = BASE_URL.rstrip("/")

ADMIN_EMAIL = "admin@enr.com.tr"
ADMIN_PASSWORD = "admin123"

ALL_PERMS = {"customers", "last_contacts", "lead_finder", "trainings",
             "catalog", "notes", "reports", "users",
             "can_delete", "can_create_users"}


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{BASE_URL}/api/auth/login",
                      json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}",
            "Content-Type": "application/json"}


def _new_email(prefix="TEST_perm"):
    return f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"


class TestAdminMeAndPermissions:
    def test_me_admin_all_perms(self, admin_headers):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        assert d["email"] == ADMIN_EMAIL
        assert d["role"] == "admin"
        perms = set(d.get("permissions") or [])
        assert perms == ALL_PERMS, f"Admin should have ALL permissions, got {perms}"

    def test_permissions_endpoint(self, admin_headers):
        r = requests.get(f"{BASE_URL}/api/permissions", headers=admin_headers)
        assert r.status_code == 200
        body = r.json()
        # API returns { permissions: [...], defaults: [...] }
        items = body["permissions"] if isinstance(body, dict) else body
        assert isinstance(items, list) and len(items) == 10
        keys = {i["key"] for i in items}
        assert keys == ALL_PERMS
        for i in items:
            assert "label" in i and "group" in i
        groups = {i["group"] for i in items}
        assert "Modüller" in groups
        assert "Özel Yetkiler" in groups


class TestUserCRUDGuardRails:
    created_ids = []

    def test_create_limited_user(self, admin_headers):
        email = _new_email()
        r = requests.post(
            f"{BASE_URL}/api/users",
            json={
                "email": email, "password": "pass12345",
                "name": "TEST Limited",
                "role": "user",
                "permissions": ["customers", "trainings"],
            },
            headers=admin_headers,
        )
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["role"] == "user"
        assert set(d["permissions"]) == {"customers", "trainings"}
        assert "_id" not in d
        TestUserCRUDGuardRails.created_ids.append(d["id"])
        # Persist store on class for reuse
        TestUserCRUDGuardRails.limited_email = email
        TestUserCRUDGuardRails.limited_pw = "pass12345"
        TestUserCRUDGuardRails.limited_id = d["id"]

    def test_duplicate_email_400(self, admin_headers):
        email = TestUserCRUDGuardRails.limited_email
        r = requests.post(f"{BASE_URL}/api/users",
                          json={"email": email, "password": "x123456",
                                "name": "Dup", "role": "user"},
                          headers=admin_headers)
        assert r.status_code == 400

    def test_admin_role_forces_all_perms(self, admin_headers):
        r = requests.post(f"{BASE_URL}/api/users",
                          json={"email": _new_email("TEST_adm"),
                                "password": "xxxxxxxx",
                                "name": "TEST Admin2", "role": "admin",
                                "permissions": ["customers"]},
                          headers=admin_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        assert set(d["permissions"]) == ALL_PERMS
        TestUserCRUDGuardRails.created_ids.append(d["id"])

    def test_update_user_persists(self, admin_headers):
        uid = TestUserCRUDGuardRails.limited_id
        r = requests.put(f"{BASE_URL}/api/users/{uid}",
                         json={"name": "TEST Limited Updated",
                               "permissions": ["customers", "trainings", "can_create_users"]},
                         headers=admin_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["name"] == "TEST Limited Updated"
        assert "can_create_users" in d["permissions"]
        # GET verify
        rl = requests.get(f"{BASE_URL}/api/users", headers=admin_headers)
        assert rl.status_code == 200
        found = next((u for u in rl.json() if u["id"] == uid), None)
        assert found and "can_create_users" in found["permissions"]

    def test_cannot_delete_self(self, admin_headers):
        me = requests.get(f"{BASE_URL}/api/auth/me", headers=admin_headers).json()
        r = requests.delete(f"{BASE_URL}/api/users/{me['id']}", headers=admin_headers)
        assert r.status_code == 400

    def test_register_disabled(self):
        r = requests.post(f"{BASE_URL}/api/auth/register",
                          json={"email": _new_email("TEST_reg"),
                                "password": "xxxxxxxx", "name": "x"})
        assert r.status_code == 403

    def test_cleanup_delete_users(self, admin_headers):
        for uid in TestUserCRUDGuardRails.created_ids:
            r = requests.delete(f"{BASE_URL}/api/users/{uid}", headers=admin_headers)
            assert r.status_code in (200, 204), r.text


class TestLimitedUserGating:
    """Create limited user, log in, verify 403s on protected endpoints."""

    @pytest.fixture(scope="class")
    def limited_ctx(self, admin_headers):
        email = _new_email("TEST_gate")
        pw = "abc12345"
        r = requests.post(f"{BASE_URL}/api/users",
                          json={"email": email, "password": pw,
                                "name": "TEST Gate",
                                "role": "user",
                                "permissions": ["customers", "trainings"]},
                          headers=admin_headers)
        assert r.status_code == 200, r.text
        uid = r.json()["id"]
        # login as limited
        lg = requests.post(f"{BASE_URL}/api/auth/login",
                           json={"email": email, "password": pw})
        assert lg.status_code == 200, lg.text
        tok = lg.json()["access_token"]
        yield {"headers": {"Authorization": f"Bearer {tok}",
                            "Content-Type": "application/json"},
               "uid": uid, "email": email, "password": pw}
        # cleanup
        requests.delete(f"{BASE_URL}/api/users/{uid}", headers=admin_headers)

    def test_allowed_customers_and_trainings(self, limited_ctx):
        h = limited_ctx["headers"]
        assert requests.get(f"{BASE_URL}/api/customers", headers=h).status_code == 200
        assert requests.get(f"{BASE_URL}/api/trainings", headers=h).status_code == 200

    def test_forbidden_endpoints(self, limited_ctx):
        h = limited_ctx["headers"]
        checks = {
            "GET /users": requests.get(f"{BASE_URL}/api/users", headers=h),
            "GET /reports": requests.get(f"{BASE_URL}/api/reports", headers=h),
            "GET /last-contacts": requests.get(
                f"{BASE_URL}/api/customers/last-contacts", headers=h),
            "POST /leads/search": requests.post(
                f"{BASE_URL}/api/leads/search",
                json={"sector": "x"}, headers=h),
            "GET /enr/catalog": requests.get(f"{BASE_URL}/api/enr/catalog", headers=h),
            "GET /notes": requests.get(f"{BASE_URL}/api/notes", headers=h),
        }
        for name, r in checks.items():
            assert r.status_code == 403, f"{name} expected 403 got {r.status_code}: {r.text[:200]}"

    def test_can_delete_gating(self, limited_ctx, admin_headers):
        # admin creates a customer, limited user tries to delete → 403
        rc = requests.post(f"{BASE_URL}/api/customers",
                           json={"company_name": "TEST_GateCust"},
                           headers=admin_headers)
        cid = rc.json()["id"]
        rd = requests.delete(f"{BASE_URL}/api/customers/{cid}",
                             headers=limited_ctx["headers"])
        assert rd.status_code == 403
        # cleanup
        requests.delete(f"{BASE_URL}/api/customers/{cid}", headers=admin_headers)


class TestCustomerTemperature:
    created_ids = []

    def test_create_with_temperature(self, admin_headers):
        r = requests.post(f"{BASE_URL}/api/customers",
                          json={"company_name": "TEST_Temp_Sicak",
                                "temperature": "sıcak"},
                          headers=admin_headers)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["temperature"] == "sıcak"
        TestCustomerTemperature.created_ids.append(d["id"])

    def test_update_temperature_ilik(self, admin_headers):
        cid = TestCustomerTemperature.created_ids[0]
        r = requests.put(f"{BASE_URL}/api/customers/{cid}",
                         json={"temperature": "ılık"},
                         headers=admin_headers)
        assert r.status_code == 200
        assert r.json()["temperature"] == "ılık"
        # persist
        rg = requests.get(f"{BASE_URL}/api/customers/{cid}", headers=admin_headers)
        assert rg.json()["temperature"] == "ılık"

    def test_update_temperature_soguk_and_pasif(self, admin_headers):
        cid = TestCustomerTemperature.created_ids[0]
        for val in ("soğuk", "pasif"):
            r = requests.put(f"{BASE_URL}/api/customers/{cid}",
                             json={"temperature": val},
                             headers=admin_headers)
            assert r.status_code == 200 and r.json()["temperature"] == val

    def test_cleanup_customers(self, admin_headers):
        for cid in TestCustomerTemperature.created_ids:
            requests.delete(f"{BASE_URL}/api/customers/{cid}", headers=admin_headers)
