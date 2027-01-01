'use strict';
// Sections anatomiques [hauteur, demi-largeur, profondeur, centre latéral,
// centre avant]. Le maillage est partagé par les deux vues orthographiques.
let figureCache;
function bodySurface(build) {
  if (figureCache?.build === build) return figureCache.points;
  const points = [],
    area = ['neutral', ...Object.keys(areaNames), 'shorts', 'band'];
  const [width, mass, waist] = {
    fine: [0.92, 0.84, 0.9],
    regular: [1, 1, 1],
    athletic: [1.07, 1.16, 0.98],
    large: [1.08, 1.12, 1.18],
  }[build];
  const { cos, sin, abs, PI, exp, max, min, pow } = Math;
  const g = (a, b) => exp(-a * a - b * b);
  function section(rows, side, shape, steps = 144) {
    for (let i = 0; i < rows.length - 1; i++) {
      const a = rows[Math.max(0, i - 1)],
        b = rows[i],
        c = rows[i + 1],
        d = rows[Math.min(rows.length - 1, i + 2)];
      const n = Math.ceil((c[0] - b[0]) * 103);
      for (let j = 0; j < n; j++) {
        const t = j / n;
        const [y, rx, rz, xc, zc] = b.map(
          (v, k) =>
            v +
            0.5 *
              t *
              (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))),
        );
        for (let k = 0; k <= steps; k++) {
          const angle = (k * 2 * PI) / steps;
          const x = sin(angle),
            z = cos(angle);
          const [px, pz, zone = 'neutral'] = shape(y, rx * x, rz * z, xc, zc, x, z);
          const line = Math.floor(y * 14) !== Math.floor((y + 0.007) * 14) || k % 8 === 0;
          points.push(side * px, y, pz, area.indexOf(zone), k === 0 ? -1 : line ? 1 : 0);
        }
      }
    }
  }
  // Coloration sur le tissu du boxer, commune aux trois sections.
  function glutePatch(y, x, z) {
    return z < -0.13 && pow(abs((abs(x) - 0.378) / 0.348), 2.5) + pow(abs((y - 4.01) / 0.348), 2.4) < 1;
  }
  // Buste. Les reliefs sont définis sur la surface, pas par-dessus l’image.
  section(
    [
      [4.31, 0.66, 0.46, 0, 0],
      [4.62, 0.65, 0.455, 0, 0],
      [4.9, 0.61, 0.425, 0, 0],
      [5.28, 0.69, 0.46, 0, 0],
      [5.65, 0.85, 0.53, 0, 0],
      [6.02, 1.01, 0.578, 0, 0],
      [6.38, 1.055, 0.51, 0, 0],
      [6.58, 0.92, 0.425, 0, 0],
      [6.75, 0.54, 0.35, 0, 0],
      [6.92, 0.312, 0.31, 0, 0],
      [7.28, 0.287, 0.28, 0, 0.03],
    ],
    1,
    (y, x, z, xc, zc, u, v) => {
      const ax = abs(x),
        front = v > 0;
      let zone = 'neutral';
      const rib = g((ax - 0.49) / 0.49, (y - 6.1 - 0.12 * ax) / 0.305);
      if (front) {
        const pec = pow(abs((ax - 0.48) / 0.452), 2.6) + pow(abs((y - 6.135 - 0.13 * ax) / 0.323), 2.4);
        z +=
          mass * (0.17 * rib + 0.062 * g((ax - 0.46) / 0.34, (y - 6) / 0.13)) -
          0.062 * g(ax / 0.044, (y - 6.11) / 0.42);
        if (pec < 1 && y < 6.45 + 0.03 * ax) zone = 'pec';
        for (const h of [5.66, 5.34, 5.02, 4.71]) {
          const ab = g((ax - 0.193) / 0.155, (y - h + 0.06 * ax) / 0.142);
          z += ab * 0.102 * mass;
          if (ab > 0.19 && ax > 0.018) zone = 'core';
        }
        if (ax > 0.38 && ax < 0.6 && y > 4.65 + 0.25 * ax && y < 5.68 - 0.24 * ax) {
          zone = 'core';
          z += 0.04 * cos(17 * y - 10 * ax);
        }
        z += 0.032 * g((y - 6.5 + 0.09 * cos(ax * 6)) / 0.038, ax / 0.91);
      } else {
        const spine = g(ax / 0.067, (y - 5.8) / 0.95);
        z +=
          0.085 * spine -
          0.1 * g((ax - 0.51) / 0.28, (y - 6.23) / 0.33) -
          0.07 * g((ax - 0.25) / 0.15, (y - 5.62) / 0.87);
        if (ax > 0.038 && y > 4.73 + ax * 0.77 && y < 6.85 - ax * 0.38 && ax < 0.94) zone = 'back';
        if (zone === 'back' && y > 5.49 + 1.1 * ax + 0.16 * sin(4 * ax)) zone = 'trap';
      }
      const f = min(1, max(0, (6.13 - y) / 1.45));
      return [x * (width + (waist - width) * f), z * (1 + (waist - 1) * f), zone];
    },
    224,
  );
  // Nuque et tête neutre.
  section(
    [
      [6.98, 0.12, 0.19, 0, 0.21],
      [7.08, 0.245, 0.35, 0, 0.128],
      [7.29, 0.34, 0.407, 0, 0.072],
      [7.5, 0.394, 0.43, 0, 0.041],
      [7.75, 0.365, 0.414, 0, 0.008],
      [7.928, 0.255, 0.29, 0, 0],
      [8.014, 0.06, 0.085, 0, 0],
    ],
    1,
    (y, x, z, xc, zc, u, v) => {
      const ax = abs(x);
      if (v > 0)
        z +=
          0.116 * g(x / 0.053, (y - 7.335) / 0.112) -
          0.05 * g((ax - 0.158) / 0.095, (y - 7.448) / 0.05) +
          0.031 * g((ax - 0.15) / 0.134, (y - 7.54) / 0.034) -
          0.027 * g(x / 0.125, (y - 7.2) / 0.022);
      return [x, z + zc];
    },
    112,
  );
  for (const side of [-1, 1]) {
    section(
      [
        [7.27, 0.022, 0.03, 0.365, 0.015],
        [7.395, 0.075, 0.09, 0.38, 0],
        [7.54, 0.031, 0.045, 0.367, 0],
      ],
      side,
      (y, x, z, xc, zc) => [xc + x, zc + z],
      40,
    );
    section(
      [
        [3.91, 0.127, 0.121, 1.59, 0.18],
        [4.15, 0.135, 0.145, 1.55, 0.14],
        [4.68, 0.22, 0.24, 1.43, 0.04],
        [4.94, 0.183, 0.192, 1.36, -0.043],
        [5.14, 0.176, 0.19, 1.31, -0.076],
        [5.58, 0.249, 0.305, 1.235, -0.015],
        [5.98, 0.258, 0.313, 1.17, 0.003],
        [6.32, 0.316, 0.329, 1.086, 0.008],
        [6.54, 0.233, 0.22, 1.018, 0.007],
        [6.61, 0.062, 0.1, 0.943, 0],
      ],
      side,
      (y, x, z, xc, zc, u, v) => {
        let zone = 'neutral';
        if (y > 6.04 - 0.19 * u + 0.08 * u * u) zone = 'delt';
        else if (y > 5.13 + 0.14 * abs(u)) {
          if (v > 0.18) zone = 'bi';
          else if (v < -0.05) zone = 'tri';
        }
        if (y > 4.13 + 0.16 * abs(u) && y < 4.99 - 0.14 * abs(u) && abs(u) < 0.94) zone = 'forearm';
        const bicep = 0.06 * g((y - 5.54) / 0.26, u / 0.78);
        return [xc * width + x * mass, zc + z * mass + (v > 0 ? bicep : -0.72 * bicep), zone];
      },
      104,
    );
    section(
      [
        [3.31, 0.029, 0.045, 1.661, 0.328],
        [3.4, 0.076, 0.138, 1.69, 0.294],
        [3.57, 0.102, 0.164, 1.695, 0.25],
        [3.773, 0.125, 0.18, 1.635, 0.22],
        [3.951, 0.119, 0.12, 1.592, 0.175],
      ],
      side,
      (y, x, z, xc, zc) => [xc * width + x, zc + z],
      60,
    );
    section(
      [
        [3.53, 0.022, 0.024, 1.56, 0.41],
        [3.675, 0.058, 0.068, 1.555, 0.385],
        [3.826, 0.056, 0.075, 1.59, 0.316],
      ],
      side,
      (y, x, z, xc, zc) => [xc * width + x, zc + z],
      40,
    );
    // Hanches, cuisses, mollets et chevilles.
    section(
      [
        [0.12, 0.119, 0.147, 0.647, 0],
        [0.4, 0.136, 0.164, 0.64, -0.02],
        [0.68, 0.123, 0.14, 0.622, -0.046],
        [1.13, 0.205, 0.226, 0.59, -0.068],
        [1.55, 0.256, 0.285, 0.567, -0.038],
        [1.87, 0.197, 0.191, 0.566, 0.048],
        [2.11, 0.204, 0.239, 0.55, 0.084],
        [2.31, 0.221, 0.243, 0.537, 0.066],
        [2.73, 0.334, 0.347, 0.496, 0.031],
        [3.27, 0.385, 0.414, 0.433, 0.014],
        [3.76, 0.348, 0.43, 0.393, -0.014],
      ],
      side,
      (y, x, z, xc, zc, u, v) => {
        let zone = 'neutral';
        if (y > 2.26 + abs(u) * 0.18) {
          zone = v > -0.06 ? 'quad' : 'ham';
          z +=
            v > 0
              ? 0.054 * g(u / 0.5, (y - 2.95) / 0.53) - 0.02 * g((abs(u) - 0.56) / 0.094, (y - 2.87) / 0.33)
              : 0.04 * g(u / 0.168, (y - 2.8) / 0.54);
        } else if (y > 1 + 0.23 * u && y < 1.91 - 0.17 * abs(u) && v < 0.35) zone = 'calf';
        if (v < 0) z -= 0.065 * g(u / 0.69, (y - 1.42) / 0.26);
        else z += 0.046 * g(u / 0.65, (y - 2.13) / 0.126);
        const r = 1 + (mass - 1) * min(1, y * 0.42);
        return [xc * width + x * r, zc + z * r, zone];
      },
      124,
    );
    section(
      [
        [0.026, 0.184, 0.356, 0.69, 0.19],
        [0.128, 0.195, 0.382, 0.683, 0.18],
        [0.229, 0.156, 0.286, 0.659, 0.093],
        [0.36, 0.1, 0.132, 0.634, -0.02],
      ],
      side,
      (y, x, z, xc, zc) => [xc * width + x + 0.108 * z, zc + z],
      78,
    );
    // Boxer opaque, ourlets contrastés.
    section(
      [
        [3.39, 0.405, 0.495, 0.442, 0],
        [3.46, 0.419, 0.505, 0.435, 0],
        [3.74, 0.446, 0.519, 0.392, 0],
        [3.95, 0.436, 0.498, 0.352, 0],
        [4.175, 0.437, 0.48, 0.316, 0],
        [4.44, 0.383, 0.464, 0.32, 0],
      ],
      side,
      (y, x, z, xc, zc, u, v) => {
        const f = min(1, max(0, (y - 3.39) * 2));
        return [
          (xc + x) * width * (1 + f * (waist / width - 1)),
          z * waist,
          y < 3.446 || y > 4.37 ? 'band' : glutePatch(y, xc + x, z) ? 'glute' : 'shorts',
        ];
      },
      140,
    );
  }
  section(
    [
      [3.7, 0.34, 0.479, 0, 0],
      [3.865, 0.705, 0.544, 0, 0],
      [4.11, 0.765, 0.535, 0, 0],
      [4.36, 0.727, 0.489, 0, 0],
      [4.51, 0.688, 0.479, 0, 0],
    ],
    1,
    (y, x, z) => [x * waist, z * waist, y > 4.37 ? 'band' : glutePatch(y, x, z) ? 'glute' : 'shorts'],
    180,
  );
  figureCache = { build, points: new Float32Array(points) };
  return figureCache.points;
}
function mountBody() {
  const front = $('bodyFront'),
    back = $('bodyBack');
  if (!front || !back) return;
  drawTrainingCity();
  const colors = muscleColors(activations());
  const palette = [
    '#596580',
    ...Object.keys(areaNames).map((a) => colors[a] || (a === 'glute' ? '#27253a' : '#697995')),
    '#27253a',
    '#666985',
  ];
  const rgb = palette.map((hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)));
  const pts = bodySurface(bodyBuild);
  const w = front.width,
    h = front.height;
  const ctx = front.getContext('2d'),
    buf = ctx.createImageData(w, h);
  const depth = new Float32Array(w * h),
    regions = new Map([
      [front, new Uint8Array(w * h)],
      [back, new Uint8Array(w * h)],
    ]),
    line = new Uint8Array(w * h);
  const clothFrom = 1 + Object.keys(areaNames).length;
  const lit = [false, ...Object.keys(areaNames).map((a) => !!colors[a]), false, false];
  const glow = document.createElement('canvas');
  glow.width = w;
  glow.height = h;
  const surface = glow.getContext('2d'),
    aura = ctx.createImageData(w, h);
  function show(canvas, yaw) {
    const region = regions.get(canvas);
    region.fill(0);
    aura.data.fill(0);
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    depth.fill(-3);
    const px = buf.data;
    px.fill(0);
    let lastX, lastZ;
    for (let i = 0; i < pts.length; i += 5) {
      const x = pts[i],
        y = pts[i + 1],
        z = pts[i + 2];
      const sx = w * 0.5 + (x * c + z * s) * 91,
        sy = Math.round(h * 0.97 - y * 91),
        d = z * c - x * s;
      // Relier les sommets d’une même section avant de tester la profondeur.
      if (pts[i + 4] >= 0) {
        const steps = Math.max(1, Math.ceil(Math.abs(sx - lastX)));
        for (let n = 0; n < steps; n++) {
          const mix = n / steps;
          const k = Math.round(sx + (lastX - sx) * mix) + w * sy;
          const z0 = d + (lastZ - d) * mix;
          if (z0 > depth[k]) {
            depth[k] = z0;
            region[k] = pts[i + 3];
            line[k] = pts[i + 4];
          }
          if (z0 > depth[k + w]) {
            depth[k + w] = z0;
            region[k + w] = pts[i + 3];
            line[k + w] = pts[i + 4];
          }
        }
      }
      lastX = sx;
      lastZ = d;
    }
    for (let j = 2; j < h - 2; j++)
      for (let i = 2; i < w - 2; i++) {
        const k = i + j * w,
          o = k * 4;
        if (depth[k] === -3) {
          if (depth[k - 1] === -3 || depth[k + 1] === -3) continue;
          depth[k] = (depth[k - 1] + depth[k + 1]) * 0.5;
          region[k] = region[k - 1];
          line[k] = 0;
        }
        const dx = (depth[k - 2] - depth[k + 2]) * 22,
          dy = (depth[k - 2 * w] - depth[k + 2 * w]) * 22;
        const nz = 1 / Math.sqrt(1 + dx * dx + dy * dy);
        const edge = (1 - nz) ** 2;
        const light = (0.64 - 0.24 * dy - 0.32 * dx) * nz;
        const zone = region[k],
          base = rgb[zone],
          cloth = zone >= clothFrom;
        const active = lit[zone];
        const bright = active
          ? 0.83 + light * 0.4 + 0.025 * line[k]
          : cloth
            ? 0.7 + light * 0.55
            : 0.47 + light * 0.62 + line[k] * 0.055 + 0.03 * Math.cos(j * 2.7);
        const rim = (active ? 112 : cloth ? 29 : 75) * edge;
        const border =
          zone && !cloth && [k - 1, k + 1, k - w, k + w].some((n) => region[n] !== zone && depth[n] > -3);
        for (let channel = 0; channel < 3; channel++) {
          px[o + channel] = (base[channel] * bright + rim) * (border ? 0.67 : 1);
          if (active) aura.data[o + channel] = base[channel];
        }
        px[o + 3] = 255;
        if (active) aura.data[o + 3] = 255;
      }
    // La carte de profondeur donne également la zone située sous le doigt.
    canvas.areaAt = (x, y) => Object.keys(areaNames)[region[Math.floor(x * w) + Math.floor(y * h) * w] - 1];
    const target = canvas.getContext('2d');
    target.putImageData(buf, 0, 0);
    surface.putImageData(aura, 0, 0);
    target.save();
    target.globalAlpha = 0.72;
    target.shadowColor = goldMode && !isolated ? '#ffac34' : '#fff4ea88';
    target.shadowBlur = 23;
    target.shadowOffsetX = w;
    target.globalCompositeOperation = 'destination-over';
    target.drawImage(glow, -w, 0);
    target.restore();
  }
  function update() {
    show(front, viewAngle);
    show(back, viewAngle + Math.PI);
  }
  update();
  const stage = front.parentElement;
  let anchor = null,
    pending = false;
  stage.onpointerdown = (e) => {
    if (e.target.closest('button')) return;
    stage.setPointerCapture(e.pointerId);
    anchor = [e.clientX, viewAngle, e.clientY, e.target];
  };
  stage.onpointermove = (e) => {
    if (!anchor) return;
    if (Math.abs(e.clientX - anchor[0]) < 5) return;
    viewAngle = anchor[1] + ((e.clientX - anchor[0]) * 6) / front.clientWidth;
    if (!pending) {
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        update();
      });
    }
  };
  stage.onpointerup = (e) => {
    if (!anchor || Math.hypot(anchor[0] - e.clientX, anchor[2] - e.clientY) > 6) return;
    const canvas = anchor[3],
      box = canvas.getBoundingClientRect();
    const area = canvas.areaAt?.((e.clientX - box.x) / box.width, (e.clientY - box.y) / box.height);
    if (area)
      $('bodyPanel')
        .querySelector('[data-area="' + area + '"]')
        ?.click();
  };
  stage.onlostpointercapture = () => {
    anchor = null;
  };
  for (const button of $('bodyPanel').querySelectorAll('[data-rot]'))
    button.onclick = () => {
      const step = Number(button.dataset.rot);
      viewAngle = step ? viewAngle + (step * Math.PI) / 4 : 0;
      update();
    };
}
