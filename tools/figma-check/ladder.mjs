#!/usr/bin/env node
/*
 * ladder.mjs — turn Figma desktop/mobile values into a breakpoint ladder.
 *
 *   node tools/figma-check/ladder.mjs figma/heroSection.values.json [--config ladder.json] [--out file.css]
 *
 * Values file shape (Figma px, exactly as the connector returned them):
 *   {
 *     ".heroTitle": {
 *       "font-size":  ["72px", "36px"],          // [desktop, mobile]
 *       "padding":    ["96px 80px", "48px 20px", "64px 40px"],  // optional 3rd = tablet
 *       "font-weight": "700"                       // single value = same everywhere
 *     }
 *   }
 *
 * Rule (D = desktop, M = mobile, T = tablet):
 *   base, 1600 → D
 *   1024       → 40% of the way D→M   (or 50% D→T when T given)
 *   768        → 70% of the way D→M   (or T)
 *   480        → M
 *   420 / 380  → M, font sizes × 0.96 / × 0.92
 * A breakpoint is omitted when nothing changes from the one above it.
 *
 * Conversion: px → rem (÷16). Spacing rounds to 0.125rem, font-size to 0.0625rem,
 * letter-spacing to 0.001rem. px values of 2 or less stay px (hairlines).
 * line-height in px becomes a unitless ratio, and letter-spacing in px becomes
 * em, of the font-size when the same selector has one. Values that can't be interpolated (keywords,
 * font-weight, colours) switch from D to M at 768 and are flagged on stderr.
 */

import { readFileSync, writeFileSync } from "node:fs";

const DEFAULT_CONFIG = {
  steps: [
    { bp: 1600, t: 0 },
    { bp: 1024, t: 0.4 },
    { bp: 768, t: 0.7 },
    { bp: 480, t: 1 },
    { bp: 420, t: 1, type: 0.96 },
    { bp: 380, t: 1, type: 0.92 },
  ],
  // When a tablet value exists: how far from D toward T at these breakpoints.
  tabletSteps: { 1024: 0.5, 768: 1 },
  // Non-interpolable values switch to mobile at this breakpoint.
  switchAt: 768,
};

const BOX_PROPS = new Set(["padding", "margin", "inset", "border-radius", "scroll-padding"]);
const DISCRETE_PROPS = new Set(["font-weight", "z-index", "order", "flex-grow", "flex-shrink", "grid-column", "grid-row", "font-family", "display", "flex-direction", "text-align", "position"]);

// ---------- args ----------
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : args.splice(i, 2)[1];
};
const configPath = flag("--config");
const outPath = flag("--out");
const inputPath = args[0];
if (!inputPath) {
  console.error("Usage: node tools/figma-check/ladder.mjs <values.json> [--config ladder.json] [--out file.css]");
  process.exit(1);
}
const config = configPath
  ? { ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(configPath, "utf8")) }
  : DEFAULT_CONFIG;
const spec = JSON.parse(readFileSync(inputPath, "utf8"));

// ---------- value parsing ----------
const TOKEN = /^(-?\d*\.?\d+)(px|rem|em|%|vw|vh)?$/;

function tokens(value) {
  return String(value).trim().split(/\s+/);
}

function parseToken(tok) {
  const m = TOKEN.exec(tok);
  if (!m) return null;
  return { n: parseFloat(m[1]), unit: m[2] || "" };
}

function expandBox(list) {
  const [a, b = a, c = a, d = b] = list;
  return [a, b, c, d];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function roundTo(n, step) {
  return Math.round(n / step) * step;
}

function fmt(n) {
  const s = (Math.round(n * 10000) / 10000).toString();
  return s === "-0" ? "0" : s;
}

function emit(num, unit, prop) {
  if (num === 0) return "0";
  if (unit === "px") {
    if (Math.abs(num) <= 2 && prop !== "letter-spacing") return fmt(Math.round(num)) + "px";
    const rem = num / 16;
    const step = prop === "font-size" ? 0.0625 : prop === "letter-spacing" ? 0.001 : 0.125;
    const r = roundTo(rem, step);
    return r === 0 ? "0" : fmt(r) + "rem";
  }
  if (unit === "") return fmt(Math.round(num * 100) / 100);
  if (unit === "%") return fmt(Math.round(num * 100) / 100) + "%";
  return fmt(Math.round(num * 1000) / 1000) + unit;
}

// Returns an array of CSS strings, one per step (index 0 = base).
const warnings = [];
function ladderFor(selector, prop, raw, fontSizes) {
  const isArray = Array.isArray(raw);
  const D = isArray ? raw[0] : raw;
  const M = isArray ? raw[1] ?? raw[0] : raw;
  const T = isArray ? raw[2] : undefined;

  let dt = tokens(D);
  let mt = tokens(M);
  let tt = T !== undefined ? tokens(T) : null;

  if (BOX_PROPS.has(prop)) {
    if (dt.length !== mt.length || (tt && tt.length !== dt.length)) {
      dt = expandBox(dt);
      mt = expandBox(mt);
      if (tt) tt = expandBox(tt);
    }
  }

  const parsedD = dt.map(parseToken);
  const parsedM = mt.map(parseToken);
  const parsedT = tt ? tt.map(parseToken) : null;

  const interpolable =
    !DISCRETE_PROPS.has(prop) &&
    dt.length === mt.length &&
    (!tt || tt.length === dt.length) &&
    parsedD.every(Boolean) &&
    parsedM.every(Boolean) &&
    (!parsedT || parsedT.every(Boolean)) &&
    parsedD.every((p, i) => p.unit === parsedM[i].unit && (!parsedT || p.unit === parsedT[i].unit));

  const valueAt = (step) => {
    const typeScale = (prop === "font-size" || prop === "line-height" || prop === "letter-spacing") && step && step.type ? step.type : 1;
    if (!interpolable) {
      let raw;
      if (!step || step.bp > config.switchAt) raw = D;
      else if (tt && config.tabletSteps[step.bp] !== undefined) raw = T;
      else raw = M;
      // still convert any plain px tokens to rem
      return tokens(raw)
        .map((tok) => {
          const p = parseToken(tok);
          return p ? emit(p.n, p.unit, prop) : tok;
        })
        .join(" ");
    }
    return parsedD
      .map((pd, i) => {
        let n;
        if (!step) n = pd.n;
        else if (parsedT && config.tabletSteps[step.bp] !== undefined) n = lerp(pd.n, parsedT[i].n, config.tabletSteps[step.bp]);
        else n = lerp(pd.n, parsedM[i].n, step.t);
        n *= typeScale;
        // line-height in px → unitless ratio of this step's font size
        if (prop === "line-height" && pd.unit === "px" && fontSizes) {
          const fs = fontSizes(step);
          if (fs) return fmt(Math.round((n / fs) * 100) / 100);
        }
        // letter-spacing in px → em of this step's font size (scales with the type)
        if (prop === "letter-spacing" && pd.unit === "px" && fontSizes) {
          const fs = fontSizes(step);
          if (fs) return n === 0 ? "0" : fmt(Math.round((n / fs) * 1000) / 1000) + "em";
        }
        return emit(n, pd.unit, prop);
      })
      .join(" ");
  };

  if (!interpolable && String(D) !== String(M)) {
    warnings.push(`${selector} { ${prop} } can't be interpolated ("${D}" → "${M}"); switched at ${config.switchAt}. Check the switch point by resizing.`);
  }

  return [valueAt(null), ...config.steps.map(valueAt)];
}

// ---------- build ----------
let css = `/* Generated by tools/figma-check/ladder.mjs from ${inputPath} — breakpoints ${config.steps.map((s) => s.bp).join(" / ")} */\n`;

for (const [selector, props] of Object.entries(spec)) {
  // font-size in px at each step, for line-height ratio conversion
  let fontSizes = null;
  if (props["font-size"]) {
    const fsRaw = props["font-size"];
    const fsArr = Array.isArray(fsRaw) ? fsRaw : [fsRaw, fsRaw];
    const fD = parseToken(fsArr[0]);
    const fM = parseToken(fsArr[1] ?? fsArr[0]);
    const fT = fsArr[2] ? parseToken(fsArr[2]) : null;
    if (fD && fM && fD.unit === "px" && fM.unit === "px") {
      fontSizes = (step) => {
        if (!step) return fD.n;
        let n = fT && config.tabletSteps[step.bp] !== undefined ? lerp(fD.n, fT.n, config.tabletSteps[step.bp]) : lerp(fD.n, fM.n, step.t);
        return n * (step.type || 1);
      };
    }
  }

  const ladders = Object.entries(props).map(([prop, raw]) => [prop, ladderFor(selector, prop, raw, fontSizes)]);

  // base block
  css += `\n${selector} {\n`;
  for (const [prop, values] of ladders) css += `  ${prop}: ${values[0]};\n`;
  css += `}\n`;

  // breakpoint blocks: only properties that changed from the previous effective value
  const current = Object.fromEntries(ladders.map(([p, v]) => [p, v[0]]));
  config.steps.forEach((step, i) => {
    const changed = ladders.filter(([p, v]) => v[i + 1] !== current[p]);
    if (!changed.length) return;
    css += `\n@media (max-width: ${step.bp}px) {\n  ${selector} {\n`;
    for (const [p, v] of changed) {
      css += `    ${p}: ${v[i + 1]};\n`;
      current[p] = v[i + 1];
    }
    css += `  }\n}\n`;
  });
}

if (outPath) {
  writeFileSync(outPath, css);
  console.error(`Wrote ${outPath}`);
} else {
  process.stdout.write(css);
}
for (const w of warnings) console.error("⚠ " + w);
