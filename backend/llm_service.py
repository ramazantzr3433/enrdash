"""Claude Sonnet 4.5 integration via Emergent Universal Key."""
import os
import re
import json
import uuid
from typing import List
try:
    from emergentintegrations.llm.chat import (
        LlmChat,
        UserMessage,
        ImageContent,
        TextDelta,
        StreamDone,
    )
except ImportError:
    LlmChat = None
    UserMessage = None
    ImageContent = None
    TextDelta = None
    StreamDone = None


MODEL_NAME = "claude-sonnet-4-5-20250929"
PROVIDER = "anthropic"


def _emergent_key() -> str:
    """Read at call-time so .env loading order in server.py doesn't matter."""
    key = os.environ.get("EMERGENT_LLM_KEY", "")
    if not key:
        raise RuntimeError("EMERGENT_LLM_KEY ortam değişkeni tanımlı değil")
    return key


OCR_SYSTEM_PROMPT = """Sen profesyonel bir Türkçe OCR (Optik Karakter Tanıma) uzmanısın.

Sana bir veya birden fazla eğitim notu fotoğrafı verilecek. Bu fotoğraflarda:
- El yazısı notlar
- Tahtaya/flipchart'a yazılmış maddeler
- Yazıcı çıktısı notlar olabilir

GÖREVİN:
1. Görseldeki TÜM Türkçe metni eksiksiz oku
2. Yazıyı OLDUĞU GİBİ koru - yorum yapma, özet çıkarma
3. Madde işaretlerini, alt başlıkları ve listelerin yapısını koru
4. Birden fazla görsel varsa, her birini "--- GÖRSEL N ---" başlığı altında ayır
5. Okunamayan kısımları [okunamadı] olarak işaretle
6. Açıklama yapma, sadece çıkarılan metni döndür

YANITINI SADECE METİN OLARAK VER, EKSTRA AÇIKLAMA EKLEME."""


REPORT_SYSTEM_PROMPT = """Sen E&R Eğitim ve Yönetim Danışmanlığı firmasının profesyonel eğitim değerlendirme raporları üreten kıdemli bir analistsin.

Sana eğitim sonrası alınan ham notlar verilecek (örneğin engeller, başlıklar, kavramlar, maddeler listesi). Bu notları analiz ederek YAPILANDIRILMIŞ bir eğitim değerlendirme raporu üreteceksin.

RAPOR FORMATI (Markdown başlıklarıyla):

# [EĞİTİM ADI] DEĞERLENDİRME RAPORU

## Eğitim Bilgileri
- **Eğitim Adı:** ...
- **Eğitmen:** ...
- **Tarih:** ...
- **Katılımcı Şirket:** ...
- **Katılımcı Sayısı:** ...

## Seminerin Amacı
[Notlardan çıkarılan ana hedefler, beklenen kazanımlar - 1-2 paragraf]

## Eğitim İçeriği ve Çıktılar

### Nasıl Yapıldı
[Eğitimin metodolojisi, kullanılan teknikler - kısa paragraf]

### Temel Amaçlar
[Madde madde listele, notlardaki anahtar kavramları kullan]

### Konu Başlıkları
[Notlardaki her başlık/madde için bir alt başlık aç ve 1-2 cümle açıklama ekle. Aşağıdaki tematik kategorilerden uygun olanları kullan:
- Performans ve Zorluklar
- İstediğimiz Yaşama Ulaşmanın Önündeki Zorluklar
- Yaşamın Evrimi ve Mutluluk
- Güven Kavramı
- Etkiye Verilen Tepki
- Paradigmalar
- Yaşamın Kuralları
- Öz-Algı
- Hedef Belirleme
- Kararlı İletişim Yöntemi
- Empatik İletişim
- Zor İnsanlarla Başa Çıkma]

## Genel Değerlendirme
[Notlardan çıkarılabilecek genel başarı analizi - 1-2 paragraf]

## Son Söz
[Eğitmen perspektifinden kapanış değerlendirmesi, eğitimin verimli geçtiğine dair samimi bir paragraf]

ÖNEMLİ KURALLAR:
- Notlardaki TÜM maddeleri rapora dahil et, hiçbirini atlamayın
- Türkçe ve profesyonel bir dil kullan
- Stephen Covey, kazan-kazan modeli, öz-bilinç gibi kavramlardan notlarda geçenleri vurgula
- "Performans = Potansiyel - Zorluklar" formülünden uygun bağlamlarda yararlan
- Notlardaki ham maddeleri analitik bir çerçeveye oturt
- Markdown formatında çıktı ver, başlıkları net şekilde işaretle
- Sadece raporu üret, başına/sonuna açıklama EKLEME"""


def _get_chat(session_id: str, system_prompt: str) -> LlmChat:
    if LlmChat is None:
        raise RuntimeError("AI entegrasyonu bu ortamda kurulmamış")
    return LlmChat(
        api_key=_emergent_key(),
        session_id=session_id,
        system_message=system_prompt,
    ).with_model(PROVIDER, MODEL_NAME)


async def extract_text_from_images(images_base64: List[str]) -> str:
    """Use Claude Sonnet 4.5 vision to OCR Turkish text from images."""
    if not images_base64:
        return ""

    session_id = f"ocr-{uuid.uuid4()}"
    chat = _get_chat(session_id, OCR_SYSTEM_PROMPT)

    file_contents = [ImageContent(image_base64=b64) for b64 in images_base64]

    msg = UserMessage(
        text="Lütfen bu eğitim notu görsellerindeki tüm Türkçe metni eksiksiz çıkar.",
        file_contents=file_contents,
    )

    parts: List[str] = []
    async for event in chat.stream_message(msg):
        if isinstance(event, TextDelta):
            parts.append(event.content)
        elif isinstance(event, StreamDone):
            break

    return "".join(parts).strip()


async def generate_report(
    notes_text: str,
    training_name: str,
    trainer: str = "",
    training_date: str = "",
    customer_name: str = "",
    participant_count: int = 0,
) -> str:
    """Generate a structured training evaluation report from notes."""
    session_id = f"report-{uuid.uuid4()}"
    chat = _get_chat(session_id, REPORT_SYSTEM_PROMPT)

    user_text = f"""Aşağıdaki eğitim için yapılandırılmış değerlendirme raporu üret:

**Eğitim Adı:** {training_name}
**Eğitmen:** {trainer or "Belirtilmedi"}
**Tarih:** {training_date or "Belirtilmedi"}
**Katılımcı Şirket:** {customer_name or "Belirtilmedi"}
**Katılımcı Sayısı:** {participant_count if participant_count else "Belirtilmedi"}

**EĞİTİM SIRASINDA ALINAN NOTLAR:**
---
{notes_text}
---

Lütfen yukarıdaki notları analiz ederek belirtilen yapıda profesyonel bir eğitim değerlendirme raporu üret."""

    msg = UserMessage(text=user_text)

    parts: List[str] = []
    async for event in chat.stream_message(msg):
        if isinstance(event, TextDelta):
            parts.append(event.content)
        elif isinstance(event, StreamDone):
            break

    return "".join(parts).strip()


LEAD_FINDER_SYSTEM_PROMPT = """Sen Türkiye'deki kurumsal firmaları çok iyi tanıyan bir B2B satış araştırma uzmanısın.

E&R Eğitim ve Yönetim Danışmanlığı, şirketlere kurumsal eğitimler (liderlik, iletişim, satış, kişisel gelişim vb.) veren bir firmadır. GÖREVİN: verilen sektörde kurumsal eğitim alabilecek şirketleri, holdingleri, firmaları ve fabrikaları listelemek.

KURALLAR:
1. YANITIN SADECE geçerli bir JSON dizisi olsun. Markdown kod bloğu, açıklama, ekstra metin KULLANMA. Metin alanlarının içinde çift tırnak (") karakteri KULLANMA.
2. Her öğe şu alanları içersin:
   {"company_name": "...", "description": "ne yaptığı/ürettiği ve ölçeği hakkında 1 cümle", "city": "merkez şehir", "website": "https://...", "email": "kurumsal e-posta", "phone": "santral telefonu", "linkedin_company": "firmanın LinkedIn şirket sayfası URL'i (örn. https://www.linkedin.com/company/ford-otosan)", "target_titles": ["kurumsal eğitim satın alımı için iletişime geçilmesi gereken 2-3 unvan, örn. İnsan Kaynakları Direktörü, Eğitim ve Gelişim Müdürü"]}
3. SADECE gerçekten var olan, bilinen Türk firmalarını listele.
4. E-posta, telefon ve linkedin_company için firmaların KAMUYA AÇIK bilgilerini ver. Emin olmadığın alanı boş string ("") bırak — ASLA bilgi UYDURMA.
5. Çeşitlilik sağla: holdingler, büyük sanayi kuruluşları ve orta ölçekli fabrikalar karışık olsun.
6. HARİÇ TUTULACAKLAR listesindeki firmaları listeleme (zaten müşterimiz)."""


async def find_leads(sector: str, query: str = "", exclude: List[str] = None, count: int = 10) -> List[dict]:
    """Find potential customer companies in Turkey by sector using Claude."""
    session_id = f"leads-{uuid.uuid4()}"
    chat = _get_chat(session_id, LEAD_FINDER_SYSTEM_PROMPT)

    exclude_text = "\n".join(f"- {n}" for n in (exclude or [])[:200]) or "- (yok)"
    user_text = f"""SEKTÖR: {sector}
EK KRİTER: {query or "(yok)"}
İSTENEN FİRMA SAYISI: {count}

HARİÇ TUTULACAKLAR (zaten müşterimiz):
{exclude_text}

Lütfen bu sektörde kurumsal eğitim alabilecek {count} firmayı JSON dizisi olarak listele."""

    msg = UserMessage(text=user_text)
    parts: List[str] = []
    async for event in chat.stream_message(msg):
        if isinstance(event, TextDelta):
            parts.append(event.content)
        elif isinstance(event, StreamDone):
            break

    raw = "".join(parts).strip()
    m = re.search(r"\[.*\]", raw, re.DOTALL)
    if not m:
        raise ValueError("AI yanıtı çözümlenemedi")
    raw_json = m.group(0)
    try:
        leads = json.loads(raw_json)
    except json.JSONDecodeError:
        # Salvage individual objects if one item is malformed
        leads = []
        for om in re.finditer(r"\{(?:[^{}]|\[[^\]]*\])*\}", raw_json, re.DOTALL):
            try:
                leads.append(json.loads(om.group(0)))
            except json.JSONDecodeError:
                continue
    if not leads:
        raise ValueError("AI yanıtı çözümlenemedi")
    out = []
    for l in leads:
        if isinstance(l, dict) and l.get("company_name"):
            titles = l.get("target_titles") or []
            out.append(
                {
                    "company_name": str(l.get("company_name", "")).strip(),
                    "description": str(l.get("description", "")).strip(),
                    "city": str(l.get("city", "")).strip(),
                    "website": str(l.get("website", "")).strip(),
                    "email": str(l.get("email", "")).strip(),
                    "phone": str(l.get("phone", "")).strip(),
                    "linkedin_company": str(l.get("linkedin_company", "")).strip(),
                    "target_titles": [str(t).strip() for t in titles if str(t).strip()][:4],
                }
            )
    return out


def parse_report_sections(markdown: str) -> dict:
    """Extract sections from generated markdown report."""
    sections = {}
    current_key = None
    current_lines: List[str] = []
    for line in markdown.split("\n"):
        m = re.match(r"^(#{1,3})\s+(.+)$", line)
        if m:
            if current_key:
                sections[current_key] = "\n".join(current_lines).strip()
            current_key = m.group(2).strip()
            current_lines = []
        else:
            current_lines.append(line)
    if current_key:
        sections[current_key] = "\n".join(current_lines).strip()
    return sections
