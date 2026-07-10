/**
 * One-off, in-place near-lossless recompression of `public/images`.
 *
 * Rationale: the folder ships ~24 MB of raw PNG/JPEG exported from Webflow,
 * many single files 0.5–2.6 MB. Most raw `<img>` tags on the site are NOT
 * `next/image`, so those bytes are served as-is. This pass recompresses the
 * heavy files in place (same filename, same pixel dimensions) so every tag
 * gets lighter for free, with near-lossless quality settings.
 *
 * Reversible: originals are committed in git, so `git checkout -- public/images`
 * restores them if any result looks degraded. Run manually:
 *   npx tsx scripts/optimize-images.ts
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const IMAGES_DIR = path.join(process.cwd(), "public", "images");
// Only touch files above this size — tiny icons/SVGs aren't worth reprocessing
// and re-encoding them risks inflating them past the original.
const MIN_BYTES = 150 * 1024;

const fmt = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

async function walk(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((e) => {
      const full = path.join(dir, e.name);
      return e.isDirectory() ? walk(full) : Promise.resolve([full]);
    }),
  );
  return files.flat();
}

async function main() {
  const all = await walk(IMAGES_DIR);
  let beforeTotal = 0;
  let afterTotal = 0;
  let touched = 0;
  let skippedSmall = 0;
  let skippedNoGain = 0;

  for (const file of all) {
    const ext = path.extname(file).toLowerCase();
    if (![".png", ".jpg", ".jpeg"].includes(ext)) continue;

    const original = await fs.readFile(file);
    beforeTotal += original.length;

    if (original.length < MIN_BYTES) {
      skippedSmall += 1;
      afterTotal += original.length;
      continue;
    }

    // Preserve pixel dimensions; only re-encode. Near-lossless settings:
    //  · PNG → high-quality palette quantization (the lever that produced the
    //    ~46% saving) with max effort + full zlib compression.
    //  · JPEG → mozjpeg at q82 (visually transparent for photographic content).
    const pipeline = sharp(original, { failOn: "none" });
    let out: Buffer;
    if (ext === ".png") {
      out = await pipeline
        .png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 })
        .toBuffer();
    } else {
      out = await pipeline.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    }

    // Never overwrite with a larger file (some already-optimized assets can
    // grow on re-encode). Keep the smaller of the two.
    if (out.length < original.length) {
      await fs.writeFile(file, out);
      afterTotal += out.length;
      touched += 1;
      const rel = path.relative(process.cwd(), file);
      console.log(
        `  ${rel}: ${fmt(original.length)} → ${fmt(out.length)} ` +
          `(-${(100 * (1 - out.length / original.length)).toFixed(0)}%)`,
      );
    } else {
      afterTotal += original.length;
      skippedNoGain += 1;
    }
  }

  console.log(
    `\nRecompressed ${touched} file(s); skipped ${skippedSmall} small, ` +
      `${skippedNoGain} no-gain.`,
  );
  console.log(
    `public/images total: ${fmt(beforeTotal)} → ${fmt(afterTotal)} ` +
      `(saved ${fmt(beforeTotal - afterTotal)}).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
