#!/usr/bin/env node
/*
 * compare.mjs — screenshot a built section and diff it against the Figma export.
 *
 *   node tools/figma-check/compare.mjs --url http://localhost:5500/pages/index.html \
 *     --selector .heroSection --ref figma/refs/heroSection-desktop.png --width 1920
 *
 * Options:
 *   --url        page to load (serve the site first: Live Server or `npx serve .`)
 *   --selector   element to capture (the section root)
 *   --ref        Figma frame exported at 1x (get_screenshot with maxDimension = frame width, 1920)
 *   --width      viewport width; defaults to the reference image width
 *   --out        output folder (default figma/diff)
 *   --threshold  per-pixel colour tolerance 0–1 (default 0.1)
 *   --wait       ms to wait after load for fonts/animations (default 800)
 *   CHROME_PATH  env var: use an installed Chrome instead of `npx playwright install chromium`
 *
 * Writes <name>-build.png, <name>-side.png (Figma | build) and <name>-diff.png,
 * and prints the height difference and mismatch %. Exits 1 if outside tolerance
 * (height ±4px, mismatch ≥ 5%).
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};

const url = opt("--url");
const selector = opt("--selector");
const refPath = opt("--ref");
const outDir = opt("--out", "figma/diff");
const threshold = parseFloat(opt("--threshold", "0.1"));
const wait = parseInt(opt("--wait", "800"), 10);

if (!url || !selector || !refPath) {
  console.error("Usage: node tools/figma-check/compare.mjs --url <page> --selector <.section> --ref <figma.png> [--width 1920]");
  process.exit(2);
}

const ref = PNG.sync.read(readFileSync(refPath));
const width = parseInt(opt("--width", String(ref.width)), 10);
const name = basename(refPath, ".png");
mkdirSync(outDir, { recursive: true });

// CHROME_PATH lets you use an installed Chrome instead of Playwright's download.
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({
  viewport: { width, height: 1000 },
  deviceScaleFactor: 1,
  reducedMotion: "reduce",
});
await page.goto(url, { waitUntil: "load" });
// Settle network (fonts, lazy images), but don't hang on a slow third party.
await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
await page.evaluate(() => document.fonts && document.fonts.ready);
await page.waitForTimeout(wait);

const el = await page.$(selector);
if (!el) {
  console.error(`Selector not found: ${selector}`);
  await browser.close();
  process.exit(2);
}
const buildBuf = await el.screenshot({ animations: "disabled" });
await browser.close();

const build = PNG.sync.read(buildBuf);
writeFileSync(join(outDir, `${name}-build.png`), buildBuf);

// Compare the overlapping area; report size differences separately.
const w = Math.min(ref.width, build.width);
const h = Math.min(ref.height, build.height);
const crop = (img) => {
  const out = new PNG({ width: w, height: h });
  PNG.bitblt(img, out, 0, 0, w, h, 0, 0);
  return out;
};
const a = crop(ref);
const b = crop(build);
const diff = new PNG({ width: w, height: h });
const mismatched = pixelmatch(a.data, b.data, diff.data, w, h, { threshold, includeAA: false });
writeFileSync(join(outDir, `${name}-diff.png`), PNG.sync.write(diff));

// Side by side: Figma on the left, build on the right.
const gap = 16;
const side = new PNG({ width: ref.width + gap + build.width, height: Math.max(ref.height, build.height) });
side.data.fill(255);
PNG.bitblt(ref, side, 0, 0, ref.width, ref.height, 0, 0);
PNG.bitblt(build, side, 0, 0, build.width, build.height, ref.width + gap, 0);
writeFileSync(join(outDir, `${name}-side.png`), PNG.sync.write(side));

const pct = (mismatched / (w * h)) * 100;
const dh = build.height - ref.height;
const dw = build.width - ref.width;
const ok = Math.abs(dh) <= 4 && Math.abs(dw) <= 4 && pct < 5;

console.log(`${name} @ ${width}px`);
console.log(`  Figma  ${ref.width} × ${ref.height}`);
console.log(`  Build  ${build.width} × ${build.height}   (height ${dh >= 0 ? "+" : ""}${dh}px, width ${dw >= 0 ? "+" : ""}${dw}px)`);
console.log(`  Pixels differing: ${pct.toFixed(2)}%`);
console.log(`  ${ok ? "PASS" : "CHECK"} — images in ${outDir}/${name}-{build,side,diff}.png`);
process.exit(ok ? 0 : 1);
