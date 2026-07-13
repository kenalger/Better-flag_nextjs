import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import type { CustomerInvoiceInput, InvoiceLine } from "./email-templates";
import {
  JOB_ORDER_LOGO_PNG_BASE64,
  JOB_ORDER_LOGO_W,
  JOB_ORDER_LOGO_H,
} from "./job-order-logo";

/**
 * Render the Customer Invoice / order confirmation as a real PDF (A4) using
 * pdf-lib — pure JS, no headless browser or native deps, so it runs in any
 * serverless runtime. Mirrors the purple "Order Summary" panel that the HTML
 * invoice email (renderCustomerInvoice) and the /checkout review page render:
 * brand-purple #5757DB card, white text, SKU chips, per-line thumbnails, the
 * subtotal / weight / shipping / total stack, and the 1% donation line.
 *
 * The brand logo at the top is embedded from a base64 PNG (job-order-logo.ts)
 * so the image renders inside the PDF without any filesystem or network
 * dependency — the same approach the Job Order PDF uses.
 *
 * Per-line product thumbnails are fetched best-effort from their (absolute)
 * URLs and embedded; any fetch/decode failure simply drops that one thumbnail.
 *
 * Returns the PDF bytes; the caller base64-encodes them into a SendGrid
 * attachment. See customer-invoice.ts.
 */

// A4 in PDF points (72 dpi).
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;

// Palette — mirrors the email's purple Order Summary panel.
const PURPLE = rgb(0.341, 0.341, 0.859); // #5757DB
const WHITE = rgb(1, 1, 1);
const INK = rgb(0.173, 0.141, 0.129); // #2c2421
const MUTED = rgb(0.357, 0.314, 0.29); // #5b504a
const RULE = rgb(0.906, 0.886, 0.855); // #e7e2da
// One legible lavender for all secondary text on the purple panel — replaces
// the three near-identical muddy tints the panel used to mix (matches the email
// invoice's ON_PURPLE #dcdbf8).
const LAVENDER = rgb(0.863, 0.859, 0.973); // #dcdbf8

type Ctx = {
  doc: PDFDocument;
  page: PDFPage;
  font: PDFFont;
  bold: PDFFont;
  oblique: PDFFont;
  mono: PDFFont;
  y: number;
};

/** Hard-break a single token by characters so it never exceeds `maxWidth`. */
function charBreak(
  font: PDFFont,
  word: string,
  size: number,
  maxWidth: number,
): string[] {
  const out: string[] = [];
  let cur = "";
  for (const ch of word) {
    const cand = cur + ch;
    if (cur && font.widthOfTextAtSize(cand, size) > maxWidth) {
      out.push(cur);
      cur = ch;
    } else {
      cur = cand;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Split `text` into lines that fit `maxWidth` at `size`, breaking on spaces. */
function wrapLines(
  font: PDFFont,
  text: string,
  size: number,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) {
      lines.push(line);
      line = "";
    }
    if (font.widthOfTextAtSize(w, size) <= maxWidth) {
      line = w;
    } else {
      const pieces = charBreak(font, w, size, maxWidth);
      lines.push(...pieces.slice(0, -1));
      line = pieces[pieces.length - 1];
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/**
 * pdf-lib's standard Helvetica is WinAnsi (CP1252) only, so characters outside
 * that set (e.g. the "≈" in the per-piece weight label) throw on draw. Map the
 * few non-CP1252 glyphs our data realistically carries to safe equivalents.
 * The "®", "×", "€", "–/—" we use are all valid WinAnsi and pass through.
 */
function winAnsi(s: string): string {
  return s
    .replace(/≈/g, "~")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .replace(/[•·]/g, "-");
}

function eur(value: number, currency = "EUR"): string {
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

/** Fetch an image URL and embed it, returning null on any failure (unreachable
 *  URL, non-PNG/JPG, CORS, etc.) so a broken thumbnail never breaks the PDF. */
async function embedRemoteImage(
  doc: PDFDocument,
  url: string | null | undefined,
): Promise<PDFImage | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    // Sniff by magic bytes — pdf-lib only embeds PNG and JPEG.
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return await doc.embedPng(bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return await doc.embedJpg(bytes);
    return null;
  } catch {
    return null;
  }
}

/** Draw an image scaled to "contain" inside a w×h box, centered. */
function drawContain(
  page: PDFPage,
  img: PDFImage,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
): void {
  const scale = Math.min(boxW / img.width, boxH / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  page.drawImage(img, {
    x: boxX + (boxW - w) / 2,
    y: boxY + (boxH - h) / 2,
    width: w,
    height: h,
  });
}

/** Add a fresh page and reset the cursor to the top margin. */
function newPage(ctx: Ctx): void {
  ctx.page = ctx.doc.addPage([PAGE_W, PAGE_H]);
  ctx.y = PAGE_H - MARGIN;
}

/** Ensure `need` vertical points are available, else start a new page. */
function ensure(ctx: Ctx, need: number): void {
  if (ctx.y - need < MARGIN) newPage(ctx);
}

const PANEL_PAD = 20;
const THUMB = 48;
const THUMB_GAP = 12;
const RIGHT_COL_W = 78;

/** Measured height of one line-item row inside the purple panel. */
function lineRowHeight(ctx: Ctx, l: InvoiceLine, textW: number): number {
  let h = 0;
  h += wrapLines(ctx.bold, l.name, 11, textW).length * 14; // name
  if (l.sku) h += 16; // sku chip
  if (l.weightEachLabel) h += 13; // weight
  for (const d of l.details) h += wrapLines(ctx.font, d, 9, textW).length * 12;
  const textH = h;
  const rowH = Math.max(textH, l.imageUrl ? THUMB : 0);
  return rowH + 20; // top/bottom padding + divider gap
}

export async function renderCustomerInvoicePdf(
  input: CustomerInvoiceInput,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const ctx: Ctx = {
    doc,
    page: doc.addPage([PAGE_W, PAGE_H]),
    font,
    bold,
    oblique,
    mono,
    y: PAGE_H - MARGIN,
  };

  const { currency } = input;
  // Sanitize every dynamic string up front (consistent measure + draw) so a
  // non-WinAnsi glyph can't crash the standard-font draw calls below.
  const lines: InvoiceLine[] = input.lines.map((l) => ({
    ...l,
    name: winAnsi(l.name),
    sku: l.sku ? winAnsi(l.sku) : l.sku,
    details: l.details.map(winAnsi),
    weightEachLabel: l.weightEachLabel ? winAnsi(l.weightEachLabel) : l.weightEachLabel,
  }));
  const shipTo = input.shipTo ? winAnsi(input.shipTo) : null;
  const shippingLabel = winAnsi(input.shippingLabel);
  const shippingValue = winAnsi(input.shippingValue);
  const cartWeightLabel = winAnsi(input.cartWeightLabel);
  const reference = winAnsi(input.reference);
  const dateIssued = winAnsi(input.dateIssued);

  const logo = await doc.embedPng(JOB_ORDER_LOGO_PNG_BASE64);
  // Fetch all line thumbnails up front (parallel) so layout can measure them.
  const thumbs = await Promise.all(
    lines.map((l) => embedRemoteImage(doc, l.imageUrl)),
  );

  // ----- Brand header band (purple) -----
  const headerH = 74;
  ctx.page.drawRectangle({
    x: MARGIN,
    y: ctx.y - headerH,
    width: CONTENT_W,
    height: headerH,
    color: PURPLE,
  });
  const hTop = ctx.y;
  ctx.page.drawText("Better Flags", {
    x: MARGIN + 20,
    y: hTop - 30,
    size: 20,
    font: bold,
    color: WHITE,
  });
  const bfW = bold.widthOfTextAtSize("Better Flags", 20);
  ctx.page.drawText("| CiCLO Flags", {
    x: MARGIN + 20 + bfW + 8,
    y: hTop - 29,
    size: 13,
    font,
    color: LAVENDER,
  });
  ctx.page.drawText("ORDER CONFIRMATION & INVOICE", {
    x: MARGIN + 20,
    y: hTop - 50,
    size: 9,
    font,
    color: LAVENDER,
  });
  // White logo (base64 PNG) reads directly on the purple band — no tile.
  const logoH = 34;
  const logoW = (JOB_ORDER_LOGO_W / JOB_ORDER_LOGO_H) * logoH;
  ctx.page.drawImage(logo, {
    x: MARGIN + CONTENT_W - 20 - logoW,
    y: hTop - 22 - logoH / 2,
    width: logoW,
    height: logoH,
  });
  ctx.y = hTop - headerH - 26;

  // ----- Intro -----
  ctx.page.drawText("Thanks for your order!", {
    x: MARGIN,
    y: ctx.y - 16,
    size: 16,
    font: bold,
    color: INK,
  });
  ctx.y -= 30;
  const greeting = input.customerName
    ? winAnsi(
        `Hi ${input.customerName.split(" ")[0]}, we've received your order and it's now being processed. Here's a summary of what you purchased.`,
      )
    : "We've received your order and it's now being processed. Here's a summary of what you purchased.";
  for (const ln of wrapLines(font, greeting, 10.5, CONTENT_W)) {
    ctx.page.drawText(ln, { x: MARGIN, y: ctx.y - 10.5, size: 10.5, font, color: MUTED });
    ctx.y -= 15;
  }
  ctx.y -= 10;

  // ----- Meta (reference + date) -----
  const metaRow = (label: string, value: string, valueFont: PDFFont) => {
    ctx.page.drawText(label, { x: MARGIN, y: ctx.y - 9, size: 9, font, color: MUTED });
    ctx.page.drawText(value, {
      x: MARGIN + 110,
      y: ctx.y - 9,
      size: 10,
      font: valueFont,
      color: INK,
    });
    ctx.y -= 16;
  };
  metaRow("Order reference", reference, mono);
  metaRow("Date", dateIssued, font);
  if (input.estimatedDelivery) {
    metaRow("Estimated delivery", winAnsi(input.estimatedDelivery), bold);
  }

  // ----- Ship to -----
  if (shipTo) {
    ctx.y -= 6;
    ctx.page.drawText("SHIP TO", { x: MARGIN, y: ctx.y - 9, size: 8.5, font: bold, color: MUTED });
    ctx.y -= 15;
    for (const ln of shipTo.split("\n")) {
      ctx.page.drawText(ln, { x: MARGIN, y: ctx.y - 9, size: 10, font, color: INK });
      ctx.y -= 14;
    }
  }
  ctx.y -= 14;

  // ----- Purple Order Summary panel -----
  const innerW = CONTENT_W - PANEL_PAD * 2;
  const textW = innerW - (THUMB + THUMB_GAP) - RIGHT_COL_W;
  const totalQty = lines.reduce((n, l) => n + l.quantity, 0);

  // Measure the panel height so we can draw the background first.
  let bodyH = 0;
  bodyH += 26; // "Order Summary" heading row
  for (const l of lines) bodyH += lineRowHeight(ctx, l, textW);
  bodyH += 4; // gap before totals
  // subtotal + weight + shipping (3×20) + divider (6) + total (20) + "excl. VAT" (22)
  bodyH += 108;
  if (input.orderFee) bodyH += 20; // extra "Custom costs" summary row
  bodyH += 28; // donation line
  const panelH = bodyH + PANEL_PAD * 2;

  // Keep the whole panel on one page when it fits the remaining space; if the
  // cart is very large it can exceed a page (same "no internal scroll" caveat
  // as the on-site summary) — acceptable for typical orders.
  ensure(ctx, Math.min(panelH, PAGE_H - MARGIN * 2));
  const panelTop = ctx.y;
  ctx.page.drawRectangle({
    x: MARGIN,
    y: panelTop - panelH,
    width: CONTENT_W,
    height: panelH,
    color: PURPLE,
  });

  let y = panelTop - PANEL_PAD;
  const leftX = MARGIN + PANEL_PAD;
  const rightEdge = MARGIN + CONTENT_W - PANEL_PAD;

  // Heading + item count
  ctx.page.drawText("Order Summary", { x: leftX, y: y - 16, size: 15, font: bold, color: WHITE });
  const countLabel = `${totalQty} ${totalQty === 1 ? "item" : "items"}`;
  ctx.page.drawText(countLabel, {
    x: rightEdge - font.widthOfTextAtSize(countLabel, 10),
    y: y - 13,
    size: 10,
    font,
    color: LAVENDER,
  });
  y -= 26;

  // Line rows
  lines.forEach((l, i) => {
    const rowH = lineRowHeight(ctx, l, textW);
    const rowTop = y;
    const thumb = thumbs[i];
    const hasThumb = !!l.imageUrl;
    const tx = hasThumb ? leftX + THUMB + THUMB_GAP : leftX;
    const colW = hasThumb ? textW : innerW - RIGHT_COL_W;

    if (hasThumb) {
      // White rounded-ish tile (plain rect — pdf-lib has no border radius).
      ctx.page.drawRectangle({
        x: leftX,
        y: rowTop - THUMB,
        width: THUMB,
        height: THUMB,
        color: WHITE,
      });
      if (thumb) drawContain(ctx.page, thumb, leftX + 3, rowTop - THUMB + 3, THUMB - 6, THUMB - 6);
    }

    let ty = rowTop;
    // Name (+ optional CUSTOM badge)
    let nameX = tx;
    if (l.isCustom) {
      const badge = "CUSTOM";
      const bw = bold.widthOfTextAtSize(badge, 7) + 10;
      ctx.page.drawRectangle({ x: tx, y: ty - 12, width: bw, height: 12, color: WHITE });
      ctx.page.drawText(badge, { x: tx + 5, y: ty - 9.5, size: 7, font: bold, color: PURPLE });
      nameX = tx + bw + 6;
    }
    const nameLines = wrapLines(bold, l.name, 11, colW - (nameX - tx));
    nameLines.forEach((ln, idx) => {
      ctx.page.drawText(ln, {
        x: idx === 0 ? nameX : tx,
        y: ty - 10,
        size: 11,
        font: bold,
        color: WHITE,
      });
      ty -= 14;
    });
    // SKU chip
    if (l.sku) {
      const chipW = mono.widthOfTextAtSize(l.sku, 8) + 12;
      ctx.page.drawRectangle({
        x: tx,
        y: ty - 13,
        width: chipW,
        height: 13,
        color: WHITE,
        opacity: 0.14,
      });
      ctx.page.drawText(l.sku, { x: tx + 6, y: ty - 10, size: 8, font: mono, color: LAVENDER });
      ty -= 16;
    }
    // Weight
    if (l.weightEachLabel) {
      ctx.page.drawText(l.weightEachLabel, { x: tx, y: ty - 9, size: 8.5, font, color: LAVENDER });
      ty -= 13;
    }
    // Details
    for (const d of l.details) {
      for (const ln of wrapLines(font, d, 9, colW)) {
        ctx.page.drawText(ln, { x: tx, y: ty - 9, size: 9, font, color: LAVENDER });
        ty -= 12;
      }
    }

    // Right column: qty + line total
    const qtyLabel = `${l.quantity}×`;
    ctx.page.drawText(qtyLabel, {
      x: rightEdge - font.widthOfTextAtSize(qtyLabel, 9),
      y: rowTop - 10,
      size: 9,
      font,
      color: LAVENDER,
    });
    const priceLabel = eur(l.lineTotal, currency);
    ctx.page.drawText(priceLabel, {
      x: rightEdge - bold.widthOfTextAtSize(priceLabel, 11),
      y: rowTop - 24,
      size: 11,
      font: bold,
      color: WHITE,
    });

    y = rowTop - rowH;
    // Divider
    ctx.page.drawLine({
      start: { x: leftX, y: y + 8 },
      end: { x: rightEdge, y: y + 8 },
      thickness: 0.75,
      color: WHITE,
      opacity: 0.18,
    });
  });

  // ----- Totals -----
  y -= 4;
  const sumRow = (label: string, value: string, strong = false) => {
    const size = strong ? 13 : 10.5;
    ctx.page.drawText(label, {
      x: leftX,
      y: y - size,
      size,
      font: strong ? bold : font,
      color: strong ? WHITE : LAVENDER,
    });
    ctx.page.drawText(value, {
      x: rightEdge - (strong ? bold : font).widthOfTextAtSize(value, size),
      y: y - size,
      size,
      font: strong ? bold : font,
      color: WHITE,
    });
    y -= 20;
  };
  sumRow("Items subtotal", eur(input.itemsSubtotal, currency));
  if (input.orderFee) sumRow("Custom costs", eur(input.orderFee, currency));
  sumRow("Cart weight", cartWeightLabel);
  sumRow(shippingLabel, shippingValue);
  ctx.page.drawLine({
    start: { x: leftX, y: y + 6 },
    end: { x: rightEdge, y: y + 6 },
    thickness: 0.75,
    color: WHITE,
    opacity: 0.25,
  });
  y -= 6;
  sumRow("Total", eur(input.total, currency), true);
  ctx.page.drawText("excl. VAT", { x: rightEdge - font.widthOfTextAtSize("excl. VAT", 9), y: y - 9, size: 9, font, color: LAVENDER });
  y -= 22;

  // ----- 1% donation line (centered) -----
  const donation = winAnsi(
    `We donate 1% of every order — ${eur(input.total * 0.01, currency)} — to the planet.`,
  );
  ctx.page.drawText(donation, {
    x: leftX + (innerW - oblique.widthOfTextAtSize(donation, 11)) / 2,
    y: y - 11,
    size: 11,
    font: oblique,
    color: WHITE,
  });

  ctx.y = panelTop - panelH;

  // ----- Receipt torn-ticket bottom edge -----
  // White teeth bite UP into the purple panel's bottom strip, leaving purple
  // teeth pointing down — echoing the on-site /checkout panel's clip-path.
  // Geometry matches the site exactly: 22 teeth across the panel, 10px depth.
  const ZIGZAG_TEETH = 22;
  const ZIGZAG_DEPTH = 10;
  const toothW = CONTENT_W / ZIGZAG_TEETH;
  let zig = "";
  for (let i = 0; i < ZIGZAG_TEETH; i++) {
    const x0 = i * toothW;
    // SVG y grows downward from ctx.y, so -depth lifts the apex UP into the panel.
    zig += `M ${x0} 0 L ${x0 + toothW / 2} ${-ZIGZAG_DEPTH} L ${x0 + toothW} 0 Z `;
  }
  ctx.page.drawSvgPath(zig, { x: MARGIN, y: ctx.y, color: WHITE, borderWidth: 0 });
  ctx.y -= 26;

  // ----- Footer -----
  ensure(ctx, 40);
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y },
    end: { x: MARGIN + CONTENT_W, y: ctx.y },
    thickness: 0.75,
    color: RULE,
  });
  ctx.y -= 16;
  const foot1 = "Questions about your order? Just reply to your confirmation email and our team will help.";
  for (const ln of wrapLines(font, foot1, 9, CONTENT_W)) {
    ctx.page.drawText(ln, { x: MARGIN, y: ctx.y, size: 9, font, color: MUTED });
    ctx.y -= 13;
  }
  ctx.y -= 4;
  ctx.page.drawText(
    "Better Flags · Ronde Tocht 11, 1507CC Zaandam · contact@betterflags.eu",
    { x: MARGIN, y: ctx.y, size: 8.5, font, color: MUTED },
  );

  return doc.save();
}
