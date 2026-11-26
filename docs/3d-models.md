# KonNx 3D models

Mandatory reading before adding or changing any 3D element. It sits under `RULES.md`: if the two disagree, `RULES.md` wins.

The goal is simple: **a 3D model must never cost a visitor anything until they use it, and once they do it must look sharp and move smoothly at the screen's own refresh rate.** Every rule below exists to protect one of those two things.

The only live example is `pages/products/high-voltage-connectors/ex124bssrf-range/index.html`. Copy the viewer block from there.

---

## 1. How the viewer loads (the contract)

Nothing 3D is in the page `<head>`. No `<script type="module">`, no `preload` for the GLB or the decoder, no `src` on `<model-viewer>`.

1. The page paints a **poster image** (`img.productViewerPoster`). It is the LCP element, `fetchpriority="high"`, with `width` / `height`.
2. `pages/products/shared/product-viewer.js` starts the load on one of:
   - **Intent on the viewer**: `pointerenter`, `pointerdown`, `touchstart`, `focusin`. Starts at once.
   - **On its own**: once the page's `load` event has fired and the browser is idle (`requestIdleCallback`, 2 s at most), as long as the viewer is within 200px of the screen. A phone user never has to touch anything for the model to appear, and the rotate hint is on screen from the first paint.
   - Save-Data visitors only get the first way.
3. `start()` then, in parallel: preloads the GLB and the meshopt decoder and injects `model-viewer.min.js` as a module script.
4. When the element is defined, `bind()` registers the decoder and only then sets `viewer.src`.
5. On the model's `load` event the root gets `.is-loaded`: the poster fades out and the model fades in.
6. If WebGL is missing, the library fails, or the model has not loaded after 20 seconds, the root gets `.is-failed` and the poster simply stays.

Why: the library is about 1 MB and parsing it plus the first frame took over 5 seconds of scripting on Lighthouse's throttled phone. Loading it in the head took the product page from a Lighthouse mobile score of **96 down to 40**. Do not put 3D back on the critical path. (Because the model now starts on its own after load, Lighthouse's lab run sees some of that work; real devices do not run at its 4x slowdown.)

The poster must be the model's own **starting view at the same size**, so nothing visibly jumps or resizes when the model appears. The camera framing depends on the screen size (closer on phones, further out on desktop, see `product-viewer.js`), so each model has **two posters**: desktop (above 1024px) and mobile (1024px and below), served through a `<picture>`. Capture each from the live viewer (section 4, *Posters*), never from a marketing render.

---

## 2. Performance budgets

Every model must pass these. `tools/model-prep/optimize-model.mjs` prints the numbers and warns when one is over.

| Budget | Limit |
|---|---|
| GLB file size | 1 MB |
| Triangles | 100,000 |
| Draw calls (primitives) | 10 |
| Materials | 10 |
| Largest texture | 512 px, WebP |
| Transmission (glass) | None. Becomes a plain alpha blend. |
| Clearcoat | None |
| Double-sided materials | None (closed solids only) |
| Animations | None (rendering is on demand) |
| `POSITION` accessor | float32 (never quantised, model-viewer mis-measures bounds) |

Current model: 780 KB, 65k triangles, 7 draw calls, 7 materials, textures up to 512 px.

Runtime rules, all enforced in code, none optional:

- **No frame-rate cap.** The browser's own refresh rate paces the draw (rendering is on demand, so nothing draws while the model is still). A cap made motion visibly worse on fast screens; do not add one back.
- **Full sharpness.** The pixel ratio is the device's own, held at 3x at most (the one vendor patch). Do not lower it to chase speed: the model is small enough that it is not the bottleneck, and page effects over the canvas (below) were.
- **Stock adaptive resolution stays.** model-viewer only drops its render scale when the average frame takes over 60 ms, so a healthy device always renders at 100%. Do not "ratchet" it or pin it lower.
- **`preserveDrawingBuffer` stays on (upstream default).** The library copies its shared canvas into each element; turning it off made the model go blank after being scrolled away and back. It is also what lets `viewer.toDataURL()` capture a poster.
- **No blur, filter or backdrop-filter** over or near the canvas, on any device. Use flat translucent fills and opacity / transform fades.
- **Corner radius on the viewer box: 8px at most** (it is 6px). A rounded `overflow: hidden` box makes Safari re-mask the canvas while it is dragged, and the cost grows with the radius. If a phone ever stutters while rotating, remove the radius first.
- **`touch-action: manipulation` on the control buttons**, so fast repeated taps on + / - do not trigger the browser's double-tap page zoom.
- **No hotspot raycasts while hotspots are off.** `product-viewer.js` removes the hotspot buttons from the element and re-adds them on toggle.
- **No auto-rotate**, no continuous animation, no per-frame JavaScript.
- **Wheel does not zoom** unless Ctrl/Cmd is held, so the page can still scroll. `touch-action: pan-y` on touch.
- Honour `prefers-reduced-motion` (all viewer transitions are switched off in `product-range.css`).

---

## 3. Preparing a model

```
cd tools/model-prep
npm install
node optimize-model.mjs <cad-export.glb> ../../assets/models/<code>/<model>.glb --exterior --error 0.0015
```

**Never publish a full CAD model.** Everything under `assets/` is served to every visitor, so a GLB there can be downloaded and is a usable blueprint of the product. Rules:

- Always pass `--exterior`. It keeps only what is visible from outside (no screws, contacts, o-rings, bores or other internals) and then simplifies.
- Keep the client's original CAD export **outside** the repository (for example `C:\Business Projects\konnx-private\`). Never put it in `assets/`, `tools/` or any folder that gets uploaded.
- Better still, ask the client for a representative export (outside shape only) and run that through the script.
- STEP (`.stp`) files are exact geometry. Only publish them if the client has agreed to release them.
- After the AR model is built (`make-ar-model.mjs`), it is built from the already-simplified web GLB, so it carries no extra detail.

The script: dedup, palette, flatten, join, weld, exterior cull (with `--exterior`), simplify (`--error`, default 0.0005), resample, prune, sparse, centre the footprint on the origin with the floor at y = 0, light materials, WebP textures (`--texture-size`, default 512), meshopt reorder, quantise normals only, meshopt compression. Options: `--exterior`, `--error`, `--texture-size`, `--max-mb`, `--no-center`, `--keep-glass`, `--keep-clearcoat`, `--double-sided`.

It prints the budget table. Fix any warning before using the file: raise `--error` for triangles, merge meshes that share a material for draw calls, share materials, lower `--texture-size`.

After centring it prints an **Offset**. Add it to `camera-target` and to every hotspot `data-position` on the page.

Files go in `assets/models/<code>/` (lowercase, kebab-case). Only optimised GLBs are stored there.

### AR model (Android fallback)

The web GLB is meshopt-compressed with WebP textures, which Google's Scene Viewer cannot open. For Android phones that cannot run browser AR, build a plain copy:

```
cd tools/model-prep
node make-ar-model.mjs ../../assets/models/<code>/<model>.glb ../../assets/models/<code>/<model>-ar.glb
```

It decodes and dequantises the model, converts textures to PNG, and bakes the 90 degree yaw that the web AR session applies. Keep it under about 10 MB (the EX124 one is 3.1 MB), and rebuild it whenever the web GLB changes. It is only fetched when someone taps the AR button on Android.

---

## 4. Markup

Copy the viewer block from the `ex124bssrf-range` page. Required parts:

```html
<div class="productMedia" data-product-media>
  <div class="productViewer" data-product-viewer
       data-model-src="/assets/models/<code>/<model>.glb">
    <model-viewer class="productViewerModel"
      alt="Interactive 3D model of the <CODE> connector"
      camera-controls disable-pan touch-action="pan-y"
      interaction-prompt="none" environment-image="neutral"
      shadow-intensity="0.6" shadow-softness="1"
      camera-orbit="..." camera-target="..."
      min-camera-orbit="auto 10deg 35%" max-camera-orbit="auto 170deg 150%"
      ar ar-modes="webxr quick-look" ar-scale="fixed" ar-placement="floor" xr-environment>
      <div slot="progress-bar"></div>
      <span slot="ar-button" hidden></span>
      <!-- hotspots: <button class="productViewerHotspot" slot="hotspot-*" ...> -->
    </model-viewer>
    <picture class="productViewerPosterWrap">
      <source media="(max-width: 1024px)" width="700" height="672"
              srcset="/assets/images/products/<voltage>/<code>/viewer/<model>-poster-mobile.webp" />
      <img class="productViewerPoster"
           src="/assets/images/products/<voltage>/<code>/viewer/<model>-poster-desktop.webp"
           alt="<CODE> — main view" width="1293" height="1256"
           decoding="async" fetchpriority="high" />
    </picture>
    <div class="productViewerRotate" aria-hidden="true">...</div>
    <div class="productViewerControls">...</div>
  </div>
</div>
```

Rules:

- **Never** put `src` on `<model-viewer>`. `product-viewer.js` sets it.
- **Never** add `<script type="module" src=".../model-viewer.min.js">` or `<link rel="preload">` for the GLB or decoder to the head.
- The poster is not `hidden` and not `loading="lazy"`. It is the LCP image.
- Page end: `<script src="/pages/products/shared/product-range.js"></script>` then `<script src="/pages/products/shared/product-viewer.js"></script>`.
- Add the 3D entry to the JSON-LD Product: `"subjectOf": { "@type": "3DModel", "encoding": { "@type": "MediaObject", "contentUrl": ".../model.glb", "encodingFormat": "model/gltf-binary" } }`.
- CSP on that page only, on top of the normal product CSP: `script-src ... 'wasm-unsafe-eval'`, `img-src ... blob:`, `connect-src ... data: blob:`, `worker-src 'self' blob:`.
- AR, phones and tablets only. In order: WebXR (Android Chrome with Google Play Services for AR) and Quick Look (iPhone / iPad Safari, built from the model in the browser), both via model-viewer; then, on any Android phone where those are not available, Google Scene Viewer through an intent link using `data-ar-model="/assets/models/<code>/<model>-ar.glb"` on the viewer root (Google Play offers to install AR support if the phone lacks it). Scene Viewer needs the model on a public https address, so test it on the live site. Never add `scene-viewer` to the `ar-modes` attribute (the library would hand it the meshopt GLB). Keep the web model same-origin; no `ios-src`.
- AR is a capability of the phone, not the page: a phone without Google Play Services for AR (some budget or China-region models) cannot show AR in any browser.
- Custom attributes on the root: `data-viewer-lib` and `data-meshopt-decoder` override the default vendor paths. Normally leave them off.

### Posters

Two WebPs per model in `assets/images/products/<voltage>/<code>/viewer/`: `<model>-poster-desktop.webp` and `<model>-poster-mobile.webp`. They are the live viewer's own canvas, so they match the model pixel for pixel. Redo them whenever the model, `camera-orbit`, `camera-target` or lighting changes.

1. Serve the site, open the product page with browser DevTools device emulation at **1440 wide, device scale 2** (desktop poster), then **390 wide, scale 2, mobile** (mobile poster). Reload each time.
2. Wait for the model to load and settle, then run in the console: `document.querySelector("model-viewer").toDataURL("image/png")`. This is the canvas at its native size, with a transparent background.
3. Flatten onto white and save as WebP quality about 88 (`sharp(buf).flatten({ background: "#ffffff" }).webp({ quality: 88 })`). Expect roughly 15 to 40 KB each.
4. Put each file's real pixel size in the `width` / `height` attributes. The poster uses `object-fit: contain`, so it scales with the viewer box the same way the camera does.

Do not capture the poster with a page screenshot: canvases can come out torn or tiled that way.

### Hotspots

Open the page with `?pickHotspot`, click the model, and copy the logged `data-position` / `data-normal` into a new `<button slot="hotspot-name">`. Hidden by default; the toggle button shows dots and labels together. Label text and `aria-label` come from the product's own copy.

### Framing

`product-viewer.js` starts the camera at 82% / 100% / 112% of the model's fit distance by screen size, then pulls it back if the box is too narrow or short for the model to stay inside it at any angle (FIT = 0.88). It re-fits on resize and rotation, never zooms in, and the reset button returns to the fitted view.

---

## 5. Vendor patch checklist (`assets/js/vendor/model-viewer.min.js`)

The file is patched. **After replacing it with a new upstream build, run:**

```
node tools/model-prep/patch-model-viewer.mjs
```

It is idempotent and stops without writing if an anchor can no longer be found (then the patch needs porting by hand). The patches:

1. Both `devicePixelRatio` reads use `Math.min(devicePixelRatio, 3)`.

That is the only change from upstream. The script also puts back anything an earlier build had altered (a frame cap, a one-way render scale, `preserveDrawingBuffer: false`), so a file in any previous state ends up correct.

When upgrading, also confirm the library still reads `meshoptDecoderLocation` (set in `bind()`) and still exposes `getDimensions`, `getBoundingBoxCenter`, `getCameraOrbit`, `jumpCameraToGoal` (used by the fit logic).

---

## 6. Test checklist (all required before a 3D page ships)

1. **Lighthouse, mobile** (default throttling) on the page: Performance 90+, LCP is the poster, Total Blocking Time under 200 ms, no `model-viewer.min.js` in the network list. Reference result for the EX124 page: 96, LCP 1.4 s, TBT 70 ms (it was 40, LCP 6.8 s, TBT 2.4 s with the library in the head).
2. **Frame rate.** Chrome DevTools with 4x CPU throttle: orbit the model, expect one render per display refresh, no long tasks, no dropped-frame bursts.
3. **Real phone.** Rotate the model for 20 seconds on a mid-range Android and an iPhone: no stutter, full sharpness, no flash or size change when the model replaces the poster, zoom / reset / AR buttons work, vertical swipe still scrolls the page.
4. **Loading paths.** Open the page and touch nothing: the rotate hint is on screen at once and the model replaces the poster by itself within a few seconds. Touch the viewer before that: it loads at once. Scroll away and back: the model is still there.
5. **Failure.** Block `model-viewer.min.js` in DevTools: the poster stays, the page has no errors that break other scripts.
6. **Reduced motion.** `prefers-reduced-motion: reduce`: no viewer transitions, camera jumps instead of gliding on reset.
7. Desktop and a 480px-or-below mobile width. Header behaviour unchanged (`<body data-header-pinned>`).
