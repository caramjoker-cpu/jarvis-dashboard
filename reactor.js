'use strict';
// Dessin unique à haute résolution. Seule la composition des deux voiles
// est animée, afin de laisser le processeur au repos en mode horloge.
(() => {
  const orb = $('sphere');
  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { sin, cos, sqrt, PI } = Math;

  function layer() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 840;
    const ctx = canvas.getContext('2d');
    ctx.translate(420, 420);
    ctx.scale(3, 3);
    orb.append(canvas);
    return ctx;
  }

  function bloom(ctx, x, y, radius, color) {
    const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
    fill.addColorStop(0, color);
    fill.addColorStop(1, color.slice(0, 7) + '00');
    ctx.fillStyle = fill;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  const glass = layer();
  bloom(glass, 0, 0, 140, '#5ef4db44');
  const pearl = glass.createRadialGradient(0, 0, 0, 0, 0, 100);
  for (const [stop, color] of [
    [0, '#061725c4'],
    [0.68, '#082235b6'],
    [0.9, '#3eafa481'],
    [0.97, '#92fcedb0'],
    [0.994, '#c7ffedea'],
    [1, '#c2caff00'],
  ])
    pearl.addColorStop(stop, color);
  glass.fillStyle = pearl;
  glass.fillRect(-100, -100, 200, 200);
  glass.globalCompositeOperation = 'lighter';
  bloom(glass, -66, -53, 55, '#66fff368');
  bloom(glass, 54, 72, 54, '#93fdd565');
  for (let i = 0; i < 760; i++) {
    const t = random() * 2 * PI;
    const r = i < 240 ? 99 + random() ** 2 * 36 : 98 * sqrt(random());
    const size = 0.22 + random() ** 5 * 0.72;
    glass.globalAlpha = 0.15 + random() * 0.68;
    glass.fillStyle = '#d1e5ff';
    glass.beginPath();
    glass.arc(r * cos(t), r * sin(t), size, 0, 2 * PI);
    glass.fill();
  }

  // Les extrémités suivent deux méridiens de la sphère. Chaque fil
  // traverse une section différente de la nappe sinusoïdale.
  function veil(angle, phase, colors) {
    const ctx = layer();
    ctx.rotate(angle);
    const gradient = ctx.createLinearGradient(-98, 0, 98, 0);
    colors.forEach((c, i) => gradient.addColorStop(i / (colors.length - 1), c));
    ctx.strokeStyle = gradient;
    ctx.globalCompositeOperation = 'lighter';
    for (let line = 0; line < 86; line++) {
      const t = line / 85;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const a = (i * PI) / 160;
        const x = -cos(a);
        const y = sin(a) * (0.19 * sin(x * 3.65 + phase + 2.62 * t) + (t - 0.5) * 0.43) + 0.58 * sin(a);
        ctx.lineTo(99 * x, 99 * y);
      }
      ctx.lineWidth = line % 7 === 0 ? 0.62 : 0.34;
      ctx.globalAlpha = 0.14 + 0.29 * sin(t * PI) ** 2;
      ctx.stroke();
    }
  }
  veil(0.06, 1.81, ['#62ddff', '#b6e6ff', '#76efcb', '#92fcb6']);
  veil(-3.04, 4.72, ['#dbe2ff', '#8dffee', '#99ecc7', '#a8dfff']);
})();
