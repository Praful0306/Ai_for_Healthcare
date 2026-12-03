"""PDF credential slip generator using fpdf2 and qrcode."""

from __future__ import annotations

from io import BytesIO

import qrcode
from fpdf import FPDF


def render_credential_slip_pdf(
    *,
    public_code: str,
    full_name: str,
    temporary_password: str,
    villages: list[str],
    app_url: str,
) -> bytes:
    """Render a printable one-time ASHA/user credential slip PDF."""
    qr = qrcode.make(f"sahayak:login:{public_code}")
    qr_buf = BytesIO()
    qr.save(qr_buf)
    qr_buf.seek(0)

    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 18)
    pdf.cell(0, 12, "Sahayak AI - Credential Slip", new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("Helvetica", "", 11)
    pdf.cell(0, 8, f"Name: {full_name}", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "B", 14)
    pdf.cell(0, 10, f"Login ID: {public_code}", new_x="LMARGIN", new_y="NEXT")
    pdf.cell(0, 10, f"Temporary Password: {temporary_password}", new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("Helvetica", "", 11)
    village_text = ", ".join(villages) if villages else "Not assigned"
    pdf.multi_cell(0, 8, f"Assigned Villages: {village_text}")
    pdf.ln(3)
    pdf.multi_cell(
        0,
        7,
        f"Login URL: {app_url}/login\n"
        "Security Notice: You must change this temporary password on your first login. "
        "Keep this slip confidential and do not share it.",
    )
    pdf.image(qr_buf, x=15, y=pdf.get_y() + 6, w=45)
    out = pdf.output()
    return bytes(out)
