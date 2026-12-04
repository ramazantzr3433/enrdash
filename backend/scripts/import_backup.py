"""veri_yedegi/json + dosyalar/ klasörünü MongoDB'ye aktarır.

Bağlantı ve koleksiyon öneki backend/.env içinden okunur
(MONGO_URL, DB_NAME, COLLECTION_PREFIX). Kayıtlar `id` alanına göre upsert
edilir, bu yüzden betik tekrar tekrar güvenle çalıştırılabilir.

Kullanım (proje kökünden):
    .venv\\Scripts\\python.exe backend\\scripts\\import_backup.py --dry-run
    .venv\\Scripts\\python.exe backend\\scripts\\import_backup.py
"""
import argparse
import base64
import json
import os
import sys
import unicodedata
from pathlib import Path

import bcrypt
from dotenv import load_dotenv
from pymongo import MongoClient, ReplaceOne

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent
JSON_DIR = ROOT_DIR / "veri_yedegi" / "json"
FILES_DIR = ROOT_DIR / "dosyalar"

COLLECTIONS = [
    "users",
    "customers",
    "customer_contacts",
    "trainings",
    "reports",
    "notes",
    "customer_files",
]


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text or "")


def build_file_index() -> dict:
    """(firma klasörü, dosya adı) -> Path; ayrıca yalnız dosya adı -> [Path]."""
    by_pair, by_name = {}, {}
    for path in FILES_DIR.rglob("*"):
        if path.is_file():
            company = nfc(path.parent.name)
            name = nfc(path.name)
            by_pair[(company, name)] = path
            by_name.setdefault(name, []).append(path)
    return {"pair": by_pair, "name": by_name}


def attach_file_contents(docs: list, index: dict) -> list:
    missing = []
    for doc in docs:
        name = nfc(doc.get("filename"))
        path = index["pair"].get((nfc(doc.get("company_name")), name))
        if path is None and len(index["name"].get(name, [])) == 1:
            path = index["name"][name][0]
        if path is None:
            missing.append(f"{doc.get('company_name')} / {doc.get('filename')}")
            continue
        content = path.read_bytes()
        doc["content_b64"] = base64.b64encode(content).decode()
        doc["size"] = len(content)
    return missing


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="Yazmadan sadece kontrol et")
    args = parser.parse_args()

    load_dotenv(BACKEND_DIR / ".env")
    prefix = os.environ.get("COLLECTION_PREFIX", "")
    admin_email = os.environ.get("ADMIN_EMAIL", "").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "")

    client = MongoClient(os.environ["MONGO_URL"], serverSelectionTimeoutMS=10000)
    db = client[os.environ["DB_NAME"]]
    print(f"Hedef: {db.name} (önek: '{prefix}')")

    file_index = build_file_index()

    for name in COLLECTIONS:
        docs = json.loads((JSON_DIR / f"{name}.json").read_text(encoding="utf-8"))
        for doc in docs:
            doc.pop("_id", None)
        coll = db[f"{prefix}{name}"]

        if name == "customer_files":
            missing = attach_file_contents(docs, file_index)
            if missing:
                print(f"  ! {len(missing)} dosya bulunamadı (içeriksiz aktarılmayacak):")
                for m in missing:
                    print(f"      - {m}")
                docs = [d for d in docs if "content_b64" in d]

        if name == "users":
            # Yedekte şifre yok: mevcut hash korunur, admin için .env şifresi atanır.
            existing = {
                u["id"]: u.get("password_hash")
                for u in coll.find({}, {"id": 1, "password_hash": 1})
            }
            for doc in docs:
                if existing.get(doc["id"]):
                    doc["password_hash"] = existing[doc["id"]]
                elif doc.get("email", "").lower() == admin_email and admin_password:
                    doc["password_hash"] = bcrypt.hashpw(
                        admin_password.encode(), bcrypt.gensalt()
                    ).decode()

        ops = [ReplaceOne({"id": d["id"]}, d, upsert=True) for d in docs]
        if args.dry_run:
            print(f"  {coll.name}: {len(ops)} kayıt aktarılacak (mevcut: {coll.count_documents({})})")
            continue
        if ops:
            res = coll.bulk_write(ops, ordered=False)
            print(
                f"  {coll.name}: {len(ops)} kayıt "
                f"(yeni {res.upserted_count}, güncellenen {res.modified_count})"
            )

    if not args.dry_run:
        db[f"{prefix}users"].create_index("email", unique=True)
        for name in COLLECTIONS:
            db[f"{prefix}{name}"].create_index("id")
    print("Tamam.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
