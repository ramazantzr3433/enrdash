# E&R Eğitim İç Yönetim Platformu — PRD

## Original Problem Statement (User Input)
> Bana E&R isimli firmanın iç düzeninde kullanacağı bir uygulama yapar mısın?
>
> Bu uygulamada müşterileri oluşturma varsa excel veya word ile toplu giriş.
> Planlanan eğitimlerin listesi ve bu eğitimlerin araç-gereç ihtiyaçları ve gidilecek konum için tüm rezervasyonlar, ulaşım detaylarının check edildiği ve gerekirse bilgilerinin girildiği bir uygulama.
> Aynı zamanda enr.com.tr adresinden firmanın eğitimlerini direkt olarak alabilir isimlerine göre eğitimleri getirebiliriz. Kullanıcı bu eğitim için ihtiyaç listelerini ayrı bir alandan oluşturabilir.
> Eğitim sonrası alınan notlardan bir analiz raporu çıkıyor. Eğitim notlarını kamerayla fotoğrafını yükleyeceğim ve notları kaydedip analizini çıkaran bir uygulama yaz.

## User Choices (verbatim)
- LLM: **Claude Sonnet 4.5** (Emergent Universal Key)
- Auth: **Simple JWT email/password**
- ENR catalog: **Web scraping enr.com.tr**
- Bulk import: **Excel + Word (.docx) table support**
- OCR: **Vision-based AI** + Word/PDF formatted output (Abdiibrahim-style structure)

## Architecture
- Backend: FastAPI + Motor (MongoDB async), JWT (bcrypt + PyJWT)
- LLM: emergentintegrations `LlmChat` → Anthropic `claude-sonnet-4-5-20250929`
- Frontend: React (CRA + craco), React Router, Tailwind + shadcn/ui, sonner toasts, lucide icons
- Document export: `python-docx` (Word), `reportlab` (PDF)
- Web scraping: `httpx` + `BeautifulSoup` with static fallback catalog

## Personas
1. **Eğitim Koordinatörü** — plans trainings, manages logistics, equipment, customer assignments
2. **Eğitmen / Saha Ekibi** — uploads photo of training notes, generates evaluation reports
3. **Yönetici** — dashboard overview, reports archive, customer database

## Core Requirements (Static)
- Turkish UI everywhere
- All API routes prefixed with `/api`
- Auth required for every business endpoint
- ENR catalog data sourced from enr.com.tr (scraping) with fallback
- Equipment + logistics nested in each Training
- AI generates report in Markdown matching "Abdiibrahim" sample structure
- Word & PDF exports must support Turkish (UTF-8) filenames

## What's Been Implemented
- **v1.0 (2026-02-05):** JWT auth, Customer CRUD + bulk import (xlsx + docx), Training CRUD + equipment/logistics, ENR catalog scraping, AI OCR + report generation, DOCX/PDF export, Dashboard, full Turkish UI
- **v1.1 (2026-02-05):** Customer Detail page, Calendar + Gantt views, E&R logo letterhead in DOCX/PDF + sidebar/login UI
- **v1.2 (2026-02-05):** Yearly Calendar Import (E&R Overview xlsx) with multi-day event grouping + holiday filtering; RIFAT BAYRAÇ tab imported (21 trainings)
- **v1.3 (2026-02-05):**
  - **Multi-file + folder bulk import** for customers (`webkitdirectory` support — drop a whole folder of Excels)
  - **Robust customer parser** — works with headerless files (positional fallback), multi-sheet xlsx, expanded Turkish header synonyms (şirket/müşteri/kurum/unvan/gsm/cep/sektör), auto email/phone column detection
  - **Per-file import report** UI showing +N added / ~N skipped / error per file
  - Resolved user's "0 müşteri eklendi" issue
  - 44/44 backend tests passing
- **v1.4 (2026-07-22):**
  - **Excel şablonu indirme** — `GET /api/customers/template` styled xlsx (Firma İsmi, Yetkili Kişi, Sektör, E-posta, Telefon, Adres, Notlar + örnek satır); "Şablon İndir" button on Customers page; template round-trips through importer (Turkish İ normalization added to `_normalize_header`)
  - **Temas Geçmişi** — customer contact log (date + type [Telefon/E-posta/Toplantı/Ziyaret/Diğer] + description) with add/delete on Customer Detail; "SON TEMAS" stat card; collection `customer_contacts`
  - **Gönderilen Dosyalar** — per-customer file upload (max 10 MB, base64 in Mongo `customer_files`), list/download/delete on Customer Detail
  - Verified via curl (all endpoints 200, download content exact) + UI screenshot flow
- **v1.5 (2026-07-23):**
  - **İkinci e-posta alanı (email2)** — customer add/edit form, list İLETİŞİM column, and Customer Detail header now support a second email; backend `CustomerBase`/`CustomerUpdate` updated; verified via curl (create + update) and form screenshot
- **v1.6 (2026-07-23):**
  - **Son Temaslar sayfası** (`/last-contacts`, sidebar "Son Temaslar") — tüm müşteriler + en son temas (tarih, tür, açıklama, yetkili, temas sayısı); temas edilmeyenler "TEMAS YOK" rozetiyle altta
  - **Tarih aralığı takvimi** — shadcn Calendar (range mode, tr locale) popover; seçilen aralıkta temas edilen/edilmeyen istatistikleri
  - Backend: `GET /api/customers/last-contacts?start=&end=` (per-customer latest contact aggregation); curl + UI screenshot ile doğrulandı
- **v1.7 (2026-07-23):**
  - **Müşteri Bul sayfası** (`/lead-finder`, sidebar "Müşteri Bul") — AI (Claude) tabanlı potansiyel müşteri arama: 15 sektör chip'i + serbest sektör + ek kriter alanı; sonuçlar kart görünümünde (firma, açıklama, şehir, web, e-posta, telefon)
  - **"Müşteri Olarak Ekle"** butonu — lead tek tıkla Customers'a eklenir (sektör/iletişim otomatik dolar, notlara doğrulama uyarısı yazılır); mevcut müşteriler "MÜŞTERİ" rozetiyle işaretlenir ve AI aramasından hariç tutulur
  - Backend: `POST /api/leads/search` + `find_leads()` (llm_service.py, JSON çıktı, uydurma iletişim bilgisi yasağı); curl (8 gerçek otomotiv firması) + tam UI akışı (Lojistik araması → 10 kart → ekleme) ile doğrulandı
- **v1.8 (2026-07-23):**
  - **Müşteri Bul: Excel indirme** — `POST /api/leads/export`: sonuçlar 9 kolonlu xlsx olarak iner (firma, açıklama, şehir, web, e-posta, telefon, LinkedIn şirket sayfası, hedef unvanlar, LinkedIn kişi arama linkleri)
  - **LinkedIn kişi bulma** — AI her firma için hedef unvanlar önerir (İK Direktörü vb.) → tıklanınca LinkedIn kişi araması açılır; firma LinkedIn şirket sayfası linki; kart başına özel unvan girişi ("Bul" → LinkedIn araması)
  - **Bugfix:** AI'ın bozuk JSON döndürmesi durumunda obje-bazlı kurtarma parser'ı eklendi (`find_leads` salvage); prompt'a tırnak yasağı eklendi
  - **Bugfix:** LeadFinder'da eksik `exporting`/`customTitles` state tanımları eklendi (beyaz sayfa hatası)
  - Doğrulama: curl (export xlsx içeriği) + tam UI akışı (arama → LinkedIn chip → özel unvan → Excel indirme)
- **v1.9 (2026-07-23) — BUGFIX:**
  - **Bug:** Takvimde "tamamlandı" işaretlenen eğitimler müşteri sayfasındaki "Tamamlanan" sayacına yansımıyordu. Kök neden: calendar-import eğitimlerinde customer_id boştu ve TrainingDetail'da müşteri atama imkânı yoktu.
  - **Fix 1:** TrainingDetail'a MÜŞTERİ dropdown'ı eklendi (`training-customer-select`) — seçim PUT ile customer_id+customer_name kaydeder; "Müşteri profilini gör →" linki eklendi.
  - **Fix 2:** `GET /customers/{id}/trainings` ve `/reports` artık customer_id VEYA case-insensitive customer_name ile eşleştirir (`_customer_training_query`).
  - Testing agent doğruladı: iteration_6.json — backend 4/4, UI E2E happy-path + regresyon %100. Regresyon test dosyası: `/app/backend/tests/test_training_customer_link.py`
- **v1.9.1 (2026-07-27):**
  - TrainingDetail müşteri dropdown'ı Türkçe alfabetik sıralandı (`localeCompare` tr); ekran görüntüsüyle doğrulandı
  - Önceki test koşularından kalan 16 TEST_/CALCUST_ eğitimi ve 30 test müşterisi veritabanından temizlendi
- **v1.10 (2026-07-27):**
  - **Değerlendirme Raporları bölümüne dosya yükleme** — Müşteri detayındaki rapor arşivine bilgisayardan dosya yüklenebiliyor (maks. 10 MB); "YÜKLENEN RAPOR DOSYALARI" listesi indirme/silme ile
  - Backend: customer_files'a `category` alanı (genel/rapor) eklendi; upload Form param + list endpoint'te category filtresi (eski kayıtlar kategorisiz → "genel" sayılır)
  - Doğrulama: curl (kategori filtreleri) + UI akışı (yükle → listele → sil)

- **v1.11 (2026-06-05):**
  - **Müşteri sıcaklığı (temperature)** — `Sıcak / Ilık / Soğuk / Pasif` (+ Belirtilmedi). Müşteri ekle/düzenle formunda seçim (`customer-temperature-select`), listede renkli rozet + SICAKLIK kolonu, üstte sayaçlı filtre butonları (Tümü/Sıcak/Ilık/Soğuk/Pasif/Belirtilmedi, arama ile birlikte çalışır), müşteri detayında rozet + anında kaydeden hızlı seçim
  - **Kullanıcı Yönetimi sayfası** (`/users`, sidebar "Kullanıcılar") — kullanıcı ekle/düzenle/sil, şifre değiştirme, rol (Yönetici = tüm yetkiler / Kullanıcı = seçmeli yetkiler)
  - **Modül bazlı yetki sistemi** — `customers, last_contacts, lead_finder, trainings, catalog, notes, reports, users` + özel yetkiler `can_delete`, `can_create_users`. Backend: `_effective_permissions` / `require_perm` dependency; `GET /api/permissions`, `GET/POST/PUT/DELETE /api/users`. Frontend: `hasPerm()` (auth.jsx), `RequirePerm` route guard, sidebar'da yetkisiz sekme görünür ama tıklanınca "yetkiniz yok" toast'ı
  - **Güvenlik:** `POST /api/auth/register` artık yalnızca hiç kullanıcı yokken çalışır (bootstrap); login sayfasındaki kayıt linki kaldırıldı; silme endpoint'leri (`customers`, `trainings`, `reports`) `can_delete` ister; `admin@enr.com.tr` startup'ta role=admin + tüm yetkilere onarılır (`ADMIN_EMAIL`/`ADMIN_PASSWORD` .env)
  - Doğrulama: testing agent iteration_7 — backend 16/16 pytest, frontend tüm akışlar %100 (regresyon testi: `/app/backend/tests/test_permissions_and_temperature.py`)

- **v1.12 (2026-06-05) — Temas hatırlatmaları:**
  - Sıcaklığa göre temas aralığı: **Sıcak 2 ay · Ilık 4 ay · Soğuk 6 ay · Pasif 8 ay**. Sayaç son temas tarihinden, hiç temas yoksa müşteri kayıt tarihinden işler (sıcaklığı "Belirtilmedi" olanlar hatırlatmaya girmez)
  - Backend: `GET /api/reminders` (yetki: `customers`) → gecikmiş müşteri listesi + `days_overdue`, `due_date`, `never_contacted`, `intervals`; `POST /api/customers/{id}/reminder-snooze` (7 gün erteleme, `reminder_snoozed_until` alanı); temas eklendiğinde erteleme otomatik temizlenir ve hatırlatma sıfırlanır
  - Frontend: sol menü üstünde **zil ikonu + kırmızı sayaç** (`ReminderBell.jsx`) → açılır panelde gecikmiş müşteriler, "Temas Ekle" (modal: tarih/tür/açıklama) ve "Ertele (7 gün)"; Genel Bakış'ta kırmızı kenarlı **TEMAS HATIRLATMASI** kartı (ilk 5 müşteri); 5 dakikada bir otomatik yenileme
  - Doğrulama: curl (aralık hesabı, snooze, temas sonrası sıfırlama) + UI akışı (zil sayacı 3→2→1, temas modalı, erteleme toast'ı)

- **v1.13 (2026-06-05) — Kaydeden kullanıcı:**
  - `Customer` modeline `created_by` + `created_by_name` eklendi; `POST /api/customers` ve `POST /api/customers/bulk-import` kaydı yapan kullanıcıyı otomatik yazıyor (Müşteri Bul'dan eklenenler dahil)
  - Müşteri listesinde **KAYDEDEN** kolonu (baş harf avatarı + isim) ve sağ üstte **"Kaydeden: ..."** filtre menüsü (kullanıcı başına adet + "Bilinmiyor" seçeneği); sıcaklık filtresi ve arama ile birlikte çalışır
  - Müşteri detayında başlık altında "Kaydeden: X · kayıt tarihi"
  - Not: Bu özellikten önce eklenmiş 173 müşteri "Bilinmiyor" görünür (istenirse toplu atama yapılabilir)
  - Doğrulama: curl (created_by_name=Admin) + UI (Kaydeden filtresi Admin→1 kayıt, Bilinmiyor→173 kayıt)

- **v1.14 (2026-10-28) — Paylaşım raporu (Teklif / Katalog / İçerik):**
  - `GET /api/contacts/share-report` ve `GET /api/contacts/share-report/export` (Excel). Eşleşme hem temas türünden hem açıklama metnindeki anahtar kelimelerden yapılır (`_tr_norm` ile Türkçe harf normalizasyonu) — böylece "TEKLİF VERİLDİ." gibi eski 352 kayıt da rapora girer
  - Kategoriler: **Teklif** (teklif, proposal) · **Katalog** (katalog, catalog, broşür) · **İçerik** (içerik, sunum, doküman, makale, eğitim notu)
  - Excel: **her müşteri tek satır** — ŞİRKET, YETKİLİ, SEKTÖR, ADRES, (seçilen kategoriler için) TARİH + AÇIKLAMA kolonları, PAYLAŞIM TÜRLERİ, TOPLAM PAYLAŞIM, KAYDEDEN. Seçilmeyen kategorinin kolonları hiç yazılmaz
  - Temas ekleme formlarına yeni türler: **Teklif Gönderildi, Katalog Paylaşıldı, İçerik Paylaşıldı** (renkli rozetlerle)
  - Ortak bileşen `ShareReportExport.jsx` → hem **Son Temaslar** hem **Raporlar** sayfasında; tarih aralığı seçici (shadcn range calendar), kategori butonları ve canlı özet (`X müşteri · Y paylaşım kaydı`)
  - Temas kayıtlarına `created_by`/`created_by_name` eklendi (KAYDEDEN kolonu önce paylaşımı giren kişiyi, yoksa müşteriyi kaydedeni gösterir)
  - Düzeltmeler (testing agent iteration_8): müşteri silinince temas ve dosyalar da siliniyor (orphan kayıtlar temizlendi), `share_count` yalnızca mevcut müşterilerden hesaplanıyor, "fiyat" anahtar kelimesi yanlış eşleşme yaptığı için kaldırıldı, rozet satır kaymaları ve blob 400 mesajı düzeltildi
  - Doğrulama: testing agent iteration_8 (backend 24/24, frontend %100) + düzeltme sonrası curl/UI kontrolü

## Prioritized Backlog
- **P1** (next):
  - Email notifications when training status changes (Resend or SendGrid)
  - Multi-photo OCR with auto-rotate / crop suggestions
  - Search/filter on Reports list (by customer, date range)
  - Edit form on Customer Detail page (inline edit instead of going to list)
- **P2**:
  - Trainer profile management (separate collection)
  - Comments/discussion thread per training
  - Export customer list to Excel
  - Multi-user roles (admin vs trainer vs viewer)
  - NPS QR code on generated PDF reports
- **P3**:
  - Mobile-first PWA install prompt
  - Offline note draft with sync
  - Translations to English

## Next Tasks
1. Detaylı lojistik/kaynak takibi (TrainingDetail — araç-gereç, konum rezervasyonu, ulaşım/konaklama check listesi tam kapsama)
2. Müşteri sıcaklığının Excel şablonuna + toplu içeri aktarıma eklenmesi
3. `server.py` modülerleştirme (routers/users.py, customers.py, trainings.py)
4. Email notification integration (sağlayıcı tercihi alınacak)
5. Reports list search/filter
