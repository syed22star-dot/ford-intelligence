from __future__ import annotations

import html
import io
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from reportlab.graphics.shapes import Circle, Drawing, Line, Polygon, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

PAGE_W, PAGE_H = A4  # 210mm x 297mm -> 595.28 x 841.89 pt
MARGIN_X = 16 * mm
TOP_MARGIN = 22 * mm
BOTTOM_MARGIN = 18 * mm
CONTENT_W = PAGE_W - 2 * MARGIN_X  # 178mm strict printable budget

BRAND_NAVY = colors.HexColor("#003478")
SLATE_900 = colors.HexColor("#0F172A")
SLATE_700 = colors.HexColor("#334155")
SLATE_500 = colors.HexColor("#64748B")
SLATE_300 = colors.HexColor("#CBD5E1")
SLATE_200 = colors.HexColor("#E2E8F0")
SLATE_100 = colors.HexColor("#F1F5F9")
SLATE_50 = colors.HexColor("#F8FAFC")

TEAL_600 = colors.HexColor("#0F766E")
EMERALD_700 = colors.HexColor("#047857")
EMERALD_50 = colors.HexColor("#ECFDF5")
AMBER_700 = colors.HexColor("#B45309")
AMBER_50 = colors.HexColor("#FFFBEB")
ROSE_700 = colors.HexColor("#B91C1C")
ROSE_50 = colors.HexColor("#FEF2F2")
BLUE_700 = colors.HexColor("#1D4ED8")
BLUE_100 = colors.HexColor("#DBEAFE")
BLUE_50 = colors.HexColor("#EFF6FF")


def _esc(val: Any) -> str:
    text = "—" if val is None else str(val)
    return html.escape(text, quote=True)


def _fmt_int_hu(val: float | int) -> str:
    rounded = int(Decimal(str(float(val))).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    return f"{rounded:,}"


class _ExecutiveCanvas(canvas.Canvas):
    """Two-pass canvas adding crisp running headers and 'Page X of Y' footers."""

    def __init__(self, *args: Any, report_title: str = "Ford Intelligence Report", generated_label: str = "", **kwargs: Any):
        super().__init__(*args, **kwargs)
        self._saved_page_states: list[dict[str, Any]] = []
        self._report_title = report_title[:68]
        self._generated_label = generated_label

    def showPage(self) -> None:
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        total = len(self._saved_page_states)
        for idx, state in enumerate(self._saved_page_states, start=1):
            self.__dict__.update(state)
            self._draw_chrome(idx, total)
            super().showPage()
        super().save()

    def _draw_chrome(self, page_num: int, total_pages: int) -> None:
        self.saveState()
        # Top subtle accent bar
        self.setFillColor(BRAND_NAVY)
        self.rect(MARGIN_X, PAGE_H - 10 * mm, CONTENT_W, 1.4, stroke=0, fill=1)
        # Neutral geometric FI monogram badge (no OEM trademark logo)
        bx, by, bw, bh = MARGIN_X, PAGE_H - 16.0 * mm, 11.0 * mm, 4.6 * mm
        self.setFillColor(BRAND_NAVY)
        self.setStrokeColor(TEAL_600)
        self.setLineWidth(0.75)
        self.roundRect(bx, by, bw, bh, 1.4 * mm, stroke=1, fill=1)
        self.setFont("Helvetica-Bold", 7.2)
        self.setFillColor(colors.white)
        self.drawCentredString(bx + bw / 2.0, by + 1.25 * mm, "FI")
        # Running header
        self.setFont("Helvetica-Bold", 8.0)
        self.setFillColor(SLATE_900)
        self.drawString(MARGIN_X + 13.5 * mm, PAGE_H - 14.5 * mm, f"FORD INTELLIGENCE  |  {self._report_title.upper()}")
        self.setFont("Helvetica-Bold", 7.8)
        self.setFillColor(SLATE_700)
        self.drawRightString(PAGE_W - MARGIN_X, PAGE_H - 14.5 * mm, self._generated_label)
        self.setStrokeColor(SLATE_300)
        self.setLineWidth(0.6)
        self.line(MARGIN_X, PAGE_H - 16.8 * mm, PAGE_W - MARGIN_X, PAGE_H - 16.8 * mm)

        # Running footer
        self.line(MARGIN_X, 13 * mm, PAGE_W - MARGIN_X, 13 * mm)
        self.setFont("Helvetica-Bold", 7.5)
        self.setFillColor(SLATE_700)
        self.drawString(
            MARGIN_X,
            9.2 * mm,
            "Prepared by Syed Tahir Ahamed R (Data Scientist)  |  Independent analytical product; not affiliated with Ford Motor Company.",
        )
        self.setFont("Helvetica-Bold", 8.0)
        self.setFillColor(SLATE_900)
        self.drawRightString(PAGE_W - MARGIN_X, 9.2 * mm, f"Page {page_num} of {total_pages}")
        self.restoreState()


def _styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        "eyebrow": ParagraphStyle(
            "FordEyebrow",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=10.8,
            textColor=BRAND_NAVY,
            spaceAfter=2.5,
        ),
        "title": ParagraphStyle(
            "FordTitle",
            parent=base["Title"],
            fontName="Helvetica-Bold",
            fontSize=16.0,
            leading=20.0,
            alignment=TA_LEFT,
            textColor=SLATE_900,
            spaceAfter=3.5,
        ),
        "subtitle": ParagraphStyle(
            "FordSubtitle",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.6,
            leading=13.2,
            textColor=SLATE_900,
            spaceAfter=5.5,
        ),
        "filters": ParagraphStyle(
            "FordFilters",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11.5,
            textColor=SLATE_900,
        ),
        "h2": ParagraphStyle(
            "FordH2",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11.0,
            leading=14.0,
            textColor=SLATE_900,
            spaceBefore=7,
            spaceAfter=4,
            keepWithNext=True,
        ),
        "kpi_label": ParagraphStyle(
            "FordKpiLabel",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=7.4,
            leading=9.6,
            textColor=SLATE_700,
            spaceAfter=1.8,
        ),
        "kpi_value": ParagraphStyle(
            "FordKpiValue",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=11.0,
            leading=13.6,
            textColor=SLATE_900,
        ),
        "th": ParagraphStyle(
            "FordTh",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.0,
            leading=10.4,
            textColor=colors.white,
            alignment=TA_LEFT,
        ),
        "th_right": ParagraphStyle(
            "FordThRight",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.0,
            leading=10.4,
            textColor=colors.white,
            alignment=TA_RIGHT,
        ),
        "td": ParagraphStyle(
            "FordTd",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.1,
            leading=10.8,
            textColor=SLATE_900,
            alignment=TA_LEFT,
        ),
        "td_right": ParagraphStyle(
            "FordTdRight",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.1,
            leading=10.8,
            textColor=SLATE_900,
            alignment=TA_RIGHT,
        ),
        "bullet": ParagraphStyle(
            "FordBullet",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.0,
            leading=12.4,
            leftIndent=10,
            firstLineIndent=-7,
            textColor=SLATE_900,
            spaceAfter=3.0,
        ),
        "caption": ParagraphStyle(
            "FordCaption",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.0,
            leading=10.8,
            textColor=SLATE_700,
            spaceBefore=2.5,
            spaceAfter=4.5,
        ),
        "callout_title": ParagraphStyle(
            "FordCalloutTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=9.6,
            leading=12.2,
            textColor=SLATE_900,
            spaceAfter=2.5,
        ),
        "callout_body": ParagraphStyle(
            "FordCalloutBody",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.9,
            leading=12.0,
            textColor=SLATE_900,
        ),
    }


def _compute_col_widths(headers: list[str], rows: list[list[Any]], spec_widths_mm: list[float] | None) -> list[float]:
    ncols = max(1, len(headers))
    if spec_widths_mm and len(spec_widths_mm) == ncols:
        total = sum(spec_widths_mm) or 1.0
        return [CONTENT_W * (w / total) for w in spec_widths_mm]

    weights: list[float] = []
    sample_rows = rows[:40]
    for ci, hdr in enumerate(headers):
        h_len = len(str(hdr))
        cell_lens = [len(str(r[ci])) if ci < len(r) else 0 for r in sample_rows]
        max_len = max([h_len] + cell_lens)
        # Penalize super-long prose columns gracefully with sqrt growth, preserve narrow numeric columns
        avg_len = (sum(cell_lens) / max(1, len(cell_lens))) if cell_lens else h_len
        w = max(8.0, min(68.0, 0.55 * avg_len + 0.45 * min(max_len, 42) + 4.0))
        weights.append(w)

    total_w = sum(weights) or 1.0
    min_col = max(11.5 * mm, CONTENT_W * 0.065)
    raw = [CONTENT_W * (w / total_w) for w in weights]
    # Enforce minimum floor per column while strictly preserving CONTENT_W total
    clamped = [max(min_col, x) for x in raw]
    excess = sum(clamped) - CONTENT_W
    if excess > 0.01:
        shrinkable = [(i, x - min_col) for i, x in enumerate(clamped) if x > min_col]
        avail = sum(s for _, s in shrinkable)
        if avail > 0:
            for i, s in shrinkable:
                clamped[i] -= excess * (s / avail)
    scale = CONTENT_W / sum(clamped)
    return [x * scale for x in clamped]


def _render_horizontal_bar_chart(spec: dict[str, Any]) -> Drawing:
    items = spec.get("items") or []
    height_mm = float(spec.get("height_mm", max(36, 13 + len(items) * 6.8)))
    d = Drawing(CONTENT_W, height_mm * mm)
    if not items:
        d.add(String(4 * mm, height_mm * mm / 2, "No chart values available for this selection.", fontName="Helvetica", fontSize=8, fillColor=SLATE_500))
        return d

    max_val = max(abs(float(it.get("value", 0) or 0)) for it in items) or 1.0
    label_w = 38 * mm
    max_lbl_len = max((len(str(it.get("value_label") or f"{float(it.get('value', 0) or 0):,.0f}")) for it in items), default=6)
    right_pad = min(64 * mm, max(24 * mm, (max_lbl_len * 1.5 + 6) * mm))
    bar_area_w = max(28 * mm, CONTENT_W - label_w - right_pad)
    top_y = (height_mm - 5) * mm
    row_h = ((height_mm - 8) * mm) / max(1, len(items))

    # Subtle baseline axis
    d.add(Line(label_w, 3 * mm, label_w, top_y + 2 * mm, strokeColor=SLATE_300, strokeWidth=0.6))

    for idx, it in enumerate(items):
        val = float(it.get("value", 0) or 0)
        lbl = str(it.get("label", ""))[:24]
        val_text = str(it.get("value_label") or f"{val:,.0f}")
        cy = top_y - idx * row_h - row_h * 0.65
        bh = min(row_h * 0.58, 4.8 * mm)
        bw = max(1.2, (abs(val) / max_val) * bar_area_w)
        tone = str(it.get("tone", "navy"))
        fill = BRAND_NAVY
        if tone == "teal":
            fill = TEAL_600
        elif tone == "amber":
            fill = AMBER_700
        elif tone == "rose":
            fill = ROSE_700
        elif tone == "emerald":
            fill = EMERALD_700

        d.add(String(label_w - 2.5 * mm, cy + bh * 0.2, lbl, fontName="Helvetica", fontSize=7.4, fillColor=SLATE_700, textAnchor="end"))
        d.add(Rect(label_w, cy, bw, bh, fillColor=fill, strokeColor=None, rx=1, ry=1))
        d.add(String(label_w + bw + 2 * mm, cy + bh * 0.2, val_text, fontName="Helvetica-Bold", fontSize=7.4, fillColor=SLATE_900))
    return d


def _render_valuation_band_chart(spec: dict[str, Any]) -> Drawing:
    d = Drawing(CONTENT_W, 38 * mm)
    d.add(Rect(0, 0, CONTENT_W, 38 * mm, fillColor=SLATE_50, strokeColor=SLATE_200, strokeWidth=0.6, rx=3, ry=3))

    q1 = spec.get("q1")
    med = spec.get("median")
    q3 = spec.get("q3")
    ml_val = spec.get("ml_estimate")
    ask = spec.get("asking_price")
    eligible = bool(spec.get("eligible", True))

    pts = [float(x) for x in (q1, med, q3, ml_val, ask) if isinstance(x, (int, float))]
    if not pts:
        d.add(String(8 * mm, 19 * mm, "Insufficient numerical price points to draw scale.", fontName="Helvetica", fontSize=8, fillColor=SLATE_500))
        return d

    lo = min(pts) * 0.88
    hi = max(pts) * 1.08
    if hi <= lo:
        hi = lo + 1000.0

    pad_l = 14 * mm
    pad_r = 14 * mm
    track_w = CONTENT_W - pad_l - pad_r

    def x_of(v: float) -> float:
        return pad_l + ((v - lo) / (hi - lo)) * track_w

    track_y = 18 * mm
    d.add(Line(pad_l, track_y, pad_l + track_w, track_y, strokeColor=SLATE_300, strokeWidth=1.5))

    if isinstance(q1, (int, float)) and isinstance(q3, (int, float)):
        x1, x3 = x_of(float(q1)), x_of(float(q3))
        box_col = BLUE_100 if eligible else SLATE_200
        border_col = BLUE_700 if eligible else SLATE_500
        d.add(Rect(x1, track_y - 4.5 * mm, max(3, x3 - x1), 9 * mm, fillColor=box_col, strokeColor=border_col, strokeWidth=0.9))
        d.add(String(x1, track_y - 9.5 * mm, f"Q1 {_fmt_int_hu(q1)}", fontName="Helvetica", fontSize=7.2, fillColor=border_col, textAnchor="middle"))
        d.add(String(x3, track_y - 9.5 * mm, f"Q3 {_fmt_int_hu(q3)}", fontName="Helvetica", fontSize=7.2, fillColor=border_col, textAnchor="middle"))

    if isinstance(med, (int, float)):
        xm = x_of(float(med))
        d.add(Line(xm, track_y - 5.5 * mm, xm, track_y + 5.5 * mm, strokeColor=BRAND_NAVY, strokeWidth=1.8))
        tag = "Cohort Med" if eligible else "Broad Med"
        d.add(String(xm, track_y - 14 * mm, f"{tag}: {_fmt_int_hu(med)}", fontName="Helvetica-Bold", fontSize=7.3, fillColor=BRAND_NAVY, textAnchor="middle"))

    if isinstance(ml_val, (int, float)):
        xml = x_of(float(ml_val))
        r = 2.6 * mm
        d.add(Polygon([xml, track_y + r, xml + r, track_y, xml, track_y - r, xml - r, track_y], fillColor=TEAL_600, strokeColor=colors.white, strokeWidth=0.7))
        d.add(String(xml, track_y + 8.5 * mm, f"ML Est {ml_val:,.2f}", fontName="Helvetica-Bold", fontSize=7.5, fillColor=TEAL_600, textAnchor="middle"))

    if isinstance(ask, (int, float)):
        xa = x_of(float(ask))
        col_ask = ROSE_700 if (isinstance(q3, (int, float)) and ask > q3) else (EMERALD_700 if (isinstance(q1, (int, float)) and ask < q1) else SLATE_900)
        d.add(Circle(xa, track_y, 2.3 * mm, fillColor=col_ask, strokeColor=colors.white, strokeWidth=0.8))
        # Offset above or slightly higher to avoid collision with ML Estimate if close
        label_y = track_y + 13.5 * mm if (isinstance(ml_val, (int, float)) and abs(xa - x_of(float(ml_val))) < 28 * mm) else track_y + 8.5 * mm
        d.add(String(xa, label_y, f"Asking {_fmt_int_hu(ask)}", fontName="Helvetica-Bold", fontSize=7.5, fillColor=col_ask, textAnchor="middle"))
    else:
        ml_on_right = isinstance(ml_val, (int, float)) and x_of(float(ml_val)) > (CONTENT_W * 0.5)
        no_ask_x = 6 * mm if ml_on_right else CONTENT_W - 6 * mm
        no_ask_anchor = "start" if ml_on_right else "end"
        d.add(String(no_ask_x, track_y + 13.5 * mm, "No Asking Price Supplied (ML Forecast Only)", fontName="Helvetica", fontSize=7.1, fillColor=SLATE_500, textAnchor=no_ask_anchor))

    return d


def _render_priority_stack_chart(spec: dict[str, Any]) -> Drawing:
    segments = spec.get("segments") or []
    d = Drawing(CONTENT_W, 24 * mm)
    d.add(Rect(0, 0, CONTENT_W, 24 * mm, fillColor=SLATE_50, strokeColor=SLATE_200, strokeWidth=0.6, rx=3, ry=3))
    total = sum(int(s.get("count", 0)) for s in segments)
    if total <= 0:
        d.add(String(6 * mm, 12 * mm, "No batch rows to chart.", fontName="Helvetica", fontSize=8, fillColor=SLATE_500))
        return d

    palette = {
        "rose": ROSE_700,
        "amber": AMBER_700,
        "emerald": EMERALD_700,
        "slate": SLATE_500,
        "navy": BRAND_NAVY,
        "teal": TEAL_600,
    }
    x = 6 * mm
    bar_w = CONTENT_W - 12 * mm
    for seg in segments:
        cnt = int(seg.get("count", 0))
        if cnt <= 0:
            continue
        w = (cnt / total) * bar_w
        c = palette.get(str(seg.get("tone", "navy")), BRAND_NAVY)
        d.add(Rect(x, 12 * mm, max(1.5, w), 6.5 * mm, fillColor=c, strokeColor=colors.white, strokeWidth=0.6))
        x += w

    lx = 6 * mm
    for seg in segments:
        cnt = int(seg.get("count", 0))
        c = palette.get(str(seg.get("tone", "navy")), BRAND_NAVY)
        lbl = f"{seg.get('label', '')}: {cnt}"
        d.add(Rect(lx, 4.5 * mm, 2.8 * mm, 2.8 * mm, fillColor=c, strokeColor=None))
        d.add(String(lx + 4 * mm, 4.8 * mm, lbl, fontName="Helvetica", fontSize=7.2, fillColor=SLATE_700))
        lx += max(28 * mm, (len(lbl) * 1.45 + 9) * mm)
        if lx > CONTENT_W - 22 * mm:
            break
    return d


def _build_chart_flowable(chart_spec: dict[str, Any], st: dict[str, ParagraphStyle]) -> list[Any]:
    out: list[Any] = []
    if chart_spec.get("title"):
        out.append(Paragraph(_esc(chart_spec["title"]), st["h2"]))
    ctype = chart_spec.get("type", "horizontal_bar")
    if ctype == "valuation_band":
        drawing = _render_valuation_band_chart(chart_spec)
    elif ctype == "priority_stack":
        drawing = _render_priority_stack_chart(chart_spec)
    else:
        drawing = _render_horizontal_bar_chart(chart_spec)
    out.append(drawing)
    if chart_spec.get("caption"):
        out.append(Paragraph(_esc(chart_spec["caption"]), st["caption"]))
    return [KeepTogether(out)]


def build_pdf_report(
    title: str,
    subtitle: str,
    filters: dict[str, Any] | None,
    kpis: list[tuple[str, str]],
    tables: list[dict[str, Any]],
    recommendations: list[str],
    limitations: list[str],
    *,
    charts: list[dict[str, Any]] | None = None,
    callout: dict[str, str] | None = None,
    spec_grid: list[tuple[str, str]] | None = None,
    eyebrow: str = "EXECUTIVE VALUATION & MARKET DECISION REPORT",
) -> bytes:
    """Build an A4 executive PDF report with strict margins, vector charts, wrapped tables, and Page X of Y chrome."""
    buf = io.BytesIO()
    st = _styles()
    generated_label = datetime.now(timezone.utc).strftime("%d %b %Y  %H:%M UTC")

    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=MARGIN_X,
        rightMargin=MARGIN_X,
        topMargin=TOP_MARGIN,
        bottomMargin=BOTTOM_MARGIN,
        title=title,
        author="Syed Tahir Ahamed R (Data Scientist) · Ford Intelligence System",
    )

    story: list[Any] = []
    story.append(Paragraph(_esc(f"{eyebrow}  |  SYED TAHIR AHAMED R · DATA SCIENTIST"), st["eyebrow"]))
    story.append(Paragraph(_esc(title), st["title"]))
    story.append(Paragraph(_esc(subtitle), st["subtitle"]))

    active_filters = {k: v for k, v in (filters or {}).items() if v not in (None, "", [], {})}
    if active_filters:
        pill_text = "   |   ".join(f"<b>{_esc(k)}:</b> {_esc(v)}" for k, v in active_filters.items())
        filter_tbl = Table([[Paragraph(pill_text, st["filters"])]], colWidths=[CONTENT_W])
        filter_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), SLATE_50),
                    ("BOX", (0, 0), (-1, -1), 0.5, SLATE_200),
                    ("LEFTPADDING", (0, 0), (-1, -1), 7),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(filter_tbl)
        story.append(Spacer(1, 3.5 * mm))
    else:
        story.append(HRFlowable(width="100%", thickness=0.7, color=SLATE_200, spaceBefore=1, spaceAfter=6))

    # Optional Executive Decision Callout Banner
    if callout:
        tone = callout.get("tone", "blue")
        tone_map = {
            "rose": (ROSE_50, ROSE_700),
            "amber": (AMBER_50, AMBER_700),
            "emerald": (EMERALD_50, EMERALD_700),
            "blue": (BLUE_50, BRAND_NAVY),
        }
        bg, accent = tone_map.get(tone, (BLUE_50, BRAND_NAVY))
        badge = callout.get("badge", "REVIEW SUMMARY")
        c_title = f"<font color='{accent.hexval()}'>[{_esc(badge)}]</font>  {_esc(callout.get('title', ''))}"
        c_tbl = Table(
            [[Paragraph(c_title, st["callout_title"])], [Paragraph(_esc(callout.get("body", "")), st["callout_body"])]],
            colWidths=[CONTENT_W],
        )
        c_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), bg),
                    ("LINEBEFORE", (0, 0), (0, -1), 3.0, accent),
                    ("BOX", (0, 0), (-1, -1), 0.5, SLATE_200),
                    ("LEFTPADDING", (0, 0), (-1, -1), 9),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                    ("TOPPADDING", (0, 0), (-1, 0), 6),
                    ("BOTTOMPADDING", (0, -1), (-1, -1), 6),
                    ("TOPPADDING", (0, 1), (-1, 1), 1),
                ]
            )
        )
        story.append(KeepTogether([c_tbl, Spacer(1, 3.5 * mm)]))

    # Executive KPI Cards Grid (up to 4 per row, strict CONTENT_W width)
    if kpis:
        rows_of_cards: list[list[Any]] = []
        for i in range(0, len(kpis), 4):
            chunk = list(kpis[i : i + 4])
            row_cells = []
            for label, val in chunk:
                cell_flow = [Paragraph(_esc(label.upper()), st["kpi_label"]), Paragraph(_esc(val), st["kpi_value"])]
                row_cells.append(cell_flow)
            while len(row_cells) < 4:
                row_cells.append([Paragraph("", st["kpi_label"]), Paragraph("", st["kpi_value"])])
            rows_of_cards.append(row_cells)
        kpi_tbl = Table(rows_of_cards, colWidths=[CONTENT_W / 4.0] * 4)
        kpi_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), SLATE_50),
                    ("GRID", (0, 0), (-1, -1), 0.5, SLATE_200),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 7),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 5.5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5.5),
                ]
            )
        )
        story.append(kpi_tbl)
        story.append(Spacer(1, 3.5 * mm))

    # Optional Compact Vehicle Specification Grid
    if spec_grid:
        story.append(Paragraph("Subject Vehicle Specification", st["h2"]))
        spec_rows: list[list[Any]] = []
        for i in range(0, len(spec_grid), 4):
            chunk = list(spec_grid[i : i + 4])
            rc = [[Paragraph(_esc(k.upper()), st["kpi_label"]), Paragraph(_esc(v), st["td"])] for k, v in chunk]
            while len(rc) < 4:
                rc.append([Paragraph("", st["kpi_label"]), Paragraph("", st["td"])])
            spec_rows.append(rc)
        sp_tbl = Table(spec_rows, colWidths=[CONTENT_W / 4.0] * 4)
        sp_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                    ("GRID", (0, 0), (-1, -1), 0.5, SLATE_200),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(sp_tbl)
        story.append(Spacer(1, 3 * mm))

    # Optional Vector Charts
    if charts:
        for ch in charts:
            story.extend(_build_chart_flowable(ch, st))

    # Data Tables (every cell wrapped in Paragraph, strict 178mm budget, repeatRows=1)
    for tbl_spec in tables:
        headers = [str(h) for h in (tbl_spec.get("headers") or [])]
        raw_rows = tbl_spec.get("rows") or []
        if not headers:
            continue
        aligns = tbl_spec.get("aligns") or []
        col_widths = _compute_col_widths(headers, raw_rows, tbl_spec.get("col_widths_mm"))

        header_cells = [
            Paragraph(
                _esc(h),
                st["th_right"] if (ci < len(aligns) and aligns[ci] == "right") else st["th"],
            )
            for ci, h in enumerate(headers)
        ]
        body_rows: list[list[Paragraph]] = []
        for r in raw_rows:
            row_paras: list[Paragraph] = []
            for ci in range(len(headers)):
                raw_val = r[ci] if ci < len(r) else "—"
                is_right = ci < len(aligns) and aligns[ci] == "right"
                row_paras.append(Paragraph(_esc(raw_val), st["td_right"] if is_right else st["td"]))
            body_rows.append(row_paras)

        if not body_rows:
            body_rows.append([Paragraph("No rows matched.", st["td"])] + [Paragraph("", st["td"])] * (len(headers) - 1))

        t = Table([header_cells] + body_rows, colWidths=col_widths, repeatRows=1)
        t.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), SLATE_900),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SLATE_50]),
                    ("LINEBELOW", (0, 0), (-1, 0), 1.0, BRAND_NAVY),
                    ("GRID", (0, 0), (-1, -1), 0.35, SLATE_200),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4.5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4.5),
                    ("TOPPADDING", (0, 0), (-1, -1), 3.1),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3.1),
                ]
            )
        )
        t_heading = Paragraph(_esc(tbl_spec.get("title", "Data Summary")), st["h2"])
        # Keep short tables together with heading; allow long multi-page tables to paginate cleanly with repeatRows=1
        if len(body_rows) <= 14:
            story.append(KeepTogether([t_heading, t, Spacer(1, 2.5 * mm)]))
        else:
            story.append(t_heading)
            story.append(t)
            story.append(Spacer(1, 2.5 * mm))

    if recommendations:
        rec_head = Paragraph("Recommendations & Analyst Review Actions", st["h2"])
        rec_bullets = [Paragraph(f"•  {_esc(rec)}", st["bullet"]) for rec in recommendations]
        if len(rec_bullets) <= 5:
            story.append(KeepTogether([rec_head, *rec_bullets]))
        else:
            story.append(KeepTogether([rec_head, rec_bullets[0], rec_bullets[1]]))
            story.extend(rec_bullets[2:])
        story.append(Spacer(1, 2 * mm))

    if limitations:
        lim_items = [Paragraph("Methodology Scope & Statistical Caveats", st["h2"])]
        for lim in limitations:
            lim_items.append(Paragraph(f"•  {_esc(lim)}", st["bullet"]))
        story.append(KeepTogether(lim_items))

    def _canvas_factory(*args: Any, **kwargs: Any) -> _ExecutiveCanvas:
        return _ExecutiveCanvas(*args, report_title=title, generated_label=generated_label, **kwargs)

    doc.build(story, canvasmaker=_canvas_factory)
    return buf.getvalue()
