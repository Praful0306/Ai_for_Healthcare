/**
 * Turn a small HTML document into a downloaded A4 PDF, fully in the browser.
 *
 * The browser draws the HTML (so Hindi / Kannada text renders correctly,
 * which jsPDF's built-in fonts cannot do), html2canvas captures it, and
 * jsPDF splits it across A4 pages. Works offline; no server needed.
 */
export async function downloadHtmlAsPdf(opts: {
  bodyHtml: string   // inner HTML, styled by `css`
  css: string        // rules scoped to `.sx-pdf`
  filename: string   // e.g. "report.pdf"
}): Promise<void> {
  const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ])

  // Off-screen A4-width sheet (794 px = 210 mm at 96 dpi)
  const host = document.createElement("div")
  host.setAttribute("aria-hidden", "true")
  Object.assign(host.style, {
    position: "fixed", left: "-10000px", top: "0", width: "794px",
    background: "#ffffff", zIndex: "-1", pointerEvents: "none",
  })
  host.innerHTML = `<style>${opts.css}</style><div class="sx-pdf">${opts.bodyHtml}</div>`
  document.body.appendChild(host)

  try {
    if (document.fonts?.ready) await document.fonts.ready
    const sheet = host.querySelector(".sx-pdf") as HTMLElement
    const canvas = await html2canvas(sheet, {
      scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false,
      windowWidth: 794,
    })

    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
    const pageW = 210
    const pageH = 297
    const pxPerMm = canvas.width / pageW
    const sliceHpx = Math.floor(pageH * pxPerMm)

    // Slice the tall canvas into A4 pages
    let offset = 0
    let first = true
    while (offset < canvas.height) {
      const h = Math.min(sliceHpx, canvas.height - offset)
      const part = document.createElement("canvas")
      part.width = canvas.width
      part.height = h
      const ctx = part.getContext("2d")!
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, part.width, part.height)
      ctx.drawImage(canvas, 0, offset, canvas.width, h, 0, 0, canvas.width, h)
      if (!first) pdf.addPage()
      pdf.addImage(part.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, pageW, (h * pageW) / canvas.width)
      first = false
      offset += h
    }
    pdf.save(opts.filename)
  } finally {
    host.remove()
  }
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}

/** Shared look for Sahayak PDFs (scoped to .sx-pdf so app styles never leak in). */
export const SAHAYAK_PDF_CSS = `
.sx-pdf { font-family: "Inter", system-ui, -apple-system, "Nirmala UI", "Noto Sans Devanagari", "Noto Sans Kannada", "Segoe UI", sans-serif;
  color: #0f172a; background: #fff; padding: 36px 40px 28px; line-height: 1.5; font-size: 13px; box-sizing: border-box; width: 794px; }
.sx-pdf * { box-sizing: border-box; }
.sx-pdf .band { background: #0e7490; color: #fff; margin: -36px -40px 22px; padding: 20px 40px; display: flex; justify-content: space-between; align-items: center; }
.sx-pdf .band h1 { margin: 0; font-size: 21px; letter-spacing: -0.01em; }
.sx-pdf .band .sub { font-size: 11px; opacity: .9; margin-top: 2px; }
.sx-pdf .tag { background: #fff; color: #0e7490; font-weight: 700; font-size: 11px; padding: 5px 10px; border-radius: 999px; }
.sx-pdf h2 { font-size: 13px; color: #0e7490; margin: 16px 0 6px; text-transform: uppercase; letter-spacing: .04em; }
.sx-pdf .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
.sx-pdf .grid div { font-size: 12.5px; }
.sx-pdf .k { color: #64748b; font-weight: 600; display: inline-block; min-width: 108px; }
.sx-pdf .box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; }
.sx-pdf ul { margin: 4px 0 0; padding-left: 20px; list-style: disc outside; }
.sx-pdf li { margin: 3px 0; display: list-item; }
.sx-pdf .risk { display: inline-flex; align-items: center; height: 24px; line-height: 1; font-weight: 800; font-size: 11.5px; padding: 0 12px 2px; border-radius: 999px; color: #fff; vertical-align: middle; }
.sx-pdf .title { font-size: 19px; font-weight: 800; margin: 0 0 4px; }
.sx-pdf .muted { color: #64748b; font-size: 11.5px; }
.sx-pdf .alert { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; border-radius: 10px; padding: 10px 14px; }
.sx-pdf .sign { display: flex; justify-content: space-between; margin-top: 34px; font-size: 12px; }
.sx-pdf .sign div { border-top: 1px solid #94a3b8; padding-top: 6px; min-width: 210px; text-align: center; }
.sx-pdf .foot { margin-top: 22px; border-top: 1px solid #e2e8f0; padding-top: 8px; color: #64748b; font-size: 10.5px; text-align: center; }
`

export const RISK_COLORS: Record<string, string> = {
  EMERGENCY: "#dc2626", HIGH: "#ea580c", MEDIUM: "#ca8a04", LOW: "#16a34a",
}
