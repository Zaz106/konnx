# KonNx — agent instructions

Read these before editing, in this order:

1. `RULES.md` — house style and structure. Mandatory. Wins over everything else here.
2. `docs/figma-to-code.md` — mandatory whenever the task includes a Figma link or frame.
3. `docs/3d-models.md` — mandatory before any 3D work.

## Figma

- File: `Client Projects` (fileKey `IJ259Y2ws2q93Bi0vuMvb4`). One frame per page.
- Desktop frames are **1920** wide; the site container is `1400px` (content x = 260 in Figma).
- No mobile frames yet. Until there are, mobile values follow the site's existing ladders.
- Pull values with the Figma connector (`get_design_context`, `get_variable_defs`, `download_assets`), never from a screenshot alone.

## Working agreements

- Work in the local folder; do not commit or push unless asked.
- Reuse before building: `pillBtn` (components/ui/cta), the hero, `introSection` / `.introLead` / `.introBody`, and the coupler artwork in `assets/images/graphics/`.
- Show the result at 1920, 1440, 1024 and 390 before calling a page done (RULES.md §10).
- Flag placeholder copy and low-resolution images in the hand-off rather than inventing replacements.

## Lessons

One line per miss, newest first. Add a line whenever something had to be fixed by hand.

- Keep Figma's own section width caps (for example the 1262px testing grid) and full-bleed carousel card sizes; only tile heights get shortened. When copy is rescaled up, rewrite it shorter from known facts, never invent new ones.
- Figma is a layout reference, not a spec. Map every block to the nearest existing pattern before using a Figma number: centred section headings = `.introLead` + `.introBody` inside the 1000px `.introContent`; copy-beside-media rows = About Us milestone grid (1fr / 0.9fr) but with `.introLead` heading and `.introBody` copy, so every section reads at one type scale; buttons = `pillBtn` with the `.apartCta` width ladder.
- Cards and tiles drawn at 1920 read too tall on the site. Size them from the 1400px container (bento rows ~17rem, landscape) and check at 1440 before matching Figma.
- Every new section gets the About Us motion: opacity reveal on enter (1.1s ease), hero arc wipe, and scroll-drawn coupler cables (`initMilestoneCables` geometry). Never ship static cable art.
- No mobile frames: copy the stacking of the closest existing section (milestones stack at 1024, cards go 2-up at 1024 and 1-up at 480), then check 1920 / 1440 / 1024 / 768 / 390.
- Display headings (`.introLead`, `.heroTitle`) keep the site's type scale (68px at desktop) even where Figma draws them at 85px.
- Figma image fills arrive as 4096px PNGs; convert to `.webp` (q80) at about 2x display size.
