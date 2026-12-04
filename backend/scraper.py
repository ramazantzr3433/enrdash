"""ENR.com.tr training catalog scraper."""
import re
from typing import List, Dict
import httpx
from bs4 import BeautifulSoup


ENR_URL = "https://www.enr.com.tr"


# Fallback static catalog based on the public site structure (used if site changes)
STATIC_CATALOG = [
    {"category": "Liderlik ve Yönetim Akademileri", "name": "Yeni Nesil Yönetici: İş, İnsan ve Performans Yönetimi", "description": "Yönetsel becerileri yüksek, güven veren liderler yetiştiriyoruz."},
    {"category": "Liderlik ve Yönetim Akademileri", "name": "Mavi Yakada Liderlik ve Saha Yönetimi", "description": "Saha düzeyinde mavi yakalı çalışan yönetimi."},
    {"category": "Liderlik ve Yönetim Akademileri", "name": "Anlam Mimarı — Yapay Zekâ Çağında İnsan Odaklı Liderlik", "description": "Yapay zeka çağında insan merkezli liderlik."},
    {"category": "Liderlik ve Yönetim Akademileri", "name": "Yeni Nesil Yöneticilik: Ekip, Karar ve Sorumluluk", "description": "Ekip yönetimi ve karar verme süreçleri."},
    {"category": "Satış ve Müşteri Deneyimi", "name": "Satışta Güven Kurma ve Karar Sürecini Yönetme", "description": "Satış kararları ve güven yönetimi."},
    {"category": "Satış ve Müşteri Deneyimi", "name": "İkna Temelli Profesyonel Satış Teknikleri", "description": "İkna teknikleri ve profesyonel satış."},
    {"category": "Satış ve Müşteri Deneyimi", "name": "AI Destekli Yeni Nesil Müşteri Kazanımı", "description": "Yapay zeka ile müşteri kazanımı."},
    {"category": "Satış ve Müşteri Deneyimi", "name": "Değer Merkezli Satış Dönüşümü", "description": "Değer odaklı satış dönüşümü."},
    {"category": "Deneyim Atölyeleri", "name": "Yüksek Performanslı Takım Deneyimi — Acil Serviste Bir Cuma Gecesi", "description": "Simülasyon tabanlı takım deneyimi."},
    {"category": "Deneyim Atölyeleri", "name": "Fikirden Sonuca İnovasyon — Hayalden Gerçeğe", "description": "İnovasyon atölyesi."},
    {"category": "Deneyim Atölyeleri", "name": "Çevik Süreç ve Operasyon — Etkin Süreç", "description": "Çevik süreç yönetimi."},
    {"category": "Deneyim Atölyeleri", "name": "Stratejik Kaynak Yönetimi — Kısıtlı Kaynaklar", "description": "Kısıtlı kaynaklarla stratejik yönetim."},
    {"category": "Organizasyonel Dönüşüm", "name": "Sonuç Odaklı Toplantı Yönetimi", "description": "Etkili toplantı yönetimi."},
    {"category": "Organizasyonel Dönüşüm", "name": "AI Destekli Yetkinlik Bazlı Etkin Mülakat Akademisi", "description": "Yapay zeka destekli mülakat süreci."},
    {"category": "Organizasyonel Dönüşüm", "name": "Müşteri Deneyiminde Mükemmellik", "description": "Müşteri deneyimi yönetimi."},
    {"category": "Organizasyonel Dönüşüm", "name": "Kuşaklararası Etkin Müzakere ve İkna Becerileri", "description": "Kuşaklararası iletişim ve müzakere."},
    {"category": "Çalıştaylar", "name": "Hakuna Matata Çalıştayı", "description": "Stres yönetimi çalıştayı."},
    {"category": "Çalıştaylar", "name": "İş Hayatında Algı ve Karar Oyunları", "description": "Algı ve karar verme oyunları."},
    {"category": "Çalıştaylar", "name": "İyiden Mükemmele", "description": "Sürekli iyileştirme çalıştayı."},
    {"category": "Çalıştaylar", "name": "Propus Yıldızı", "description": "Liderlik gelişim çalıştayı."},
    {"category": "Online Eğitimler", "name": "Yeni Nesil Yönetici: İş, İnsan ve Performans Yönetimi Online", "description": "Online yönetici programı."},
    {"category": "Online Eğitimler", "name": "Uçtan Uca Satış Performans Yönetimi Online", "description": "Online satış performansı."},
    {"category": "Online Eğitimler", "name": "Değişim Sürecinde Liderlik Online", "description": "Online değişim liderliği."},
    {"category": "Online Eğitimler", "name": "Etki Yaratan İletişim Becerileri Online", "description": "Online iletişim becerileri."},
    {"category": "Olumlu İş İlişkileri", "name": "Olumlu İş İlişkileri Eğitimi", "description": "Empatik iletişim, kararlı iletişim teknikleri ve zor insanlarla başa çıkma."},
]


async def fetch_enr_catalog() -> List[Dict]:
    """Scrape enr.com.tr for training catalog. Falls back to static catalog on error."""
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            resp = await client.get(ENR_URL, headers={"User-Agent": "Mozilla/5.0 ER-Internal-App"})
            if resp.status_code != 200:
                return STATIC_CATALOG
            soup = BeautifulSoup(resp.text, "lxml")
            results: List[Dict] = []

            # Try to find training sections - look for headings followed by lists
            for heading in soup.find_all(["h2", "h3"]):
                title = heading.get_text(strip=True)
                if not title:
                    continue
                # Look for an unordered list following the heading
                ul = heading.find_next("ul")
                if not ul:
                    continue
                items = [li.get_text(strip=True) for li in ul.find_all("li")]
                if not items:
                    continue
                for it in items:
                    clean = re.sub(r"^\+\d+\s*daha fazla.*$", "", it).strip()
                    if clean and len(clean) < 200 and "daha fazla" not in clean.lower():
                        results.append({
                            "category": title,
                            "name": clean,
                            "description": "",
                        })

            # Filter to actually look like trainings (must contain Turkish corp-training keywords or be in known categories)
            known_categories = {
                "Liderlik ve Yönetim Akademileri",
                "Satış ve Müşteri Deneyimi",
                "Deneyim Atölyeleri",
                "Organizasyonel Dönüşüm",
                "Çalıştaylar",
                "Online Eğitimler",
            }
            results = [r for r in results if r["category"] in known_categories or "Eğitim" in r["category"] or "Atölye" in r["category"]]

            if len(results) >= 5:
                return results
            return STATIC_CATALOG
    except Exception:
        return STATIC_CATALOG
