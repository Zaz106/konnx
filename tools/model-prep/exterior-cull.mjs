/* KonNx model prep — developer tool, not part of the site.

   Exterior-only cull. A CAD assembly contains everything: screws, contacts,
   o-rings, bores, internal cavities. A website visitor only ever sees the
   outside, but the file still carries all of it, which makes the downloaded
   GLB a usable blueprint.

   This transform looks at the model from many directions with a software
   z-buffer (orthographic, every triangle rasterised, nearest wins) and keeps
   only the triangles that are the nearest surface from at least one
   direction. Anything that cannot be seen from outside the part is removed.
   Triangles that touch a visible vertex are kept too, so no cracks appear at
   the seams.

   Used by optimize-model.mjs with --exterior. Run it AFTER flatten/join/weld
   and BEFORE simplify. */

function fibonacciDirections(count) {
  var out = [];
  var golden = Math.PI * (3 - Math.sqrt(5));
  for (var i = 0; i < count; i++) {
    var y = 1 - (i / (count - 1)) * 2;
    var radius = Math.sqrt(Math.max(0, 1 - y * y));
    var theta = golden * i;
    out.push([Math.cos(theta) * radius, y, Math.sin(theta) * radius]);
  }
  return out;
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalise(a) {
  var length = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / length, a[1] / length, a[2] / length];
}

export function cullToExterior(options) {
  var directionCount = (options && options.directions) || 240;
  var resolution = (options && options.resolution) || 1600;

  return function (document) {
    var instances = [];
    document.getRoot().listNodes().forEach(function (node) {
      var mesh = node.getMesh();
      if (!mesh) return;
      mesh.listPrimitives().forEach(function (primitive) {
        instances.push({ primitive: primitive, matrix: node.getWorldMatrix() });
      });
    });

    // Gather every vertex (world space) and every triangle (global index).
    var vertexTotal = 0;
    var triangleTotal = 0;
    instances.forEach(function (instance) {
      instance.vertexCount = instance.primitive.getAttribute("POSITION").getCount();
      instance.indices = instance.primitive.getIndices();
      instance.triangleCount = instance.indices.getCount() / 3;
      instance.vertexBase = vertexTotal;
      instance.triangleBase = triangleTotal;
      vertexTotal += instance.vertexCount;
      triangleTotal += instance.triangleCount;
    });

    var world = new Float32Array(vertexTotal * 3);
    var triangles = new Uint32Array(triangleTotal * 3);
    var scratch = [0, 0, 0];
    instances.forEach(function (instance) {
      var m = instance.matrix;
      var position = instance.primitive.getAttribute("POSITION");
      for (var v = 0; v < instance.vertexCount; v++) {
        position.getElement(v, scratch);
        var x = scratch[0];
        var y = scratch[1];
        var z = scratch[2];
        var o = (instance.vertexBase + v) * 3;
        world[o] = m[0] * x + m[4] * y + m[8] * z + m[12];
        world[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        world[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      var indexArray = instance.indices.getArray();
      for (var t = 0; t < instance.triangleCount * 3; t++) {
        triangles[instance.triangleBase * 3 + t] = indexArray[t] + instance.vertexBase;
      }
    });

    var visible = new Uint8Array(triangleTotal);
    var depth = new Float32Array(resolution * resolution);
    var ids = new Int32Array(resolution * resolution);
    var px = new Float32Array(vertexTotal);
    var py = new Float32Array(vertexTotal);
    var pz = new Float32Array(vertexTotal);

    fibonacciDirections(directionCount).forEach(function (direction) {
      var helper = Math.abs(direction[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      var u = normalise(cross(helper, direction));
      var v = cross(direction, u);

      var minU = Infinity;
      var maxU = -Infinity;
      var minV = Infinity;
      var maxV = -Infinity;
      for (var i = 0; i < vertexTotal; i++) {
        var x = world[i * 3];
        var y = world[i * 3 + 1];
        var z = world[i * 3 + 2];
        var a = x * u[0] + y * u[1] + z * u[2];
        var b = x * v[0] + y * v[1] + z * v[2];
        px[i] = a;
        py[i] = b;
        pz[i] = x * direction[0] + y * direction[1] + z * direction[2];
        if (a < minU) minU = a;
        if (a > maxU) maxU = a;
        if (b < minV) minV = b;
        if (b > maxV) maxV = b;
      }
      var scale = (resolution - 2) / Math.max(maxU - minU, maxV - minV);
      for (var j = 0; j < vertexTotal; j++) {
        px[j] = (px[j] - minU) * scale + 1;
        py[j] = (py[j] - minV) * scale + 1;
      }

      depth.fill(Infinity);
      ids.fill(-1);

      for (var t = 0; t < triangleTotal; t++) {
        var i0 = triangles[t * 3];
        var i1 = triangles[t * 3 + 1];
        var i2 = triangles[t * 3 + 2];
        var x0 = px[i0], y0 = py[i0], z0 = pz[i0];
        var x1 = px[i1], y1 = py[i1], z1 = pz[i1];
        var x2 = px[i2], y2 = py[i2], z2 = pz[i2];

        // Tiny triangles can slip between pixel centres: always test the
        // centroid pixel too.
        var cx = Math.floor((x0 + x1 + x2) / 3);
        var cy = Math.floor((y0 + y1 + y2) / 3);
        var cz = (z0 + z1 + z2) / 3;
        if (cx >= 0 && cx < resolution && cy >= 0 && cy < resolution) {
          var cp = cy * resolution + cx;
          if (cz < depth[cp] - 1e-9) {
            depth[cp] = cz;
            ids[cp] = t;
          }
        }

        var area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (Math.abs(area) < 1e-9) continue;
        var minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
        var maxX = Math.min(resolution - 1, Math.ceil(Math.max(x0, x1, x2)));
        var minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
        var maxY = Math.min(resolution - 1, Math.ceil(Math.max(y0, y1, y2)));
        var inverse = 1 / area;
        for (var yy = minY; yy <= maxY; yy++) {
          var sy = yy + 0.5;
          for (var xx = minX; xx <= maxX; xx++) {
            var sx = xx + 0.5;
            var w0 = ((x1 - sx) * (y2 - sy) - (x2 - sx) * (y1 - sy)) * inverse;
            var w1 = ((x2 - sx) * (y0 - sy) - (x0 - sx) * (y2 - sy)) * inverse;
            var w2 = 1 - w0 - w1;
            if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
            var zz = w0 * z0 + w1 * z1 + w2 * z2;
            var p = yy * resolution + xx;
            if (zz < depth[p] - 1e-9) {
              depth[p] = zz;
              ids[p] = t;
            }
          }
        }
      }

      for (var q = 0; q < ids.length; q++) {
        if (ids[q] >= 0) visible[ids[q]] = 1;
      }
    });

    // Keep triangles that touch a visible vertex, so no cracks open up.
    var touched = new Uint8Array(vertexTotal);
    for (var t2 = 0; t2 < triangleTotal; t2++) {
      if (!visible[t2]) continue;
      touched[triangles[t2 * 3]] = 1;
      touched[triangles[t2 * 3 + 1]] = 1;
      touched[triangles[t2 * 3 + 2]] = 1;
    }

    var kept = 0;
    instances.forEach(function (instance) {
      var source = instance.indices.getArray();
      var out = [];
      for (var t = 0; t < instance.triangleCount; t++) {
        var g = (instance.triangleBase + t) * 3;
        var keep =
          visible[instance.triangleBase + t] ||
          touched[triangles[g]] ||
          touched[triangles[g + 1]] ||
          touched[triangles[g + 2]];
        if (keep) out.push(source[t * 3], source[t * 3 + 1], source[t * 3 + 2]);
      }
      kept += out.length / 3;
      var typed = vertexTotal > 65535 || instance.vertexCount > 65535 ? new Uint32Array(out) : new Uint16Array(out);
      instance.indices.setArray(typed);
    });

    console.log("Exterior cull: " + triangleTotal + " -> " + kept + " triangles (" +
      Math.round((kept / triangleTotal) * 100) + "% kept, " + directionCount + " views)");
  };
}
