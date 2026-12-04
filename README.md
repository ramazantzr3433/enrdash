# E&R Eğitim — İç Yönetim Paneli

FastAPI + React + MongoDB ile geliştirilmiş kurum içi yönetim uygulaması.

## Özellikler
- Müşteri yönetimi (Excel/Word ile toplu içeri aktarma, şablon indirme)
- Müşteri sıcaklığı (Sıcak / Ilık / Soğuk / Pasif) ve sıcaklığa göre filtreleme
- Temas (iletişim) kayıtları, son temaslar sayfası, tarih aralığı filtresi
- Temas hatırlatmaları (Sıcak 2 ay · Ilık 4 ay · Soğuk 6 ay · Pasif 8 ay)
- Paylaşım raporu: teklif / katalog / içerik paylaşımlarının tarih aralıklı Excel çıktısı
- Eğitim yönetimi: takvim ve Gantt görünümü, enr.com.tr katalog senkronizasyonu
- El yazısı eğitim notlarından AI/OCR ile Word & PDF analiz raporu üretimi
- AI destekli "Müşteri Bul" (sektör bazlı aday müşteri listesi + Excel çıktısı)
- Kullanıcı yönetimi ve modül bazlı yetkilendirme

## Gereksinimler
- Python 3.11+
- Node.js 18+ ve Yarn
- MongoDB 6+

## Kurulum

### 1. Backend
```bash
cd backend
cp .env.example .env     # değerleri doldurun
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

### 2. Frontend
```bash
cd frontend
cp .env.example .env     # REACT_APP_BACKEND_URL değerini ayarlayın
yarn install
yarn start
```

Uygulama `http://localhost:3000` adresinde açılır, API `http://localhost:8001/api` altındadır.

## Ortam değişkenleri
`.env` dosyaları güvenlik nedeniyle bu arşive dahil edilmemiştir. `.env.example`
dosyalarını kopyalayıp kendi değerlerinizi girin:

| Anahtar | Açıklama |
|---|---|
| `MONGO_URL` | MongoDB bağlantı adresi |
| `DB_NAME` | Veritabanı adı |
| `JWT_SECRET` | Oturum token'larının imzalanması için uzun rastgele bir metin |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | İlk açılışta oluşturulan yönetici hesabı |
| `EMERGENT_LLM_KEY` | AI özellikleri (OCR, Müşteri Bul) için LLM anahtarı |

## İlk giriş
Backend ilk açıldığında `.env` içindeki `ADMIN_EMAIL` / `ADMIN_PASSWORD` ile
yönetici hesabı otomatik oluşturulur. Giriş yaptıktan sonra **Kullanıcılar**
sayfasından diğer kullanıcıları ekleyip yetkilerini belirleyebilirsiniz.
Güvenlik için ilk girişten sonra yönetici şifresini değiştirin.

## Notlar
- Veritabanı verisi (müşteriler, temaslar, eğitimler) bu arşivde yer almaz.
- `node_modules` ve Python sanal ortamı dahil değildir; yukarıdaki kurulum
  adımlarıyla yeniden oluşturulur.
