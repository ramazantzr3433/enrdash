"""Tests for the training <-> customer linking bug fix.

Covers:
- PUT /api/trainings/{id} assigning customer_id + customer_name
- GET /api/customers/{id}/trainings matching by customer_id
- GET /api/customers/{id}/trainings fallback matching by customer_name (case-insensitive)
- Unassign (empty customer_id) removes training from customer list
"""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
ADMIN_EMAIL = "admin@enr.com.tr"
ADMIN_PASSWORD = "admin123"


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{BASE_URL}/api/auth/login",
                      json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
    if r.status_code != 200:
        # try register
        r = requests.post(f"{BASE_URL}/api/auth/register",
                          json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD, "name": "Admin"}, timeout=15)
    assert r.status_code == 200, f"auth failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def seed(headers):
    """Create test customer + training, cleanup after."""
    stamp = int(time.time())
    cust = requests.post(f"{BASE_URL}/api/customers", headers=headers,
                         json={"company_name": f"TEST_LinkCo_{stamp}",
                               "sector": "Test",
                               "contact_person": "Tester"}).json()
    tr = requests.post(f"{BASE_URL}/api/trainings", headers=headers,
                       json={"name": f"TEST_Training_{stamp}",
                             "trainer": "Tester",
                             "start_date": "2026-03-01",
                             "status": "planlandı"}).json()
    yield {"customer": cust, "training": tr, "stamp": stamp}
    # cleanup
    requests.delete(f"{BASE_URL}/api/trainings/{tr['id']}", headers=headers)
    requests.delete(f"{BASE_URL}/api/customers/{cust['id']}", headers=headers)


def test_assign_customer_via_put(headers, seed):
    tr = seed["training"]
    cust = seed["customer"]
    r = requests.put(f"{BASE_URL}/api/trainings/{tr['id']}", headers=headers,
                     json={"customer_id": cust["id"],
                           "customer_name": cust["company_name"],
                           "status": "tamamlandı"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["customer_id"] == cust["id"]
    assert data["customer_name"] == cust["company_name"]
    assert data["status"] == "tamamlandı"

    # verify persistence
    g = requests.get(f"{BASE_URL}/api/trainings/{tr['id']}", headers=headers).json()
    assert g["customer_id"] == cust["id"]
    assert g["status"] == "tamamlandı"


def test_customer_trainings_shows_assigned_training(headers, seed):
    cust = seed["customer"]
    tr = seed["training"]
    r = requests.get(f"{BASE_URL}/api/customers/{cust['id']}/trainings", headers=headers)
    assert r.status_code == 200
    ids = [t["id"] for t in r.json()]
    assert tr["id"] in ids


def test_customer_trainings_matches_by_name_only(headers, seed):
    """If training has only customer_name (no customer_id), still list it."""
    cust = seed["customer"]
    tr = seed["training"]
    # Remove customer_id but keep name (uppercased to test case-insensitivity)
    r = requests.put(f"{BASE_URL}/api/trainings/{tr['id']}", headers=headers,
                     json={"customer_id": "",
                           "customer_name": cust["company_name"].upper()})
    assert r.status_code == 200
    # GET customer trainings should still return it via name match
    r = requests.get(f"{BASE_URL}/api/customers/{cust['id']}/trainings", headers=headers)
    assert r.status_code == 200
    ids = [t["id"] for t in r.json()]
    assert tr["id"] in ids, f"training should be listed via case-insensitive name match, got: {r.json()}"


def test_unassign_removes_from_list(headers, seed):
    cust = seed["customer"]
    tr = seed["training"]
    # Clear both id and name
    r = requests.put(f"{BASE_URL}/api/trainings/{tr['id']}", headers=headers,
                     json={"customer_id": "", "customer_name": ""})
    assert r.status_code == 200
    r = requests.get(f"{BASE_URL}/api/customers/{cust['id']}/trainings", headers=headers)
    assert r.status_code == 200
    ids = [t["id"] for t in r.json()]
    assert tr["id"] not in ids
