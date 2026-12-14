# Figma to code

The procedure for building a page or section from Figma. Follow it in order. Adapted from the site kit to this repo: house style lives in `RULES.md`, not here.

Inputs: a Figma link per section (or per page), and any notes on links, behaviour and states. A mobile frame link when one exists.

## 1. Read the house rules

Read `RULES.md` and `CLAUDE.md`. List what already exists in `components/` and the target page's CSS so you reuse it.

## 2. Pull the design through the Figma connector

1. Parse the link: `figma.com/design/<fileKey>/<name>?node-id=<a>-<b>` → `fileKey`, `nodeId = <a>:<b>`.
2. `create_session` with the fileKey; reuse the session id on every later call.
3. Load the `figma-design-to-code` skill before `get_design_context`.
4. `get_metadata` on the page frame to see its sections, then `get_design_context` on each section node (`clientLanguages: "html,css,javascript"`, `clientFrameworks: "none"`).
5. The connector returns React + Tailwind with absolute positions. Treat it as a measurement sheet: take the numbers, write the section in house style.
6. Download every image and SVG it lists (the asset URLs live on www.figma.com and expire after 7 days).

## 3. Record the values (optional but recommended for new sections)

Write `figma/<sectionName>.values.json`, desktop value first and mobile second, in Figma px:

```json
{
  ".heroTitle": { "font-size": ["85px", "34px"], "margin-bottom": ["32px", "16px"] }
}
```

Then generate the breakpoint ladder instead of guessing in-between values:

```
node tools/figma-check/ladder.mjs figma/heroSection.values.json
```

Rule: base and 1600 = desktop; 1024 = 40% of the way to mobile; 768 = 70%; 480 = mobile; 420 / 380 = mobile with font sizes × 0.96 / × 0.92. Layout changes (columns → stack) are placed by hand where the desktop layout first breaks, usually 1024 or 768.

## 4. Map the structure

- A button that looks like `pillBtn` **is** `pillBtn`. Headings that look like the intro band reuse `.introLead` / `.introBody`.
- Auto layout → flex / grid with the exact gaps. Absolute positioning → normal flow unless it really is an overlay.
- Class names: camelCase, named after the section's role (`testingSection`, `revenueStat`), not Figma's `Group 154`.
- Build interactive parts with real elements: `<button>`, `aria-expanded`, `aria-current`.

## 5. Assets

- Photos → `.webp` (quality 80) at about 2x display size, in `assets/images/photos/`. SVGs keep their root width/height, in `assets/images/graphics/`.
- Kebab-case names; every `<img>` has `width`, `height`, `decoding="async"`, and `loading="lazy"` below the fold.
- No Figma URLs left in the code.

## 6. Check it

Serve the repo root (VS Code Live Server, or `npx serve .`) and look at 1920, 1440, 1024, 768 and 390. For a pixel check against the Figma export:

```
cd tools/figma-check && npm install && npx playwright install chromium   # one-off
node tools/figma-check/compare.mjs --url http://localhost:5500/pages/<page>/index.html --selector .heroSection --ref figma/refs/heroSection-desktop.png --width 1920
```

It writes Figma | build side-by-side and diff images to `figma/diff/` (git-ignored). Height within 4px and under 5% pixel mismatch is a pass for sections without photos; for photo-heavy sections, read the diff image instead.

## 7. Report and learn

Report what was built, anything that couldn't match and why, and every placeholder left in. If something had to be fixed by hand, add one line under **Lessons** in `CLAUDE.md`.
