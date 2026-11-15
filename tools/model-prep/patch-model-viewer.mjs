/* KonNx vendor patch — developer tool, not part of the site.

   Re-applies the KonNx patch to assets/js/vendor/model-viewer.min.js after
   the file is replaced by a new upstream build. Safe to run repeatedly:
   a patch already present is skipped, and a patch whose anchor can no longer
   be found stops the script so nothing is half-applied.

   Usage (from this folder):
     node patch-model-viewer.mjs [path/to/model-viewer.min.js]

   Patch (keep docs/3d-models.md in step with this list):
     1. Pixel-ratio cap.   Both `devicePixelRatio` reads use
                           Math.min(devicePixelRatio, 3). Phones and retina
                           screens render at their full native sharpness (a
                           3x phone is not downscaled); only 4x+ displays are
                           held back, where the extra pixels cannot be seen.

   Everything else is upstream behaviour on purpose: no frame-rate cap (the
   browser's own refresh rate paces the draw), the stock adaptive render
   scale (it only reacts to a frame time over 60 ms, so a healthy device
   always renders at full resolution), and preserveDrawingBuffer on (the
   library copies the shared canvas into each element, and turning it off
   blanked the model after it was scrolled out of view and back). This
   script also puts those back if an earlier build of the file had them
   changed. */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

var file = path.resolve(
  process.argv[2] || path.join(import.meta.dirname, "../../assets/js/vendor/model-viewer.min.js")
);
var src = fs.readFileSync(file, "utf8");

var patches = [
  {
    name: "pixel-ratio cap (renderer constructor)",
    done: "this.dpr=Math.min(window.devicePixelRatio,3),",
    from: [
      "this.dpr=Math.min(window.devicePixelRatio,self.KONNX_MAX_DPR||2),",
      "this.dpr=Math.min(window.devicePixelRatio,2),",
      "this.dpr=window.devicePixelRatio,",
    ],
  },
  {
    name: "pixel-ratio cap (updateRendererSize)",
    done: "updateRendererSize(){var t;const e=Math.min(window.devicePixelRatio,3);",
    from: [
      "updateRendererSize(){var t;const e=Math.min(window.devicePixelRatio,self.KONNX_MAX_DPR||2);",
      "updateRendererSize(){var t;const e=Math.min(window.devicePixelRatio,2);",
      "updateRendererSize(){var t;const e=window.devicePixelRatio;",
    ],
  },
  {
    name: "remove frame cap (back to upstream)",
    done: null,
    remove: /\{const k=1e3\/\(self\.KONNX_MAX_FPS\|\|60\),n=this\.konnxNext\|\|0;if\(t<n-1\.5\)return;this\.konnxNext=t-n>k\?t\+k:n\+k\}/,
  },
  {
    name: "render scale back to upstream",
    done: "this.avgFrameDuration>60?++this.scaleStep:this.avgFrameDuration<40&&this.scaleStep>0&&--this.scaleStep,this.scaleStep=Math.min(this.scaleStep,this.lastStep)",
    from: [
      "this.avgFrameDuration>60&&++this.scaleStep,this.scaleStep=Math.min(this.scaleStep,this.lastStep)",
    ],
  },
  {
    name: "preserveDrawingBuffer back to upstream (on)",
    done: "antialias:!0,powerPreference:t.powerPreference,preserveDrawingBuffer:!0}",
    from: ["antialias:!0,powerPreference:t.powerPreference,preserveDrawingBuffer:!1}"],
  },
];

var applied = 0;
for (var p of patches) {
  if (p.remove) {
    if (!p.remove.test(src)) {
      console.log("already applied:", p.name);
      continue;
    }
    src = src.replace(p.remove, "");
    console.log("applied:", p.name);
    applied++;
    continue;
  }
  if (src.includes(p.done)) {
    console.log("already applied:", p.name);
    continue;
  }
  var from = p.from.find((f) => src.includes(f));
  if (!from) {
    console.error("ANCHOR NOT FOUND, nothing written:", p.name);
    process.exit(1);
  }
  if (src.split(from).length !== 2) {
    console.error("anchor is not unique, nothing written:", p.name);
    process.exit(1);
  }
  src = src.replace(from, p.done);
  console.log("applied:", p.name);
  applied++;
}

// Syntax check (the file is an ES module, so check a temporary .mjs copy).
var tmp = path.join(os.tmpdir(), "konnx-model-viewer-check.mjs");
fs.writeFileSync(tmp, src);
execFileSync(process.execPath, ["--check", tmp], { stdio: "inherit" });
fs.rmSync(tmp, { force: true });
if (applied) fs.writeFileSync(file, src);
console.log(applied ? "written: " + file : "no changes");
