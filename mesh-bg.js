(function () {
  const canvas = document.getElementById('mesh-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, pts = [], cols = 0, rows = 0;
  let pointer = { x: -9999, y: -9999 };

  function build() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = Math.max(window.innerHeight, 900);
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const step = W < 640 ? 115 : 145;
    cols = Math.ceil(W / step) + 2;
    rows = Math.ceil(H / step) + 2;
    pts = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const edge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
        const jx = edge ? 0 : (Math.sin(r * 12.7 + c * 31.1) * 0.38) * step;
        const jy = edge ? 0 : (Math.cos(r * 19.3 + c * 17.9) * 0.38) * step;
        pts.push({
          bx: (c - 0.5) * step + jx,
          by: (r - 0.5) * step + jy,
          x: 0, y: 0,
          ph: (r * 1.7 + c * 2.3) % (Math.PI * 2),
          sp: 0.25 + ((r * 7 + c * 13) % 11) * 0.03,
          amp: edge ? 0 : 12 + ((r * 3 + c * 5) % 9)
        });
      }
    }
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    for (const p of pts) {
      p.x = p.bx + Math.sin(t * p.sp + p.ph) * p.amp;
      p.y = p.by + Math.cos(t * p.sp * 0.8 + p.ph) * p.amp;
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = pts[r * cols + c];
        const b = pts[r * cols + c + 1];
        const d = pts[(r + 1) * cols + c];
        const e = pts[(r + 1) * cols + c + 1];
        const tris = ((r + c) % 2 === 0) ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]];
        for (const tri of tris) {
          const cx = (tri[0].x + tri[1].x + tri[2].x) / 3;
          const cy = (tri[0].y + tri[1].y + tri[2].y) / 3;
          const nx = cx / W, ny = cy / H;
          const pd = Math.hypot(cx - pointer.x, cy - pointer.y);
          const pGlow = Math.max(0, 1 - pd / 280) * 0.09;
          const shade = (Math.sin(cx * 0.011 + cy * 0.008) * 0.5 + 0.5);
          const rr = Math.round(14 + nx * 16 + shade * 14 + pGlow * 60);
          const gg = Math.round(18 + (1 - ny) * 20 + shade * 18 + pGlow * 180);
          const bb = Math.round(28 + nx * 36 + shade * 24 + pGlow * 220);
          ctx.fillStyle = `rgba(${rr},${gg},${bb},0.58)`;
          ctx.beginPath();
          ctx.moveTo(tri[0].x, tri[0].y);
          ctx.lineTo(tri[1].x, tri[1].y);
          ctx.lineTo(tri[2].x, tri[2].y);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = pGlow > 0.01 ? `rgba(85,190,232,${0.14 + pGlow})` : 'rgba(255,255,255,0.035)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }
  }

  let raf = 0;
  function loop(ms) {
    draw(ms * 0.001);
    raf = requestAnimationFrame(loop);
  }
  build();
  draw(0);
  if (!reduced) {
    window.addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
    raf = requestAnimationFrame(loop);
  }
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { build(); if (reduced) draw(0); }, 120); });
})();
