"""Word & PDF export for training evaluation reports with E&R letterhead."""
import io
import os
import re
from pathlib import Path
from docx import Document
from docx.shared import Pt, RGBColor, Inches, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.lib.colors import HexColor
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Image as RLImage,
    Table,
    TableStyle,
)
from reportlab.lib.enums import TA_LEFT, TA_CENTER


LOGO_PATH = Path(__file__).parent / "assets" / "enr_logo.jpg"

BRAND_TAGLINE = "Bilgiyi Davranışa Dönüştürüyoruz."
BRAND_FOOTER = "E&R Eğitim ve Yönetim Danışmanlığı  ·  enr.com.tr"
BRAND_PRIMARY = "#4A2D7A"  # E&R purple
BRAND_DARK = "#0A2540"


def _parse_markdown_blocks(md: str):
    for raw in md.split("\n"):
        line = raw.rstrip()
        if not line.strip():
            yield ("blank", 0, "")
            continue
        m = re.match(r"^(#{1,6})\s+(.+)$", line)
        if m:
            yield ("h", len(m.group(1)), m.group(2).strip())
            continue
        m = re.match(r"^[-*]\s+(.+)$", line.strip())
        if m:
            yield ("li", 0, m.group(1).strip())
            continue
        yield ("p", 0, line.strip())


def _strip_bold(text: str) -> str:
    return re.sub(r"\*\*(.+?)\*\*", r"\1", text)


def _logo_exists() -> bool:
    return LOGO_PATH.exists() and LOGO_PATH.stat().st_size > 0


def export_to_docx(markdown: str, title: str = "Eğitim Değerlendirme Raporu") -> bytes:
    doc = Document()

    # Default font
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    # ----- LETTERHEAD -----
    if _logo_exists():
        try:
            logo_p = doc.add_paragraph()
            logo_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            run = logo_p.add_run()
            run.add_picture(str(LOGO_PATH), width=Inches(1.6))
        except Exception:
            pass

    tagline_p = doc.add_paragraph()
    tagline_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    tagline_run = tagline_p.add_run(BRAND_TAGLINE)
    tagline_run.italic = True
    tagline_run.font.size = Pt(10)
    tagline_run.font.color.rgb = RGBColor(0x4A, 0x2D, 0x7A)

    # Divider
    sep = doc.add_paragraph()
    sep_run = sep.add_run("―" * 40)
    sep_run.font.color.rgb = RGBColor(0xC0, 0xC0, 0xC0)
    sep.alignment = WD_ALIGN_PARAGRAPH.CENTER

    # ----- TITLE -----
    title_p = doc.add_paragraph()
    title_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_run = title_p.add_run(title)
    title_run.bold = True
    title_run.font.size = Pt(18)
    title_run.font.color.rgb = RGBColor(0x0A, 0x25, 0x40)

    doc.add_paragraph()

    # ----- BODY -----
    for kind, level, content in _parse_markdown_blocks(markdown):
        content = _strip_bold(content)
        if kind == "blank":
            continue
        if kind == "h":
            if level == 1:
                continue
            p = doc.add_paragraph()
            run = p.add_run(content)
            run.bold = True
            if level == 2:
                run.font.size = Pt(14)
                run.font.color.rgb = RGBColor(0x0A, 0x25, 0x40)
            else:
                run.font.size = Pt(12)
                run.font.color.rgb = RGBColor(0x4A, 0x2D, 0x7A)
        elif kind == "li":
            doc.add_paragraph(content, style="List Bullet")
        else:
            doc.add_paragraph(content)

    # ----- FOOTER -----
    doc.add_paragraph()
    foot_sep = doc.add_paragraph()
    foot_sep_run = foot_sep.add_run("―" * 40)
    foot_sep_run.font.color.rgb = RGBColor(0xC0, 0xC0, 0xC0)
    foot_sep.alignment = WD_ALIGN_PARAGRAPH.CENTER

    foot_p = doc.add_paragraph()
    foot_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    foot_run = foot_p.add_run(BRAND_FOOTER)
    foot_run.font.size = Pt(9)
    foot_run.font.color.rgb = RGBColor(0x80, 0x80, 0x80)

    bio = io.BytesIO()
    doc.save(bio)
    bio.seek(0)
    return bio.read()


def export_to_pdf(markdown: str, title: str = "Eğitim Değerlendirme Raporu") -> bytes:
    bio = io.BytesIO()
    doc = SimpleDocTemplate(
        bio,
        pagesize=A4,
        leftMargin=2 * cm,
        rightMargin=2 * cm,
        topMargin=1.5 * cm,
        bottomMargin=2 * cm,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "Title",
        parent=styles["Title"],
        fontSize=18,
        textColor=HexColor(BRAND_DARK),
        alignment=TA_CENTER,
        spaceAfter=20,
    )
    tagline_style = ParagraphStyle(
        "Tagline",
        parent=styles["Normal"],
        fontSize=10,
        fontName="Helvetica-Oblique",
        textColor=HexColor(BRAND_PRIMARY),
        alignment=TA_CENTER,
        spaceAfter=6,
    )
    divider_style = ParagraphStyle(
        "Divider",
        parent=styles["Normal"],
        fontSize=10,
        textColor=HexColor("#C0C0C0"),
        alignment=TA_CENTER,
        spaceAfter=12,
    )
    h2_style = ParagraphStyle(
        "H2",
        parent=styles["Heading2"],
        fontSize=14,
        textColor=HexColor(BRAND_DARK),
        spaceBefore=14,
        spaceAfter=6,
    )
    h3_style = ParagraphStyle(
        "H3",
        parent=styles["Heading3"],
        fontSize=12,
        textColor=HexColor(BRAND_PRIMARY),
        spaceBefore=10,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "Body",
        parent=styles["BodyText"],
        fontSize=11,
        textColor=HexColor("#1A1A1A"),
        leading=15,
        alignment=TA_LEFT,
    )
    li_style = ParagraphStyle("Li", parent=body_style, leftIndent=18, bulletIndent=4)
    footer_style = ParagraphStyle(
        "Footer",
        parent=styles["Normal"],
        fontSize=9,
        textColor=HexColor("#808080"),
        alignment=TA_CENTER,
    )

    story = []

    # ----- LETTERHEAD -----
    if _logo_exists():
        try:
            logo = RLImage(str(LOGO_PATH), width=4 * cm, height=2 * cm, kind="proportional")
            logo.hAlign = "CENTER"
            story.append(logo)
            story.append(Spacer(1, 4))
        except Exception:
            pass

    story.append(Paragraph(BRAND_TAGLINE, tagline_style))
    story.append(Paragraph("―" * 40, divider_style))
    story.append(Paragraph(title, title_style))

    # ----- BODY -----
    for kind, level, content in _parse_markdown_blocks(markdown):
        safe = content.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        safe = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", safe)
        if kind == "blank":
            story.append(Spacer(1, 6))
        elif kind == "h":
            if level == 1:
                continue
            if level == 2:
                story.append(Paragraph(safe, h2_style))
            else:
                story.append(Paragraph(safe, h3_style))
        elif kind == "li":
            story.append(Paragraph(f"• {safe}", li_style))
        else:
            story.append(Paragraph(safe, body_style))

    # ----- FOOTER -----
    story.append(Spacer(1, 18))
    story.append(Paragraph("―" * 40, divider_style))
    story.append(Paragraph(BRAND_FOOTER, footer_style))

    doc.build(story)
    bio.seek(0)
    return bio.read()
