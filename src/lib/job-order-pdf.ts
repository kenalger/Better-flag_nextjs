import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import type { JobOrderInput } from "./email-templates";
import {
  JOB_ORDER_LOGO_PNG_BASE64,
  JOB_ORDER_LOGO_W,
  JOB_ORDER_LOGO_H,
} from "./job-order-logo";

/**
 * Render a Job Order as a real PDF (A4) using pdf-lib — pure JS, no headless
 * browser or native deps, so it runs in any Node serverless runtime. Mirrors
 * the field set of the HTML Job Order email (see renderJobOrder) so production
 * gets one authoritative printable document attached to the notification.
 *
 * Layout reference: Better_Flags_Job_Order_V3.pdf. Finishing has its own
 * column (split out of Description) and is tagged "Finishing" — never "Config".
 *
 * Returns the PDF bytes; the caller base64-encodes them into a SendGrid
 * attachment. See skills/jobOrderEmail.md.
 */

// A4 in PDF points (72 dpi).
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;

// Brand palette (matches EMAIL_PALETTE where it counts).
const INK = rgb(0.173, 0.141, 0.129); // #2c2421
const MUTED = rgb(0.357, 0.314, 0.29); // #5b504a
const RULE = rgb(0.906, 0.886, 0.855); // #e7e2da
const HEADER_BG = rgb(0.173, 0.227, 0.322); // #2c3a52 (table header / brand rule)
const ACCENT = rgb(0.894, 0.475, 0.267); // #e47944 (brand orange)
const PANEL_BG = rgb(0.976, 0.969, 0.957); // #f9f7f4 (details card)
const ZEBRA = rgb(0.984, 0.98, 0.973); // #fbfaf8 (alt table row)
const WARN_BG = rgb(1, 0.957, 0.898); // #FFF4E5
const WARN_BORDER = rgb(0.965, 0.788, 0.478); // #F6C97A
const WARN_INK = rgb(0.478, 0.29, 0); // #7a4a00
const WHITE = rgb(1, 1, 1);

type RGB = ReturnType<typeof rgb>;

type Ctx = {
  doc: PDFDocument;
  page: PDFPage;
  font: PDFFont;
  bold: PDFFont;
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

/**
 * Break an over-wide token, preferring hyphen boundaries (so catalog SKUs like
 * `BEACH-EXP-SQ-L` split as `BEACH-EXP-` / `SQ-L`), falling back to per-char.
 */
function breakLongWord(
  font: PDFFont,
  word: string,
  size: number,
  maxWidth: number,
): string[] {
  if (font.widthOfTextAtSize(word, size) <= maxWidth) return [word];
  if (!word.includes("-")) return charBreak(font, word, size, maxWidth);
  const segs = word.split("-");
  const pieces: string[] = [];
  let cur = "";
  segs.forEach((seg, i) => {
    const piece = i < segs.length - 1 ? `${seg}-` : seg;
    const cand = cur + piece;
    if (cur && font.widthOfTextAtSize(cand, size) > maxWidth) {
      pieces.push(cur);
      cur = piece;
    } else {
      cur = cand;
    }
  });
  if (cur) pieces.push(cur);
  return pieces.flatMap((p) =>
    font.widthOfTextAtSize(p, size) <= maxWidth
      ? [p]
      : charBreak(font, p, size, maxWidth),
  );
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
      const pieces = breakLongWord(font, w, size, maxWidth);
      lines.push(...pieces.slice(0, -1));
      line = pieces[pieces.length - 1];
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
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

/** Draw wrapped text at the cursor, advancing y. Returns the height used. */
function drawText(
  ctx: Ctx,
  text: string,
  opts: {
    x?: number;
    size?: number;
    font?: PDFFont;
    color?: RGB;
    maxWidth?: number;
    lineGap?: number;
  } = {},
): number {
  const size = opts.size ?? 10;
  const font = opts.font ?? ctx.font;
  const color = opts.color ?? INK;
  const x = opts.x ?? MARGIN;
  const maxWidth = opts.maxWidth ?? CONTENT_W;
  const lineGap = opts.lineGap ?? 3;
  const lineH = size + lineGap;
  const lines = wrapLines(font, text, size, maxWidth);
  for (const ln of lines) {
    ensure(ctx, lineH);
    ctx.page.drawText(ln, { x, y: ctx.y - size, size, font, color });
    ctx.y -= lineH;
  }
  return lines.length * lineH;
}

/** One rendered text line inside a table cell. */
type CellLine = { text: string; font: PDFFont; color: RGB; size: number; h: number };

/**
 * Build the Finishing-column lines. The source string is " · "-joined parts
 * like "Finishing: Flag Only · Accessories: Stand ×5"; each part renders as a
 * bold label over its wrapped value, with a small gap between parts.
 */
function finishingLines(
  font: PDFFont,
  bold: PDFFont,
  text: string,
  maxWidth: number,
): CellLine[] {
  const size = 8.5;
  if (!text.trim())
    return [{ text: "—", font, color: MUTED, size, h: 12 }];
  const out: CellLine[] = [];
  text.split(" · ").forEach((part, i) => {
    if (i > 0) out.push({ text: "", font, color: MUTED, size: 0, h: 5 });
    const ci = part.indexOf(":");
    if (ci > -1) {
      out.push({
        text: part.slice(0, ci).trim(),
        font: bold,
        color: INK,
        size,
        h: 12,
      });
      for (const ln of wrapLines(font, part.slice(ci + 1).trim(), size, maxWidth))
        out.push({ text: ln, font, color: MUTED, size, h: 12 });
    } else {
      for (const ln of wrapLines(font, part, size, maxWidth))
        out.push({ text: ln, font, color: MUTED, size, h: 12 });
    }
  });
  return out;
}

/** Turn a plain string into uniform cell lines. */
function plainLines(
  font: PDFFont,
  text: string,
  maxWidth: number,
  color: RGB,
): CellLine[] {
  const size = 8.5;
  return wrapLines(font, text, size, maxWidth).map((ln) => ({
    text: ln,
    font,
    color,
    size,
    h: 12,
  }));
}

export async function renderJobOrderPdf(
  input: JobOrderInput,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ctx: Ctx = {
    doc,
    page: doc.addPage([PAGE_W, PAGE_H]),
    font,
    bold,
    y: PAGE_H - MARGIN,
  };

  // ----- Masthead -----
  ctx.page.drawText("JOB ORDER", {
    x: MARGIN,
    y: ctx.y - 24,
    size: 24,
    font: bold,
    color: INK,
  });
  // Brand logo, right-aligned in the masthead. The PNG is navy art on a
  // transparent background (recolored from the white source — see
  // job-order-logo.ts), so it reads on the white page with no backing.
  const logo = await doc.embedPng(JOB_ORDER_LOGO_PNG_BASE64);
  const logoH = 34;
  const logoW = (JOB_ORDER_LOGO_W / JOB_ORDER_LOGO_H) * logoH;
  const logoX = MARGIN + CONTENT_W - logoW;
  ctx.page.drawImage(logo, {
    x: logoX,
    y: ctx.y - logoH,
    width: logoW,
    height: logoH,
  });
  ctx.y -= 32;
  drawText(ctx, 'Better Flags · "Flags that leave no trace"', {
    color: MUTED,
    size: 9.5,
  });
  ctx.y -= 3;
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y },
    end: { x: MARGIN + CONTENT_W, y: ctx.y },
    thickness: 2,
    color: HEADER_BG,
  });
  ctx.y -= 15;
  drawText(ctx, "Production assignment — Better Flags.", {
    color: MUTED,
    size: 9.5,
  });
  ctx.y -= 12;

  // ----- Details card (two columns inside a soft panel) -----
  const cardPad = 16;
  const colGap = 28;
  const innerW = CONTENT_W - cardPad * 2;
  const colW = (innerW - colGap) / 2;
  const labelW = 92;
  const leftX = MARGIN + cardPad;
  const rightX = MARGIN + cardPad + colW + colGap;

  const leftRows: [string, string][] = [
    ["PO Number", input.poNumber],
    ["Date Issued", input.dateIssued],
    ["Target Delivery", input.targetDelivery],
    ["Production Route", input.productionRoute],
    ["Shipping Terms", input.shippingTerms],
  ];
  // Only render rows we actually have — checkout doesn't collect a company,
  // and phone is absent on Stripe-less dev orders, so blank rows are dropped
  // instead of printing a row of "—".
  const rightRows: [string, string][] = (
    [
      ["Ship To", input.shipTo.name],
      ["Company", input.shipTo.company],
      ["Address", input.shipTo.address],
      ["Contact No.", input.shipTo.phone],
      ["Email", input.shipTo.email],
    ] as [string, string][]
  ).filter(([, v]) => v && v.trim());

  const sectionHeight = (rows: [string, string][]): number => {
    let h = 26; // title + rule
    for (const [, v] of rows) {
      const lines = wrapLines(font, v || "—", 9, colW - labelW);
      h += Math.max(15, lines.length * 12 + 3);
    }
    return h;
  };

  const drawSection = (
    x: number,
    top: number,
    title: string,
    rows: [string, string][],
  ) => {
    ctx.page.drawText(title, {
      x,
      y: top - 11,
      size: 10.5,
      font: bold,
      color: INK,
    });
    ctx.page.drawLine({
      start: { x, y: top - 17 },
      end: { x: x + colW, y: top - 17 },
      thickness: 1,
      color: RULE,
    });
    let y = top - 26;
    for (const [k, v] of rows) {
      const lines = wrapLines(font, v || "—", 9, colW - labelW);
      ctx.page.drawText(k, { x, y: y - 9, size: 8.5, font: bold, color: MUTED });
      lines.forEach((ln, i) =>
        ctx.page.drawText(ln, {
          x: x + labelW,
          y: y - 9 - i * 12,
          size: 9,
          font,
          color: INK,
        }),
      );
      y -= Math.max(15, lines.length * 12 + 3);
    }
  };

  const boxH =
    cardPad * 2 + Math.max(sectionHeight(leftRows), sectionHeight(rightRows));
  ensure(ctx, boxH + 10);
  const boxTop = ctx.y;
  ctx.page.drawRectangle({
    x: MARGIN,
    y: boxTop - boxH,
    width: CONTENT_W,
    height: boxH,
    color: PANEL_BG,
    borderColor: RULE,
    borderWidth: 1,
  });
  drawSection(leftX, boxTop - cardPad, "Production Details", leftRows);
  drawSection(rightX, boxTop - cardPad, "Shipping & Contact Info", rightRows);
  ctx.y = boxTop - boxH - 24;

  // ----- Line items table -----
  drawText(ctx, "Line Items", { font: bold, size: 12 });
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y + 1 },
    end: { x: MARGIN + 64, y: ctx.y + 1 },
    thickness: 2,
    color: ACCENT,
  });
  ctx.y -= 8;

  // Columns: SKU | Description | Finishing | Dimensions | QTY | Print File
  const cols = [
    { key: "sku", label: "SKU", w: 72 },
    { key: "desc", label: "DESCRIPTION", w: 92 },
    { key: "fin", label: "FINISHING", w: 132 },
    { key: "dim", label: "DIMENSIONS", w: 54 },
    { key: "qty", label: "QTY", w: 28 },
    { key: "file", label: "PRINT FILE", w: CONTENT_W - 72 - 92 - 132 - 54 - 28 },
  ] as const;
  const PAD = 7;
  const colX = (i: number) =>
    MARGIN + cols.slice(0, i).reduce((s, c) => s + c.w, 0);

  const drawHeader = () => {
    const headH = 22;
    ensure(ctx, headH + 30);
    ctx.page.drawRectangle({
      x: MARGIN,
      y: ctx.y - headH,
      width: CONTENT_W,
      height: headH,
      color: HEADER_BG,
    });
    cols.forEach((c, i) => {
      ctx.page.drawText(c.label, {
        x: colX(i) + PAD,
        y: ctx.y - 14.5,
        size: 8,
        font: bold,
        color: WHITE,
      });
    });
    ctx.y -= headH;
  };
  drawHeader();

  input.lines.forEach((l, rowIdx) => {
    const fileText = l.designUrl
      ? l.designFilename ?? "View file"
      : "no file attached";
    const cells: Record<string, CellLine[]> = {
      sku: plainLines(bold, l.sku || "—", cols[0].w - PAD * 2, INK),
      desc: plainLines(font, l.flagName, cols[1].w - PAD * 2, INK),
      fin: finishingLines(font, bold, l.finishing, cols[2].w - PAD * 2),
      dim: plainLines(font, l.dimensions || "—", cols[3].w - PAD * 2, INK),
      qty: [
        { text: `×${l.quantity}`, font: bold, color: INK, size: 9, h: 12 },
      ],
      file: plainLines(
        font,
        fileText,
        cols[5].w - PAD * 2,
        l.designUrl ? ACCENT : MUTED,
      ),
    };

    const contentH = Math.max(
      ...cols.map((c) =>
        cells[c.key].reduce((s, ln) => s + ln.h, 0),
      ),
    );
    const rowH = contentH + 14;
    ensure(ctx, rowH);
    const top = ctx.y;

    if (rowIdx % 2 === 1) {
      ctx.page.drawRectangle({
        x: MARGIN,
        y: top - rowH,
        width: CONTENT_W,
        height: rowH,
        color: ZEBRA,
      });
    }

    cols.forEach((c, i) => {
      let yy = top - 7;
      for (const ln of cells[c.key]) {
        if (ln.text)
          ctx.page.drawText(ln.text, {
            x: colX(i) + PAD,
            y: yy - ln.size,
            size: ln.size,
            font: ln.font,
            color: ln.color,
          });
        yy -= ln.h;
      }
    });

    ctx.y = top - rowH;
    ctx.page.drawLine({
      start: { x: MARGIN, y: ctx.y },
      end: { x: MARGIN + CONTENT_W, y: ctx.y },
      thickness: 0.75,
      color: RULE,
    });
  });
  ctx.y -= 22;

  // ----- Production notes (amber panel with accent bar) -----
  if (input.notes.length) {
    const pad = 14;
    const barW = 4;
    const innerNoteW = CONTENT_W - pad * 2 - barW;
    let bodyH = 24; // title
    const noteSets = input.notes.map((n) =>
      wrapLines(font, `•  ${n}`, 9.5, innerNoteW),
    );
    for (const set of noteSets) bodyH += set.length * 14;
    const boxNoteH = bodyH + pad * 2 - 4;
    ensure(ctx, boxNoteH);
    const top = ctx.y;
    ctx.page.drawRectangle({
      x: MARGIN,
      y: top - boxNoteH,
      width: CONTENT_W,
      height: boxNoteH,
      color: WARN_BG,
      borderColor: WARN_BORDER,
      borderWidth: 1,
    });
    ctx.page.drawRectangle({
      x: MARGIN,
      y: top - boxNoteH,
      width: barW,
      height: boxNoteH,
      color: ACCENT,
    });
    let yy = top - pad;
    ctx.page.drawText("Important Production Notes", {
      x: MARGIN + pad + barW,
      y: yy - 11,
      size: 11,
      font: bold,
      color: WARN_INK,
    });
    yy -= 24;
    noteSets.forEach((set) => {
      set.forEach((ln) => {
        ctx.page.drawText(ln, {
          x: MARGIN + pad + barW,
          y: yy - 9.5,
          size: 9.5,
          font,
          color: WARN_INK,
        });
        yy -= 14;
      });
    });
    ctx.y = top - boxNoteH - 20;
  }

  // ----- Footer -----
  ensure(ctx, 40);
  ctx.page.drawLine({
    start: { x: MARGIN, y: ctx.y },
    end: { x: MARGIN + CONTENT_W, y: ctx.y },
    thickness: 0.75,
    color: RULE,
  });
  ctx.y -= 14;
  const footer1 = `Job Order Generated by Better Flags System · ${input.dateIssued}`;
  const footer2 =
    "Better Flags · Ronde Tocht 11, 1507CC Zaandam · contact@betterflags.eu";
  ctx.page.drawText(footer1, {
    x: MARGIN + (CONTENT_W - font.widthOfTextAtSize(footer1, 8.5)) / 2,
    y: ctx.y,
    size: 8.5,
    font,
    color: MUTED,
  });
  ctx.y -= 13;
  ctx.page.drawText(footer2, {
    x: MARGIN + (CONTENT_W - font.widthOfTextAtSize(footer2, 8.5)) / 2,
    y: ctx.y,
    size: 8.5,
    font,
    color: MUTED,
  });

  return doc.save();
}
