'use strict';
// Sculpture paramétrique. Chaque point porte une normale, une intensité
// et une articulation. Le rendu logiciel fonctionne aussi sans WebGL.
function catCloud() {
  const { sin, cos, PI, sqrt, exp, abs, pow } = Math;
  const points = [];
  let seed = 812;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bell = (a, b) => exp(-(a * a + b * b));
  const tau = PI * 2;
  function add(x, y, z, nx, ny, nz, power, part = 0, tone = 0) {
    points.push(x, y, z, nx, ny, nz, power, part, tone);
  }
  function skin(n, fn, part = 0, fur = 0.028) {
    for (let i = 0; i < n; i++) {
      const u = rand(),
        v = rand();
      const [x, y, z, lum = 1, tone = 0] = fn(u, v);
      const p = fn(u + 0.0001, v),
        q = fn(u, v + 0.0001);
      const a = p[0] - x,
        b = p[1] - y,
        c = p[2] - z,
        d = q[0] - x,
        e = q[1] - y,
        f = q[2] - z;
      let nx = b * f - c * e,
        ny = c * d - a * f,
        nz = a * e - b * d;
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length;
      ny /= length;
      nz /= length;
      const offset = fur * (rand() - 0.35) * (rand() < 0.035 ? 4 : 1);
      add(
        x + nx * offset,
        y + ny * offset,
        z + nz * offset,
        nx,
        ny,
        nz,
        lum * (0.54 + rand() * 0.65 + rand() ** 14 * 1.1),
        part,
        tone,
      );
    }
  }
  function ball(n, center, r, part = 0, lum = 1, tone = 0) {
    skin(
      n,
      (u, v) => {
        const a = tau * u,
          b = 2 * v - 1,
          s = sqrt(Math.max(0, 1 - b * b));
        return [
          center[0] + r[0] * s * sin(a),
          center[1] + r[1] * b,
          center[2] + r[2] * s * cos(a),
          lum,
          tone,
        ];
      },
      part,
      part === 1 ? 0.018 : 0.032,
    );
  }
  function curve(rows, h) {
    const i = Math.max(0, Math.min(rows.length - 2, Math.floor(h))),
      t = h - i;
    const a = rows[Math.max(0, i - 1)],
      b = rows[i],
      c = rows[i + 1],
      d = rows[Math.min(rows.length - 1, i + 2)];
    return b.map(
      (v, k) =>
        v +
        0.5 *
          t *
          (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))),
    );
  }
  // Pelage du poitrail, du cou et des flancs.
  const torso = [
    [0.08, 0.38, 0.48, -0.55],
    [0.35, 0.86, 1, -0.51],
    [1.12, 0.98, 1.3, -0.48],
    [1.75, 0.83, 1.15, -0.27],
    [2.46, 0.75, 0.9, 0.09],
    [2.96, 0.68, 0.69, 0.32],
    [3.6, 0.59, 0.56, 0.47],
  ];
  skin(
    53000,
    (u, v) => {
      const [y, rx, rz, z] = curve(torso, v * (torso.length - 1)),
        a = u * tau;
      const x = sin(a) * rx;
      const bib = cos(a) > 0.5 && y > 1.65 + abs(x) * 1.3;
      return [x, y, z + rz * cos(a), bib ? 1.32 : 0.76 + 0.2 * cos(14 * y + sin(a * 5)), bib ? 0.25 : 0];
    },
    0,
    0.062,
  );
  for (const side of [-1, 1]) {
    ball(18500, [side * 0.76, 0.91, -0.64], [0.56, 0.84, 0.99], 0, 0.87);
    ball(4800, [side * 0.85, 0.215, 0.1], [0.39, 0.19, 0.64]);
    const leg = [
      [0.16, 0.22, 0.46, 0.91],
      [0.5, 0.2, 0.43, 0.83],
      [1.25, 0.214, 0.45, 0.71],
      [1.8, 0.26, 0.49, 0.5],
      [2.45, 0.31, 0.43, 0.26],
      [2.8, 0.21, 0.38, 0.23],
    ];
    skin(11500, (u, v) => {
      const [y, r, x, z] = curve(leg, v * 5);
      return [side * x + r * sin(u * tau), y, z + 1.18 * r * cos(u * tau), 0.95 + 0.2 * sin(y * 13)];
    });
    ball(4200, [side * 0.45, 0.195, 1.02], [0.29, 0.194, 0.38], 0, 1.2);
    for (let k = -1; k <= 1; k++)
      ball(750, [side * 0.45 + k * 0.145, 0.135, 1.29 - 0.05 * abs(k)], [0.12, 0.125, 0.17], 0, 1.3);
  }
  // Coordonnées du crâne relatives au centre de rotation du cou.
  skin(
    47000,
    (u, v) => {
      const a = u * tau,
        y = 2 * v - 1,
        s = sqrt(Math.max(0, 1 - y * y));
      const x = s * sin(a) * (1.02 + 0.09 * bell((y + 0.22) * 5, 0));
      let z = 0.87 * s * cos(a),
        p = 1;
      if (z > 0) {
        const dx = abs(x) - 0.415,
          dy = y - 0.045;
        const eye = bell(dx / 0.267, dy / 0.194);
        const stripes = bell((y - 0.6) / 0.44, x / 0.54) * Math.max(0, cos(x * 26 + sin(x * 4) * y * 3));
        z +=
          0.17 * bell(x / 0.22, (y + 0.16) / 0.5) + 0.086 * bell(dx / 0.32, (dy - 0.19) / 0.14) - 0.14 * eye;
        p = 1 - 0.78 * eye - 0.72 * stripes + 0.35 * bell(x / 0.42, (y + 0.38) / 0.3);
        if (y < 0.03 && abs(x) > 0.63) p *= 0.76 + 0.24 * cos(y * 33 + x * x * 7);
      }
      return [x, 0.89 * y, z, p];
    },
    1,
    0.04,
  );
  ball(4400, [0, -0.55, 0.61], [0.37, 0.21, 0.29], 1, 1.25);
  for (const side of [-1, 1]) {
    // Oreilles triangulaires concaves et lignes de lumière sur le bord.
    skin(
      9600,
      (u, v) => {
        const h = 1 - Math.sqrt(Math.max(0, 1 - v)),
          a = tau * u,
          front = cos(a);
        return [
          side * (0.622 + 0.32 * h + (1 - h) * 0.405 * sin(a)),
          0.52 + h * 0.83 - 0.17 * (1 - h) * sin(a),
          -0.04 + (1 - h) * (0.39 * front - (front > 0 ? 0.27 * front ** 6 : 0)) + 0.105 * h,
          front > 0.69 ? 0.62 : 1.28,
          front > 0.69 ? -0.96 : 0,
        ];
      },
      1,
      0.024,
    );
    ball(4600, [side * 0.192, -0.363, 0.87], [0.26, 0.205, 0.207], 1, 1.17);
    // Iris en amande, pupille verticale, reflet et ligne des paupières.
    skin(
      3900,
      (u, v) => {
        const x = (u - 0.5) * 0.51,
          b = (v - 0.5) * 2,
          s = 1 - (x / 0.256) ** 2;
        const y = 0.158 * b * s + 0.23 * x;
        const dark = abs(x) < 0.042 * (1 - b * b) + 0.01;
        const glint = bell((x + 0.06 * side) / 0.036, (y - 0.058) / 0.03);
        return [
          side * (0.409 + x),
          y + 0.034,
          0.83 - 0.42 * x + 0.074 * s * (1 - b * b),
          glint > 0.32 ? 3 : dark ? 0.028 : abs(b) > 0.94 ? 0.1 : 1.6 - 0.42 * b,
          glint > 0.32 ? 2 : 1,
        ];
      },
      2,
      0,
    );
    for (let k = 0; k < 6; k++) {
      for (let j = 0; j < 175; j++) {
        const t = j / 175;
        add(
          side * (0.24 + (0.94 + 0.26 * rand() ** 8) * t),
          -0.345 - k * 0.027 + t * (0.4 - 0.111 * k) - 0.14 * t * t,
          1.06 - 0.22 * t,
          0.5,
          0.5,
          0.5,
          (1 - t) * 1.9,
          1,
          0.65,
        );
      }
    }
  }
  skin(
    1550,
    (u, v) => [(u - 0.5) * (0.055 + v * 0.262), -0.334 + 0.134 * v, 1.104 + 0.019 * sin(u * PI), 0.9, -1],
    1,
    0,
  );
  const tail = [
    [-0.42, 0.51, -1.4],
    [-1.32, 0.42, -1.32],
    [-1.78, 0.32, -0.35],
    [-1.65, 0.24, 0.68],
    [-1.21, 0.222, 1.31],
    [-0.65, 0.245, 1.72],
    [0.05, 0.34, 1.83],
    [0.33, 0.5, 1.73],
  ];
  skin(
    21400,
    (u, v) => {
      const [x, y, z] = curve(tail, v * 7),
        next = curve(tail, v * 7 + 0.001);
      const a = Math.atan2(next[2] - z, next[0] - x);
      const r = (0.187 + 0.037 * sin(v * PI)) * Math.min(1, Math.sqrt(Math.max(0, 1 - v) * 17));
      return [
        x + r * sin(a) * cos(tau * u),
        y + r * sin(tau * u),
        z - r * cos(a) * cos(tau * u),
        0.87 + 0.28 * cos(v * 42),
      ];
    },
    3,
    0.058,
  );
  return new Float32Array(points);
}
let projection = null,
  cloud = null;
function mountKishtaProjection() {
  projection?.destroy();
  projection = null;
  const canvas = $('kishta-canvas');
  if (!canvas) return;
  cloud ??= catCloud();
  const ctx = canvas.getContext('2d', { alpha: true });
  const w = canvas.width,
    frame = ctx.createImageData(w, w),
    rgba = frame.data;
  const depth = new Float32Array(w * w),
    power = new Float32Array(w * w),
    tone = new Float32Array(w * w);
  let yaw = 0.56 - (kishta.angle * Math.PI) / 2,
    target = yaw,
    drag = null,
    elapsed = 0,
    frameId,
    previous = 0,
    shown = true;
  const frozen = () => kishtaPaused;
  function draw() {
    depth.fill(-20);
    power.fill(0);
    rgba.fill(0);
    const t = elapsed / 1000;
    const tilt = -0.13,
      ct = Math.cos(tilt),
      st = Math.sin(tilt);
    const angle = yaw + 0.072 * Math.sin(t * 0.68),
      c = Math.cos(angle),
      s = Math.sin(angle);
    const head = -0.4 + 0.16 * Math.sin(0.82 * t),
      ch = Math.cos(head),
      sh = Math.sin(head);
    const breathe = 0.034 * Math.sin(t * 2.15),
      sway = 0.29 * Math.sin(t * 1.62);
    const blink = Math.min(1, Math.abs(((t + 0.72) % 5.3) - 2.6) * 8 + 0.025);
    const scale = w / 6.15;
    for (let i = 0; i < cloud.length; i += 9) {
      let x = cloud[i],
        y = cloud[i + 1],
        z = cloud[i + 2];
      const part = cloud[i + 7],
        headPoint = part === 1 || part === 2;
      if (headPoint) {
        const old = x;
        x = ch * x + sh * z;
        z = ch * z - sh * old + 0.58;
        if (part === 2) y = 0.034 + (y - 0.034) * blink;
        y += 3.87 + breathe;
      } else if (part === 3) y += sway * Math.max(0, z - 1.28);
      else y += breathe * y * 0.24;
      const rx = c * x + s * z,
        rz = c * z - s * x;
      const ry = y * ct + rz * st;
      const sx = Math.round(w * 0.5 + rx * scale),
        sy = Math.round(w * 0.928 - ry * scale);
      if (sx < 1 || sx >= w - 1 || sy < 1 || sy >= w - 1) continue;
      const k = sx + w * sy,
        d = rz * ct - y * st;
      if (d < depth[k] - 0.048) continue;
      const nx = cloud[i + 3],
        ny = cloud[i + 4],
        nz = cloud[i + 5];
      const view = headPoint ? (ch * nz - sh * nx) * c - (ch * nx + sh * nz) * s : c * nz - s * nx;
      const edge = 1 - Math.abs(view * ct - ny * st);
      const value = cloud[i + 6] * (part === 2 ? 1.2 : 0.49 + edge * edge * 1.65 + Math.abs(ny) * 0.18);
      if (d > depth[k] + 0.048 || value > power[k]) {
        power[k] = value;
        depth[k] = d;
        tone[k] = cloud[i + 8];
      }
    }
    // Diffusion des points dans le plan de projection, sans filtre plein écran.
    for (let y = 1; y < w - 1; y++) {
      const scan = 0.86 + 0.14 * Math.cos(y * 1.64);
      for (let k = y * w + 1; k < (y + 1) * w - 1; k++) {
        const light = power[k],
          bloom = (power[k - 1] + power[k + 1] + power[k - w] + power[k + w]) * 0.17;
        if (light + bloom < 0.01) continue;
        const strength = (light * 0.86 + bloom) * scan;
        const tint = tone[k],
          blue = tint === 1;
        const mix = (k % w) / w;
        const o = k * 4;
        rgba[o] = blue ? 100 : 64 + mix * 88 + strength * 54 - tint * 49;
        rgba[o + 1] = blue ? 254 : 194 - mix * 98 + strength * 55 + tint * 65;
        rgba[o + 2] = 255;
        rgba[o + 3] = Math.min(240, (light * 0.77 + bloom) * 168);
      }
    }
    ctx.putImageData(frame, 0, 0);
  }
  function animate(now) {
    frameId = null;
    if (!shown || document.hidden) return;
    const step = Math.min(90, now - previous);
    if (step >= 52) {
      previous = now;
      if (!frozen()) elapsed += step;
      yaw += (target - yaw) * (frozen() ? 1 : 0.24);
      draw();
    }
    if (!frozen() || Math.abs(target - yaw) > 0.003) wake();
  }
  function wake() {
    if (frameId == null) frameId = requestAnimationFrame(animate);
  }
  const watcher = new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
    if (shown) wake();
  });
  watcher.observe(canvas);
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, angle: yaw };
  };
  canvas.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    yaw = target = drag.angle + ((e.clientX - drag.x) * 5) / canvas.clientWidth;
    draw();
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  document.addEventListener('visibilitychange', wake);
  draw();
  wake();
  projection = {
    turn(delta) {
      target += delta;
      if (frozen()) {
        yaw = target;
        draw();
      } else wake();
    },
    wake,
    destroy() {
      watcher.disconnect();
      cancelAnimationFrame(frameId);
      document.removeEventListener('visibilitychange', wake);
    },
  };
}
