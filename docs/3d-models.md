# KonNx 3D models

Mandatory reading before adding or changing any 3D element. It sits under `RULES.md`: if the two disagree, `RULES.md` wins.

The goal is simple: **a 3D model must never cost a visitor anything until they use it, and once they do it must hold 60fps on a phone.** Every rule below exists to protect one of those two things.

The only live example is `pages/products/high-voltage-connectors/ex124bssrf-range/index.html`. Copy the viewer block from there.

---

## 1. How the viewer loads (the contract)

Nothing 3D is in the page `<head>`. No `<script type="module">`, no `preload` for the GLB or the decoder, no `src` on `<model-viewer>`.

1. The page paints a **poster image** (`img.productViewerPoster`). It is the LCP element, `fetchpriority="high"`, with `width` / `height`.
2. `pages/products/shared/product-viewer.js` waits for one of:
   - **Intent on the viewer**: `pointerenter`, `pointerdown`, `touchstart`, `focusin`. Starts at once.
   - **Any first touch / mouse move / wheel / key on the page**: starts on the next idle moment, once the viewer is within 200px of the screen.
   - Neither happens on a page nobody touches, and neither is used when the visitor has Save-Data on (only the first way is).
3. `start()` then, in parallel: preloads the GLB and the meshopt decoder, injects `model-viewer.min.js` as a module script, and sets `self.KONNX_MAX_DPR`.
4. When the element is defined, `bind()` registers the decoder and only then sets `viewer.src`.
5. On the model's `load` event the root gets `.is-loaded`: the poster fades out and the model fades in.
6. If WebGL is missing, the library fails, or the model has not loaded after 20 seconds, the root gets `.is-failed` and the poster simply stays.

Why: the library is about 1 MB and parsing it plus the first frame took over 5 seconds of scripting on Lighthouse's throttled phone. Loading it in the head took the product page from a Lighthouse mobile score of **96 down to 40**. Do not put 3D back on the critical path.

The poster must be a render from the model's **starting camera angle**, so nothing visibly jumps when the model appears. Capture it from the live viewer (screenshot of the square viewer at 500px, device scale 2, 1000x1000 WebP, about 20 KB), not from a marketing render.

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

- **60fps cap.** The vendor patch skips animation-frame ticks that arrive early, so a 120Hz ProMotion phone draws 60 frames a second, not 120.
- **Pixel ratio cap.** 1.5 on touch screens, 2 elsewhere (`self.KONNX_MAX_DPR`, set in `start()`). A 21rem viewer does not need more.
- **Render scale only steps down.** model-viewer's adaptive resolution can no longer step back up, which is what made quality pump up and down on a struggling phone. With the 60fps cap a healthy device never triggers it.
- **`preserveDrawingBuffer` is off.** It forces a slower present path on iOS and nothing reads the canvas back. (Consequence: `viewer.toBlob()` returns an empty image. To capture a poster, screenshot the page instead.)
- **No blur, filter or backdrop-filter** over or near the canvas, on any device. Use flat translucent fills and opacity / transform fades.
- **No `border-radius` plus `overflow: hidden`** on the element that holds the canvas. Safari builds an expensive mask for it every frame. Square clip only.
- **No hotspot raycasts while hotspots are off.** `product-viewer.js` removes the hotspot buttons from the element and re-adds them on toggle.
- **No auto-rotate**, no continuous animation, no per-frame JavaScript.
- **Wheel does not zoom** unless Ctrl/Cmd is held, so the page can still scroll. `touch-action: pan-y` on touch.
- Honour `prefers-reduced-motion` (all viewer transitions are switched off in `product-range.css`).

---

## 3. Preparing a model

```
cd tools/model-prep
npm install
node optimize-model.mjs <cad-export.glb> ../../assets/models/<code>/<model>.glb
```

The script: dedup, palette, flatten, join, weld, simplify (`--error`, default 0.0005), resample, prune, sparse, centre the footprint on the origin with the floor at y = 0, light materials, WebP textures (`--texture-size`, default 512), meshopt reorder, quantise normals only, meshopt compression. Options: `--error`, `--texture-size`, `--max-mb`, `--no-center`, `--keep-glass`, `--keep-clearcoat`, `--double-sided`.

It prints the budget table. Fix any warning before using the file: raise `--error` for triangles, merge meshes that share a material for draw calls, share materials, lower `--texture-size`.

After centring it prints an **Offset**. Add it to `camera-target` and to every hotspot `data-position` on the page.

Files go in `assets/models/<code>/` (lowercase, kebab-case). Only optimised GLBs are stored there.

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
    <img class="productViewerPoster" src="/assets/images/products/.../<model>-main-image.webp"
         alt="<CODE> — main view" width="1000" height="1000"
         decoding="async" fetchpriority="high" />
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
- AR: never add `scene-viewer` to `ar-modes` (Google's viewer cannot read meshopt GLBs). Keep the model same-origin; no `ios-src`.
- Custom attributes on the root: `data-viewer-lib` and `data-meshopt-decoder` override the default vendor paths. Normally leave them off.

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

1. Both `devicePixelRatio` reads use `Math.min(devicePixelRatio, self.KONNX_MAX_DPR || 2)`.
2. `render()` returns early on ticks that arrive before the next 1000/60 ms slot (`self.KONNX_MAX_FPS` can override, for testing only). It uses a running schedule, not "time since last frame", so 90Hz screens still get 60fps.
3. Adaptive render scale only steps down.
4. `preserveDrawingBuffer: false`.

When upgrading, also confirm the library still reads `meshoptDecoderLocation` (set in `bind()`) and still exposes `getDimensions`, `getBoundingBoxCenter`, `getCameraOrbit`, `jumpCameraToGoal` (used by the fit logic).

---

## 6. Test checklist (all required before a 3D page ships)

1. **Lighthouse, mobile** (default throttling) on the page: Performance 90+, LCP is the poster, Total Blocking Time under 200 ms, no `model-viewer.min.js` in the network list. Reference result for the EX124 page: 96, LCP 1.4 s, TBT 70 ms (it was 40, LCP 6.8 s, TBT 2.4 s with the library in the head).
2. **Frame rate.** Chrome DevTools with 4x CPU throttle: orbit the model, expect about 60 renders a second, no long tasks, no dropped-frame bursts. (Count `gl.clear` calls per second if rAF is running faster than 60Hz.)
3. **Real phone.** Rotate the model for 20 seconds on a mid-range Android and an iPhone: no stutter, no resolution pumping, no flash when the model replaces the poster, zoom / reset / AR buttons work, vertical swipe still scrolls the page.
4. **Intent paths.** Touch the viewer first: model loads and the next drag rotates it. Scroll the page first: model is ready by the time you reach it. Do nothing: the network panel shows no 3D files.
5. **Failure.** Block `model-viewer.min.js` in DevTools: the poster stays, the page has no errors that break other scripts.
6. **Reduced motion.** `prefers-reduced-motion: reduce`: no viewer transitions, camera jumps instead of gliding on reset.
7. Desktop and a 480px-or-below mobile width. Header behaviour unchanged (`<body data-header-pinned>`).
