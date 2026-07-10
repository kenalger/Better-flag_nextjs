/**
 * One-off: convert the local SpaceGrotesk .ttf faces in public/fonts to .woff2.
 * Run with `npx tsx scripts/convert-fonts.ts`. Idempotent — re-running just
 * overwrites the .woff2 outputs. The .woff2 files are referenced (with the
 * Webflow-CDN .ttf kept as a fallback) by the @font-face blocks in
 * public/css/better-flags.webflow.css.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import ttf2woff2 from "ttf2woff2";

const FONT_DIR = join(process.cwd(), "public", "fonts");

const FACES = [
  "SpaceGrotesk-Regular",
  "SpaceGrotesk-Light",
  "SpaceGrotesk-Medium",
  "SpaceGrotesk-SemiBold",
  "SpaceGrotesk-Bold",
  "SpaceGrotesk-VariableFont_wght",
];

for (const face of FACES) {
  const ttfPath = join(FONT_DIR, `${face}.ttf`);
  const woff2Path = join(FONT_DIR, `${face}.woff2`);
  if (!existsSync(ttfPath)) {
    console.warn(`SKIP: ${face}.ttf not found`);
    continue;
  }
  const ttf = readFileSync(ttfPath);
  const woff2 = ttf2woff2(ttf);
  writeFileSync(woff2Path, woff2);
  const pct = ((1 - woff2.length / ttf.length) * 100).toFixed(1);
  console.log(
    `${face}: ${(ttf.length / 1024).toFixed(1)} KB ttf -> ${(
      woff2.length / 1024
    ).toFixed(1)} KB woff2 (-${pct}%)`,
  );
}
