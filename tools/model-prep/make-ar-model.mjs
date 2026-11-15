/* KonNx AR model — developer tool, not part of the site.

   Builds the plain GLB that Google's Scene Viewer can open, from the
   optimised web GLB. The web GLB uses meshopt compression, quantised data and
   WebP textures, which Scene Viewer cannot read, so Android phones that cannot
   run WebXR AR (no ARCore support in the browser, Samsung / OPPO / other
   browsers) open this file in the Google app instead. See docs/3d-models.md.

   Usage (from this folder, after `npm install`):
     node make-ar-model.mjs <web.glb> <out-ar.glb> [--yaw 90]

   What it does: decodes meshopt, dequantises, turns WebP textures into PNG,
   drops the compression / quantisation / WebP extensions, and turns the model
   by --yaw degrees about the vertical axis (default 90, the same turn
   product-viewer.js gives the web AR session so the long coupler is side-on).
   Prints the size and any extension that might still trip Scene Viewer
   (keep the file under about 10 MB). */

import { parseArgs } from "node:util";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dequantize } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer";
import sharp from "sharp";
import fs from "node:fs";

var { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { yaw: { type: "string", default: "90" } },
});
if (positionals.length < 2) {
  console.error("Usage: node make-ar-model.mjs <web.glb> <out-ar.glb> [--yaw 90]");
  process.exit(1);
}
var [input, output] = positionals;
var yaw = (Number(values.yaw) * Math.PI) / 180;

await MeshoptDecoder.ready;
var io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder });
var doc = await io.read(input);
var root = doc.getRoot();

// Plain accessors, plain textures.
await doc.transform(dequantize());

for (var texture of root.listTextures()) {
  if (texture.getMimeType() === "image/webp") {
    var png = await sharp(Buffer.from(texture.getImage())).png({ compressionLevel: 9 }).toBuffer();
    texture.setImage(new Uint8Array(png)).setMimeType("image/png");
  }
}

var remove = ["EXT_meshopt_compression", "KHR_mesh_quantization", "EXT_texture_webp"];
for (var ext of root.listExtensionsUsed()) {
  if (remove.includes(ext.extensionName)) ext.dispose();
}

// Turn the whole scene by the yaw: one wrapper node above the existing roots.
var scene = root.getDefaultScene() || root.listScenes()[0];
var wrapper = doc
  .createNode("arYaw")
  .setRotation([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
for (var child of scene.listChildren()) {
  scene.removeChild(child);
  wrapper.addChild(child);
}
scene.addChild(wrapper);

await io.write(output, doc);
var size = fs.statSync(output).size;
console.log("Wrote " + output + " (" + (size / 1048576).toFixed(2) + " MB)");
console.log("Extensions used: " + (root.listExtensionsUsed().map((e) => e.extensionName).join(", ") || "none"));
if (size > 10 * 1048576) console.warn("WARNING: over 10 MB, Scene Viewer may refuse it.");
