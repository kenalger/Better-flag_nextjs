import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import {
  QUOTATION_LOGO_PNG_BASE64,
  QUOTATION_LOGO_W,
  QUOTATION_LOGO_H,
} from "./quotation-logo";
import { vatLabelFromBp } from "./tax-resolver";

/**
 * Render the customer Quotation as a real PDF (A4) with pdf-lib — pure JS, no
 * headless browser or native deps, so it runs in any serverless runtime. Same
 * approach as job-order-pdf.ts and customer-invoice-pdf.ts.
 *
 * The layout mirrors the owner's reference quotation
 * (`docs/design/quotation-concept_4.pdf`, a Moneybird-style document): a
 * purple/black header band with the white BETTER FLAGS badge + concentric arc
 * decoration, FROM / TO blocks, a DOCUMENT · NUMBER · DATE meta row (no due
 * date), a purple-headed line-items table (Quantity · Description · Price ·
 * Total · VAT), a purple grand total, COMMENTS + PAYMENT DETAILS boxes, and a
 * dark footer band.
 *
 * Returns the PDF bytes; the caller base64-encodes them into a SendGrid
 * attachment. See quotation.ts.
 */

// A4 in PDF points (72 dpi).
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;

// Palette — brand purple + the reference's accent arcs / dark footer.
const PURPLE = rgb(0.341, 0.341, 0.859); // #5757DB
const SUBTITLE = rgb(0.49, 0.49, 0.93); // lighter lavender for the header subtitle
const NEAR_BLACK = rgb(0.11, 0.11, 0.102); // #1c1c1a header middle block
const WHITE = rgb(1, 1, 1);
const INK = rgb(0.173, 0.141, 0.129); // #2c2421
const MUTED = rgb(0.357, 0.314, 0.29); // #5b504a
const RULE = rgb(0.906, 0.886, 0.855); // #e7e2da
const PANEL_BG = rgb(0.953, 0.941, 0.918); // #f3f0ea grey boxes
const FOOTER_BG = rgb(0.173, 0.227, 0.322); // #2c3a52
const FOOTER_FG = rgb(0.74, 0.78, 0.84);
// Header right-side decoration: three horizontal bands (verbatim from the
// reference quotation header).
const BAND_ORANGE = rgb(0.855, 0.31, 0.188); // #da4f30
const BAND_GOLD = rgb(0.945, 0.647, 0.004); // #f1a501
const BAND_INDIGO = rgb(0.2, 0.212, 0.482); // #33367b
// Payment-status block (spec §7) — paid = green, amount-due = amber.
const GREEN = rgb(0.18, 0.49, 0.2); // #2e7d32
const GREEN_BG = rgb(0.898, 0.957, 0.906); // #e5f4e7
const AMBER = rgb(0.55, 0.33, 0.0); // #8c5400
const AMBER_BG = rgb(0.996, 0.953, 0.886); // #fef3e2

export type QuotationLine = {
  quantity: number;
  /** Multi-line description (\n separated); the first line is the bold title. */
  description: string;
  /** Unit price in euros. */
  unitPrice: number;
  /** Line total in euros. */
  lineTotal: number;
  /** VAT label, e.g. "0,00%". */
  vatLabel: string;
};

/**
 * A quote and an invoice are the SAME document (spec §6) — same lines, prices,
 * VAT, layout. Only the title, the DOCUMENT label, the number, and the payment
 * status block differ. `docType` selects which face we render.
 */
export type DocType = "quote" | "invoice";

/**
 * Payment status block (spec §7). A "paid" doc must never look unpaid.
 * - proposal: a quote (no status block).
 * - due:      an issued invoice, unpaid, due by `dueDate` (+ pay link / IBAN).
 * - paid:     paid online or paid later — shows PAID, EUR 0 due.
 */
export type PaymentState =
  | { kind: "proposal" }
  | { kind: "due"; dueDate: string; payLink?: string | null; iban?: string | null }
  | { kind: "paid"; paidOn: string; method: string };

export type QuotationInput = {
  /** NUMBER cell — the document number. Quote: e.g. "Q-2041" / "2026-0007".
   *  Invoice: e.g. "INV-2041". The caller owns the prefix (see D3, numbering). */
  quoteNumber: string;
  /** DATE cell — already-formatted dd-mm-yyyy. */
  quoteDate: string;
  /** Header subtitle under the title (customer / project name). */
  subtitle?: string | null;
  /** TO block — customer name + address lines. */
  to: { name: string; lines: string[] };
  lines: QuotationLine[];
  /** Grand total in euros. */
  total: number;
  currency: string;
  /** COMMENTS box copy. */
  comments: string;
  /** PAYMENT DETAILS box copy. */
  paymentDetails: string;
  /** "quote" (default) → QUOTATION; "invoice" → INVOICE. Same design. */
  docType?: DocType;
  /** Payment status block (spec §7). Defaults to { kind: "proposal" }. */
  paymentState?: PaymentState;
  /** VAT breakdown (spec §2/§7). When present with an amount, the totals area
   *  shows Subtotal (ex-VAT) / VAT / Total; `note` (reverse-charge / export) is
   *  printed under the total. Absent → just Total (ex-VAT), as before.
   *  `total` above is the grand total (incl. VAT when `vat.amountCents` > 0). */
  vat?: { rateBp: number; amountCents: number; note?: string | null } | null;
};

// FROM block + footer are constant — verbatim from the reference PDF.
const FROM_LINES = [
  "Ronde Tocht 11",
  "1507CC Zaandam",
  "contact@hemptex.earth",
  "VAT no.: NL862032763B01",
  "Register no.: 81271328",
  "IBAN: NL19RABO0363148507",
];
const FOOTER_LINES = [
  "betterflags.eu  ·  niek@betterflags.eu  ·  +31 85 2033509",
  "EarthStore B.V.  ·  Ronde Tocht 11, Amsterdam, NL 1507 CC",
  "Biodegradable  ·  CiCLO® Certified  ·  Leave No Trace",
];

/** pdf-lib's standard Helvetica is WinAnsi (CP1252) only. Map the few glyphs
 *  our data realistically carries outside that set to safe equivalents. The
 *  "®", "×", "€", "·", "–/—" we use are valid WinAnsi and pass through. */
function winAnsi(s: string): string {
  return (
    s
      .replace(/≈/g, "~")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/…/g, "...")
      .replace(/[•]/g, "·")
      .replace(/[–—]/g, "-")
      // Final safety net: pdf-lib's standard Helvetica only encodes WinAnsi
      // (CP1252). Replace ANYTHING outside basic ASCII + Latin-1 + € (e.g. a
      // 0xFFFD replacement char, emoji, CJK) with "?" so a stray glyph can
      // never crash PDF generation. ® × · € all survive.
      .replace(/[^\t\n\r\x20-\x7E -ÿ€]/g, "?")
  );
}

/** European money format: 1234.5 -> "1.234,50". */
function nl(value: number): string {
  return new Intl.NumberFormat("nl-NL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function charBreak(font: PDFFont, word: string, size: number, maxW: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const ch of word) {
    const cand = cur + ch;
    if (cur && font.widthOfTextAtSize(cand, size) > maxW) {
      out.push(cur);
      cur = ch;
    } else {
      cur = cand;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Wrap one logical line to maxW, breaking on spaces (hard-break long tokens). */
function wrapOne(font: PDFFont, text: string, size: number, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const cand = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(cand, size) <= maxW) {
      line = cand;
      continue;
    }
    if (line) {
      lines.push(line);
      line = "";
    }
    if (font.widthOfTextAtSize(w, size) <= maxW) line = w;
    else {
      const pieces = charBreak(font, w, size, maxW);
      lines.push(...pieces.slice(0, -1));
      line = pieces[pieces.length - 1];
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/** Wrap a possibly-multiline string (split on \n first, then width-wrap each). */
function wrapMulti(font: PDFFont, text: string, size: number, maxW: number): string[] {
  return text
    .split("\n")
    .flatMap((seg) => wrapOne(font, seg, size, maxW));
}

type Ctx = {
  doc: PDFDocument;
  page: PDFPage;
  font: PDFFont;
  bold: PDFFont;
  y: number;
};

function newPage(ctx: Ctx): void {
  ctx.page = ctx.doc.addPage([PAGE_W, PAGE_H]);
  ctx.y = PAGE_H - MARGIN;
}

const FOOTER_CLEARANCE = 64; // footer band (56) + small gap

function ensure(ctx: Ctx, need: number): void {
  if (ctx.y - need < FOOTER_CLEARANCE) newPage(ctx); // keep clear of footer band
}

/** Largest size ≤ `max` at which `text` fits `maxW` (so long references don't
 *  bleed into the next meta column). */
function fitSize(font: PDFFont, text: string, max: number, maxW: number): number {
  let size = max;
  while (size > 6 && font.widthOfTextAtSize(text, size) > maxW) size -= 0.5;
  return size;
}

/** Truncate `text` with a trailing "..." so it fits `maxW` at `size`. Returns
 *  the text unchanged when it already fits. */
function ellipsize(font: PDFFont, text: string, size: number, maxW: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxW) return text;
  const ell = "...";
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (font.widthOfTextAtSize(text.slice(0, mid) + ell, size) <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo).trimEnd() + ell;
}

function right(font: PDFFont, page: PDFPage, text: string, rx: number, y: number, size: number, color = INK): void {
  page.drawText(text, { x: rx - font.widthOfTextAtSize(text, size), y, size, font, color });
}

export async function renderQuotationPdf(
  input: QuotationInput,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ctx: Ctx = { doc, page: doc.addPage([PAGE_W, PAGE_H]), font, bold, y: PAGE_H - MARGIN };
  const logo = await doc.embedPng(QUOTATION_LOGO_PNG_BASE64);

  // Sanitize all dynamic strings up front.
  const quoteNumber = winAnsi(input.quoteNumber);
  const quoteDate = winAnsi(input.quoteDate);
  const subtitle = input.subtitle ? winAnsi(input.subtitle) : null;
  const toName = winAnsi(input.to.name || "Customer");
  const toLines = input.to.lines.map(winAnsi).filter(Boolean);
  const comments = winAnsi(input.comments);
  const paymentDetails = winAnsi(input.paymentDetails);
  const docType: DocType = input.docType ?? "quote";
  const isInvoice = docType === "invoice";
  const paymentState: PaymentState = input.paymentState ?? { kind: "proposal" };
  const lines = input.lines.map((l) => ({
    ...l,
    description: winAnsi(l.description),
    vatLabel: winAnsi(l.vatLabel),
  }));

  // ===== Header band (flush to the page top, like the reference) =====
  const headerH = 124;
  const headTop = PAGE_H;
  const headBottom = headTop - headerH;
  // Near-black middle block (full width), then the purple badge block over its left.
  ctx.page.drawRectangle({ x: 0, y: headBottom, width: PAGE_W, height: headerH, color: NEAR_BLACK });
  const purpleW = PAGE_W * 0.227;
  ctx.page.drawRectangle({ x: 0, y: headBottom, width: purpleW, height: headerH, color: PURPLE });

  // Right-side decoration: three equal horizontal bands (orange / gold / indigo)
  // with a large translucent "sun" disc overlaid at their inner edge.
  const bandX = PAGE_W * 0.782;
  const bandW = PAGE_W - bandX;
  const bandH = headerH / 3;
  ctx.page.drawRectangle({ x: bandX, y: headTop - bandH, width: bandW, height: bandH, color: BAND_ORANGE });
  ctx.page.drawRectangle({ x: bandX, y: headTop - bandH * 2, width: bandW, height: bandH, color: BAND_GOLD });
  ctx.page.drawRectangle({ x: bandX, y: headBottom, width: bandW, height: headerH - bandH * 2, color: BAND_INDIGO });
  const discR = headerH * 0.42;
  ctx.page.drawCircle({
    x: bandX + discR, // left edge tangent to the band start, so it never crosses the black block
    y: headBottom + headerH / 2,
    size: discR,
    color: rgb(0, 0, 0),
    opacity: 0.16,
    borderWidth: 0,
  });

  // White badge logo, far left, vertically centered in the band.
  const logoH = 78;
  const logoW = (QUOTATION_LOGO_W / QUOTATION_LOGO_H) * logoH;
  ctx.page.drawImage(logo, {
    x: 18,
    y: headBottom + (headerH - logoH) / 2,
    width: logoW,
    height: logoH,
  });

  // Title + customer-name subtitle (start to the right of the purple block).
  const titleX = purpleW + 18;
  ctx.page.drawText(isInvoice ? "INVOICE" : "QUOTATION", { x: titleX, y: headTop - 52, size: 30, font: bold, color: PURPLE });
  if (subtitle) {
    const maxSubW = bandX - 12 - titleX; // keep clear of the band decoration
    ctx.page.drawText(ellipsize(bold, subtitle, 12, maxSubW), {
      x: titleX,
      y: headTop - 80,
      size: 12,
      font: bold,
      color: SUBTITLE,
    });
  }
  ctx.y = headBottom - 30;

  // ===== FROM / TO blocks =====
  const colGap = 24;
  const colW = (CONTENT_W - colGap) / 2;
  const fromX = MARGIN;
  const toX = MARGIN + colW + colGap;

  // The strong text (customer name on the TO side) is clamped to the width
  // available before the page/column edge, so a long name can't run off-page —
  // it ellipsizes rather than overflowing.
  const label = (text: string, x: number, strongText: string, rightEdge: number) => {
    ctx.page.drawText(text, { x, y: ctx.y, size: 8.5, font: bold, color: MUTED });
    const lw = bold.widthOfTextAtSize(text, 8.5);
    const sx = x + lw + 6;
    const avail = Math.max(20, rightEdge - sx);
    ctx.page.drawText(ellipsize(bold, strongText, 11, avail), {
      x: sx,
      y: ctx.y,
      size: 11,
      font: bold,
      color: INK,
    });
  };
  label("FROM", fromX, "BETTER FLAGS", toX - colGap);
  label("TO", toX, toName, MARGIN + CONTENT_W);
  ctx.y -= 12;

  // Boxes (equal height) with a colored left bar. Wrap every line to the box's
  // inner width so a long customer address/email can't run off the page — the
  // box then grows vertically to fit the wrapped lines.
  const boxPadX = 12;
  const boxPadY = 12;
  const lineH = 14;
  const boxInnerW = colW - boxPadX * 2;
  const fromBodyLines = FROM_LINES.flatMap((l) => wrapOne(font, l, 10, boxInnerW));
  const toBodyLines = (toLines.length ? toLines : ["—"]).flatMap((l) =>
    wrapOne(font, l, 10, boxInnerW),
  );
  const boxH = boxPadY * 2 + Math.max(fromBodyLines.length, toBodyLines.length) * lineH;
  const boxTop = ctx.y;

  const drawBox = (x: number, barColor: ReturnType<typeof rgb>, bodyLines: string[], textColor: ReturnType<typeof rgb>) => {
    ctx.page.drawRectangle({ x, y: boxTop - boxH, width: colW, height: boxH, color: PANEL_BG });
    ctx.page.drawRectangle({ x, y: boxTop - boxH, width: 3.5, height: boxH, color: barColor });
    let yy = boxTop - boxPadY - 10;
    for (const ln of bodyLines) {
      ctx.page.drawText(ln, { x: x + boxPadX, y: yy, size: 10, font, color: textColor });
      yy -= lineH;
    }
  };
  drawBox(fromX, PURPLE, fromBodyLines, PURPLE);
  drawBox(toX, rgb(0.62, 0.62, 0.62), toBodyLines, INK);
  ctx.y = boxTop - boxH - 26;

  // ===== Meta row: DOCUMENT · NUMBER · DATE (+ DUE DATE for an unpaid invoice) =====
  const metaCols: { k: string; v: string }[] = [
    { k: "DOCUMENT", v: isInvoice ? "Invoice" : "Quotation" },
    { k: "NUMBER", v: quoteNumber },
    { k: "DATE", v: quoteDate },
  ];
  if (paymentState.kind === "due") {
    metaCols.push({ k: "DUE DATE", v: winAnsi(paymentState.dueDate) });
  }
  const mColW = CONTENT_W / metaCols.length;
  metaCols.forEach((c, i) => {
    const x = MARGIN + i * mColW;
    ctx.page.drawText(c.k, { x, y: ctx.y, size: 8, font: bold, color: MUTED });
    // Shrink the value to fit its column so a long reference can't bleed over.
    const vSize = fitSize(font, c.v, 10.5, mColW - 16);
    ctx.page.drawText(c.v, { x, y: ctx.y - 14, size: vSize, font, color: INK });
    // grey underline bar under the value
    ctx.page.drawRectangle({ x, y: ctx.y - 22, width: mColW - 16, height: 3, color: PANEL_BG });
  });
  ctx.y -= 40;

  // ===== Line items table =====
  // Column geometry: Quantity | Description | Price | Total | VAT
  const cQty = MARGIN;
  const cQtyW = 58;
  const cVatW = 52;
  const cTotalW = 78;
  const cPriceW = 66;
  const cDescX = cQty + cQtyW;
  const cVatRight = MARGIN + CONTENT_W;
  const cTotalRight = cVatRight - cVatW;
  const cPriceRight = cTotalRight - cTotalW;
  const cDescW = cPriceRight - cPriceW - cDescX - 8;

  // Header bar (purple).
  const headRowH = 22;
  ctx.page.drawRectangle({ x: MARGIN, y: ctx.y - headRowH + 6, width: CONTENT_W, height: headRowH, color: PURPLE });
  const hY = ctx.y - 9;
  ctx.page.drawText("Quantity", { x: cQty + 8, y: hY, size: 10, font: bold, color: WHITE });
  ctx.page.drawText("Description", { x: cDescX, y: hY, size: 10, font: bold, color: WHITE });
  right(bold, ctx.page, "Price", cPriceRight, hY, 10, WHITE);
  right(bold, ctx.page, "Total", cTotalRight, hY, 10, WHITE);
  right(bold, ctx.page, "VAT", cVatRight - 6, hY, 10, WHITE);
  ctx.y -= headRowH + 4;

  for (const l of lines) {
    const descLines = wrapMulti(font, l.description, 10, cDescW);
    // First line bold (title), rest muted.
    const rowH = Math.max(descLines.length * 13 + 8, 22);
    ensure(ctx, rowH + 6);
    const rowTop = ctx.y;
    ctx.page.drawText(String(l.quantity), { x: cQty + 8, y: rowTop - 10, size: 10, font, color: INK });
    let dy = rowTop - 10;
    descLines.forEach((ln, idx) => {
      ctx.page.drawText(ln, {
        x: cDescX,
        y: dy,
        size: 10,
        font: idx === 0 ? bold : font,
        color: idx === 0 ? INK : MUTED,
      });
      dy -= 13;
    });
    right(font, ctx.page, nl(l.unitPrice), cPriceRight, rowTop - 10, 10);
    right(font, ctx.page, nl(l.lineTotal), cTotalRight, rowTop - 10, 10);
    right(font, ctx.page, l.vatLabel, cVatRight - 6, rowTop - 10, 10);
    ctx.y = rowTop - rowH;
    ctx.page.drawLine({
      start: { x: MARGIN, y: ctx.y + 4 },
      end: { x: MARGIN + CONTENT_W, y: ctx.y + 4 },
      thickness: 0.75,
      color: RULE,
    });
  }

  // ===== Totals: Subtotal / VAT (when charged) then the grand total =====
  ctx.y -= 14;
  if (input.vat && input.vat.amountCents > 0) {
    const valX = cVatRight - 6;
    const labX = valX - 110;
    const subtotalExcl = input.total - input.vat.amountCents / 100;
    const miniRow = (label: string, value: string) => {
      right(font, ctx.page, label, labX, ctx.y, 10.5, MUTED);
      right(font, ctx.page, value, valX, ctx.y, 10.5, INK);
      ctx.y -= 17;
    };
    miniRow("Subtotal (excl. VAT)", `€ ${nl(subtotalExcl)}`);
    miniRow(`VAT (${vatLabelFromBp(input.vat.rateBp)})`, `€ ${nl(input.vat.amountCents / 100)}`);
    ctx.y -= 2;
  }

  // Grand total (purple), right-aligned.
  const totalStr = `€ ${nl(input.total)}`;
  right(bold, ctx.page, totalStr, cVatRight - 6, ctx.y, 15, PURPLE);
  ctx.page.drawText("Total", {
    x: cVatRight - 6 - bold.widthOfTextAtSize(totalStr, 15) - 12 - bold.widthOfTextAtSize("Total", 15),
    y: ctx.y,
    size: 15,
    font: bold,
    color: PURPLE,
  });
  ctx.y -= 18;
  // VAT note (reverse charge / export) — printed under the total when present.
  if (input.vat?.note) {
    right(font, ctx.page, winAnsi(input.vat.note), cVatRight - 6, ctx.y, 9, MUTED);
    ctx.y -= 8;
  }
  ctx.y -= 8;

  // ===== Payment status block (spec §7) — invoices only =====
  // A quote is a proposal (no block). An invoice shows either PAID (green) or
  // the amount due + pay link / IBAN (amber). A paid doc never looks unpaid.
  if (paymentState.kind !== "proposal") {
    const paid = paymentState.kind === "paid";
    const barColor = paid ? GREEN : AMBER;
    const bg = paid ? GREEN_BG : AMBER_BG;
    const heading = paid ? "PAID" : "AMOUNT DUE";
    const headLine = paid
      ? winAnsi(`Paid on ${paymentState.paidOn} via ${paymentState.method}`)
      : winAnsi(`Due by ${paymentState.dueDate}`);
    const rightAmount = paid ? "EUR 0,00 due" : `EUR ${nl(input.total)} due`;
    const extra: string[] = [];
    if (!paid) {
      if (paymentState.payLink) extra.push(`Pay online: ${winAnsi(paymentState.payLink)}`);
      if (paymentState.iban) extra.push(`Bank transfer (IBAN): ${winAnsi(paymentState.iban)}`);
    }
    const extraLines = extra.flatMap((l) => wrapOne(font, l, 9.5, CONTENT_W - 24));
    const padY = 10;
    const bh = padY * 2 + 16 + 14 + extraLines.length * 13;
    ensure(ctx, bh + 16);
    const top = ctx.y;
    ctx.page.drawRectangle({ x: MARGIN, y: top - bh, width: CONTENT_W, height: bh, color: bg });
    ctx.page.drawRectangle({ x: MARGIN, y: top - bh, width: 3.5, height: bh, color: barColor });
    ctx.page.drawText(heading, { x: MARGIN + 12, y: top - padY - 10, size: 12, font: bold, color: barColor });
    right(bold, ctx.page, rightAmount, MARGIN + CONTENT_W - 12, top - padY - 10, 12, barColor);
    ctx.page.drawText(headLine, { x: MARGIN + 12, y: top - padY - 26, size: 10, font, color: INK });
    let yy = top - padY - 26 - 13;
    for (const ln of extraLines) {
      ctx.page.drawText(ln, { x: MARGIN + 12, y: yy, size: 9.5, font, color: MUTED });
      yy -= 13;
    }
    ctx.y = top - bh - 20;
  }

  // ===== COMMENTS + PAYMENT DETAILS boxes =====
  const infoPadY = 9;
  const infoBox = (heading: string, text: string) => {
    ctx.page.drawText(heading, { x: MARGIN, y: ctx.y, size: 8.5, font: bold, color: PURPLE });
    ctx.y -= 7;
    const bodyLines = wrapMulti(font, text, 10, CONTENT_W - 24);
    const bh = infoPadY * 2 + bodyLines.length * 14;
    ensure(ctx, bh + 16);
    const top = ctx.y;
    ctx.page.drawRectangle({ x: MARGIN, y: top - bh, width: CONTENT_W, height: bh, color: PANEL_BG });
    let yy = top - infoPadY - 10;
    for (const ln of bodyLines) {
      ctx.page.drawText(ln, { x: MARGIN + 12, y: yy, size: 10, font, color: INK });
      yy -= 14;
    }
    ctx.y = top - bh - 18;
  };
  infoBox("COMMENTS", comments);
  // On an invoice the payment-status block above already carries the payment
  // info, so the (often empty) PAYMENT DETAILS box would only push content onto
  // a second page — render it only for quotes (proposal), preserving the owner's
  // blank-panel quote layout.
  if (paymentState.kind === "proposal") infoBox("PAYMENT DETAILS", paymentDetails);

  // ===== Footer band (dark) on every page =====
  const drawFooter = (page: PDFPage, pageNo: number, pageCount: number) => {
    const fH = 56;
    page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: fH, color: FOOTER_BG });
    let fy = fH - 16;
    for (const ln of FOOTER_LINES) {
      page.drawText(ln, { x: MARGIN, y: fy, size: 8, font, color: FOOTER_FG });
      fy -= 12;
    }
    const pageLabel = `Page ${pageNo} / ${pageCount}`;
    page.drawText(pageLabel, {
      x: PAGE_W - MARGIN - font.widthOfTextAtSize(pageLabel, 8),
      y: 14,
      size: 8,
      font,
      color: FOOTER_FG,
    });
  };
  const pages = doc.getPages();
  pages.forEach((p, i) => drawFooter(p, i + 1, pages.length));

  return doc.save();
}
