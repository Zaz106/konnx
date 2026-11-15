/* KonNx vendor patch — developer tool, not part of the site.

   Re-applies the KonNx performance patches to
   assets/js/vendor/model-viewer.min.js after the file is replaced by a new
   upstream build. Safe to run repeatedly: patches already present are
   skipped, and a patch whose anchor can no longer be found stops the script
   so nothing is half-applied.

   Usage (from this folder):
     node patch-model-viewer.mjs [path/to/model-viewer.min.js]

   Patches (keep docs/3d-models.md in step with this list):
     1. Pixel-ratio cap.   Both `devicePixelRatio` reads use
                           Math.min(devicePixelRatio, self.KONNX_MAX_DPR || 2).
                           product-viewer.js sets KONNX_MAX_DPR (1.5 on
                           touch screens, 2 elsewhere) before the library
                           loads.
     2. 60fps cap.         render() returns early on any animation-frame tick
                           that arrives before the next 1000/60 ms slot, so
                           120Hz ProMotion screens draw 60 frames a second,
                           not 120. Uses a running schedule (not a plain
                           "time since last frame" test) so 90Hz screens still
                           get 60.
     3. Render scale.      Adaptive render scale only ever steps DOWN (and
                           never back up). Upstream steps down at a 60 ms
                           average frame time and back up under 40 ms, which
                           pumps resolution up and down on a struggling
                           phone. With the 60fps cap a healthy device never
                           trips it.
     4. Drawing buffer.    preserveDrawingBuffer false (it forces a slower
                           present path on iOS and nothing here reads the
                           canvas back after the frame). */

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
    done: "this.dpr=Math.min(window.devicePixelRatio,self.KONNX_MAX_DPR||2),",
    from: [
      "this.dpr=Math.min(window.devicePixelRatio,2),",
      "this.dpr=window.devicePixelRatio,",
    ],
  },
  {
    name: "pixel-ratio cap (updateRendererSize)",
    done: "updateRendererSize(){var t;const e=Math.min(window.devicePixelRatio,self.KONNX_MAX_DPR||2);",
    from: [
      "updateRendererSize(){var t;const e=Math.min(window.devicePixelRatio,2);",
      "updateRendererSize(){var t;const e=window.devicePixelRatio;",
    ],
  },
  {
    name: "60fps frame cap",
    done: "onWebXRFrame(t,e));{const k=1e3/(self.KONNX_MAX_FPS||60),n=this.konnxNext||0;if(t<n-1.5)return;this.konnxNext=t-n>k?t+k:n+k}",
    from: ["onWebXRFrame(t,e));"],
    only: "render(t,e){if(null!=e)return void(null!=this.arRenderer&&this.arRenderer.onWebXRFrame(t,e));",
  },
  {
    name: "render scale only steps down",
    done: "this.avgFrameDuration>60&&++this.scaleStep,this.scaleStep=Math.min(this.scaleStep,this.lastStep)",
    from: [
      "this.avgFrameDuration>60?++this.scaleStep:this.avgFrameDuration<40&&this.scaleStep>0&&--this.scaleStep,this.scaleStep=Math.min(this.scaleStep,this.lastStep)",
    ],
  },
  {
    name: "preserveDrawingBuffer off",
    done: "antialias:!0,powerPreference:t.powerPreference,preserveDrawingBuffer:!1}",
    from: ["antialias:!0,powerPreference:t.powerPreference,preserveDrawingBuffer:!0}"],
  },
];

var applied = 0;
for (var p of patches) {
  if (src.includes(p.done)) {
    console.log("already applied:", p.name);
    continue;
  }
  var from = p.from.find((f) => src.includes(f));
  if (!from) {
    console.error("ANCHOR NOT FOUND, nothing written:", p.name);
    process.exit(1);
  }
  if (p.only) {
    // The cap goes right after the AR early-return, inside render() only.
    if (src.split(p.only).length !== 2) {
      console.error("render() anchor is not unique, nothing written:", p.name);
      process.exit(1);
    }
    src = src.replace(p.only, p.only + p.done.slice(p.done.indexOf("{const k")));
  } else {
    if (src.split(from).length !== 2) {
      console.error("anchor is not unique, nothing written:", p.name);
      process.exit(1);
    }
    src = src.replace(from, p.done);
  }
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
