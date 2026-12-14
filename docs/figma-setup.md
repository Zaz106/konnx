# Figma Setup

How to build the Figma file so the agent can turn it into exact code. The connector reads the real structure of your frames, so the cleaner the structure, the closer the code.

---

## 1. Pages and frames

- One Figma page per site page: `Home`, `About Us`, `Contact Us`.
- One **top-level frame per section**, not one giant frame per page. The agent builds a section at a time.
- Every section has **two frames**:

  | Frame | Width | Name |
  |---|---|---|
  | Desktop | **1920** | `heroSection / desktop` |
  | Mobile | **390** | `heroSection / mobile` |

  Optional: a `heroSection / tablet` frame at **768** when the tablet layout is genuinely different (a 3-column grid that becomes 2). If it exists, the agent uses it for 1024 and 768 instead of calculating them.

- The part before ` / ` is the **class name** the section gets in code. Use camelCase and end it with `Section`.
- Lay the two frames side by side so you can see both.

## 2. Auto layout everywhere

This matters more than anything else.

- Use **auto layout** for every stack, row and grid. Auto layout becomes flex/grid with exact gaps and padding. Freely placed layers become `position: absolute`, which breaks when the screen size changes.
- Set padding on the section frame itself (that becomes the section padding).
- Set content width with a frame of fixed max width inside the section (that becomes `.container`). Keep it at 1400 (the site container).
- Use **Fill container** / **Hug contents** deliberately: fill becomes `width: 100%` / `flex: 1`, hug becomes auto width.
- Only use absolute positioning for things that really are layered: a background image, a badge pinned to a corner, a decorative shape.

## 3. Naming layers

The agent turns layer names into class names and file names, so name the layers that matter:

- Text blocks and wrappers: camelCase, the way they'd be named in CSS: `heroTitle`, `heroLead`, `featureCard`.
- Images: kebab-case, the way the file should be named: `hero-mining-tunnel`, `client-logo-anglo`.
- Leave `Frame 4821` only on wrappers that don't need a class.

## 4. Type, colour, images

- Make text styles (`H1`, `H2`, `Body`, `Label`) and use them. The agent still writes literal values, but consistent styles mean consistent values.
- Use only Archivo (headings, UI) and Calibri (body). If a font isn't on Google Fonts or self-hosted, say so in the handoff.
- Use colour styles from the palette in `RULES.md` §4. One-off colours are fine, but they'll end up as one-off literals in code.
- Use real copy. Lorem ipsum hides line-wrap problems.
- Place final images (or close stand-ins) at the size they'll display. Mark layers you want exported as images by giving them an export setting.
- Icons: use vector layers or components, not flattened PNGs.

## 5. Components and states

- A Figma component that exists in code (a button, a card) should have the **same name as its code class**: `pillBtn`. The agent will reuse the code component instead of rebuilding it.
- Show interactive states as variants or separate frames: `pillBtn / hover`, `faqItem / open`. If a state isn't drawn, the agent follows the site defaults (buttons go orange on hover).
- Mark anything interactive that isn't obvious (a carousel, a tab switcher) with a Figma comment.

## 6. Handing off

Select the section frame in Figma, right-click → **Copy link to selection**, then:

> Build `heroSection` on the home page from Figma.
> Desktop: `<link>`
> Mobile: `<link>`
> Notes: the CTA links to /pages/contact-us/. The stats count up on scroll.

For a whole page, send the section links in order. The agent still builds them one at a time.

## 7. Checklist before handing off

- [ ] Desktop frame is 1920 wide, mobile 390.
- [ ] Section frame name is `<camelCaseName>Section / desktop` (and `/ mobile`).
- [ ] Auto layout used everywhere except real overlays.
- [ ] Content frame is 1400 wide (the site container).
- [ ] Images named in kebab-case and set to export.
- [ ] Real copy, palette colours, site fonts.
- [ ] Hover/open states drawn or noted.
