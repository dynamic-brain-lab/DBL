/* A brain drawn like an old anatomical pen-and-ink study: side view (front = right), sepia ink,
   hatching that wraps around the gyri, a cerebellum with fine folia, the brainstem, and faint
   construction circles and lines behind it.
   Shared by the hero network and the research illustrations. Everything is in "brain units":
   the cranium is the unit circle around (0,0), so the cerebrum spans about x -0.9…0.85, y -0.86…0.36.
   Drawn once per size and colour, then cached as an image. */
(function () {
  /* cerebrum outline as cubic segments, so it can be both a path and a list of points */
  const START = [0.80, 0.02];
  const SEGS = [
    [0.86, -0.45, 0.45, -0.86, -0.05, -0.86],
    [-0.55, -0.86, -0.90, -0.45, -0.88, 0.02],
    [-0.87, 0.22, -0.70, 0.30, -0.50, 0.24],
    [-0.30, 0.22, -0.15, 0.36, 0.10, 0.36],
    [0.35, 0.36, 0.50, 0.26, 0.55, 0.18],
    [0.62, 0.12, 0.74, 0.12, 0.80, 0.02],
  ];
  function brainPath(c) {
    c.beginPath(); c.moveTo(START[0], START[1]);
    for (const s of SEGS) c.bezierCurveTo(s[0], s[1], s[2], s[3], s[4], s[5]);
    c.closePath();
  }
  function outlinePoints(per) {
    const pts = []; let [x0, y0] = START;
    for (const s of SEGS) {
      for (let k = 0; k < per; k++) {
        const t = k / per, u = 1 - t;
        pts.push([u * u * u * x0 + 3 * u * u * t * s[0] + 3 * u * t * t * s[2] + t * t * t * s[4],
                  u * u * u * y0 + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5]]);
      }
      x0 = s[4]; y0 = s[5];
    }
    return pts;
  }
  const OUTLINE = outlinePoints(40);
  /* point-in-cerebrum test (even-odd on the sampled outline) */
  function inside(x, y) {
    let c = false;
    for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
      const [xi, yi] = OUTLINE[i], [xj, yj] = OUTLINE[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  /* cerebellum and brainstem */
  const CB = { x: -0.50, y: 0.31, rx: 0.31, ry: 0.17, rot: -0.18 };
  function cerebellumPath(c) { c.beginPath(); c.ellipse(CB.x, CB.y, CB.rx, CB.ry, CB.rot, 0, 6.2832); }
  function stemPath(c) {
    c.beginPath(); c.moveTo(-0.24, 0.26);
    c.bezierCurveTo(-0.24, 0.42, -0.27, 0.54, -0.29, 0.70); c.lineTo(-0.13, 0.70);
    c.bezierCurveTo(-0.11, 0.56, -0.08, 0.44, -0.04, 0.30); c.closePath();
  }

  /* the fold pattern: sulci are the zero contour of this field. Built on elliptical "rings"
     around the insula so the upper gyri sweep from front to back along the dome, as in the
     drawing, broken up by transverse folds. */
  function field(x, y) {
    const dx = x / 0.95, dy = (y - 0.55) / 1.25;
    const r = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
    const u = r + 0.05 * Math.sin(7 * th + 2 * r) + 0.035 * Math.sin(15 * th + 4 * r + 1);
    return Math.sin(33 * u + 2.1 * Math.sin(5 * th + 7 * r))
      + 0.95 * Math.sin(10 * th + 3.5 * Math.sin(8 * r + th) + 0.4)
      + 0.2 * Math.sin(23 * (dx - .6 * dy) + 2);
  }

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* a hand-drawn line through points: smoothed, with a little wobble, drawn in passes */
  function inkLine(c, pts, w, style, R, wob, passes, closed) {
    for (let p = 0; p < (passes || 1); p++) {
      const q = pts.map(([x, y]) => [x + (R() - .5) * wob, y + (R() - .5) * wob]);
      if (closed) q.push(q[0], q[1]);
      c.beginPath(); c.moveTo(q[0][0], q[0][1]);
      for (let i = 1; i < q.length - 1; i++) {
        const mx = (q[i][0] + q[i + 1][0]) / 2, my = (q[i][1] + q[i + 1][1]) / 2;
        c.quadraticCurveTo(q[i][0], q[i][1], mx, my);
      }
      c.strokeStyle = style; c.lineWidth = w * (p ? .55 : 1); c.stroke();
    }
  }

  /* Draw the brain into a context whose transform is already in brain units.
     px = one screen pixel in brain units. o = { ink:[r,g,b], paper:[r,g,b] or null, alpha, detail } */
  function drawBrain(c, px, o) {
    const ink = o.ink, a = o.alpha == null ? 1 : o.alpha, det = o.detail == null ? 1 : o.detail;
    const I = (al) => `rgba(${ink[0]},${ink[1]},${ink[2]},${Math.max(0, Math.min(1, al * a))})`;
    const P = o.paper && ((al) => `rgba(${o.paper[0]},${o.paper[1]},${o.paper[2]},${al})`);
    const R = rng(4242);
    c.lineCap = 'round'; c.lineJoin = 'round';
    const lw = (k) => Math.max(px * .6, k * px);

    /* hatch a region: short strokes, denser where shade is higher */
    const hatch = (clip, box, shade, dir, n, len, w, al) => {
      c.save(); clip(c); c.clip();
      c.beginPath();
      for (let k = 0; k < n; k++) {
        const x = box[0] + R() * (box[2] - box[0]), y = box[1] + R() * (box[3] - box[1]);
        const s = shade(x, y); if (R() > s) continue;
        const [ux, uy] = dir(x, y), l = len * (.6 + .8 * R());
        c.moveTo(x - ux * l / 2, y - uy * l / 2); c.lineTo(x + ux * l / 2, y + uy * l / 2);
      }
      c.strokeStyle = I(al); c.lineWidth = w; c.stroke(); c.restore();
    };

    /* ---- brainstem ---- */
    if (P) { stemPath(c); c.fillStyle = P(1); c.fill(); }
    hatch(stemPath, [-.3, .26, -.03, .72], (x) => .25 + 1.6 * Math.max(0, -.16 - x) / .13 + (x > -.1 ? .5 : 0),
      () => [0.15, 1], 1400 * det, .07, lw(.7), .55);
    stemPath(c); c.save(); c.clip();
    for (let k = 0; k < 5; k++) { const x = -.25 + k * .03; inkLine(c, [[x, .3], [x - .01, .45], [x - .03, .7]], lw(.6), I(.28), R, px * 1.5); }
    c.restore();
    inkLine(c, [[-.24, .26], [-.245, .42], [-.27, .56], [-.29, .72]], lw(1.4), I(.85), R, px * 1.2, 2);
    inkLine(c, [[-.04, .30], [-.08, .44], [-.11, .56], [-.13, .72]], lw(1.4), I(.85), R, px * 1.2, 2);

    /* ---- cerebellum: fine parallel folia following its curve ---- */
    if (P) { cerebellumPath(c); c.fillStyle = P(1); c.fill(); }
    c.save(); cerebellumPath(c); c.clip();
    c.translate(CB.x, CB.y); c.rotate(CB.rot);
    const nf = Math.round(16 + 8 * det);
    for (let k = 0; k <= nf; k++) {
      const yy = -CB.ry * 1.3 + 2.4 * CB.ry * k / nf, bow = .07 + .02 * Math.sin(k * 1.7);
      const pts = []; for (let t = -1.1; t <= 1.1001; t += .1) pts.push([t * CB.rx, yy + bow * (1 - t * t) - .02 * t]);
      inkLine(c, pts, lw(k % 3 ? .7 : 1.1), I(.35 + .45 * k / nf), R, px * 1.2);
    }
    c.restore();
    hatch(cerebellumPath, [-.86, .22, -.24, .6], (x, y) => Math.max(0, (y - .36) * 4.5 + (-.45 - x) * 1.2),
      () => [.8, .6], 1600 * det, .045, lw(.6), .55);
    c.save(); c.translate(CB.x, CB.y); c.rotate(CB.rot);
    const cbo = []; for (let t = 0; t < 6.283; t += .2) cbo.push([CB.rx * Math.cos(t), CB.ry * Math.sin(t)]);
    inkLine(c, cbo, lw(1.3), I(.85), R, px * 1.4, 2, true);
    c.restore();

    /* ---- cerebrum ---- */
    if (P) {
      brainPath(c); c.fillStyle = P(1); c.fill();
    }
    /* the fold contours (marching squares over the cerebrum's box) */
    const gx0 = -.92, gy0 = -.9, gx1 = .86, gy1 = .4, n = Math.round(150 + 90 * det),
      m = Math.round(n * (gy1 - gy0) / (gx1 - gx0)), hx = (gx1 - gx0) / n, hy = (gy1 - gy0) / m;
    const val = []; for (let j = 0; j <= m; j++) { const row = []; for (let i = 0; i <= n; i++) row.push(field(gx0 + i * hx, gy0 + j * hy)); val.push(row); }
    const segs = [];
    const lerp = (x0, y0, a0, x1, y1, a1) => { const t = a0 / (a0 - a1); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const x = gx0 + i * hx, y = gy0 + j * hy, A = val[j][i], B = val[j][i + 1], C = val[j + 1][i + 1], D = val[j + 1][i], pts = [];
      if ((A > 0) !== (B > 0)) pts.push(lerp(x, y, A, x + hx, y, B));
      if ((B > 0) !== (C > 0)) pts.push(lerp(x + hx, y, B, x + hx, y + hy, C));
      if ((C > 0) !== (D > 0)) pts.push(lerp(x + hx, y + hy, C, x, y + hy, D));
      if ((D > 0) !== (A > 0)) pts.push(lerp(x, y + hy, D, x, y, A));
      if (pts.length >= 2) segs.push(pts[0], pts[1]); if (pts.length === 4) segs.push(pts[2], pts[3]);
    }
    /* light from the upper front: shade grows toward the back and the underside */
    const inv = o.invert ? -1 : 1, light = (x, y) => Math.max(0, Math.min(1, .5 + inv * (.55 * y - .3 * x)));
    c.save(); brainPath(c); c.clip();
    /* form hatching: strokes run across each gyrus (along the field's gradient), dense in the
       shadowed flank of every fold and in the shadowed part of the brain */
    {
      const e = 1e-3; c.beginPath();
      const N = Math.round(42000 * det);
      for (let k = 0; k < N; k++) {
        const x = gx0 + R() * (gx1 - gx0), y = gy0 + R() * (gy1 - gy0);
        if (!inside(x, y)) continue;
        const f = field(x, y), gxv = (field(x + e, y) - f) / e, gyv = (field(x, y + e) - f) / e, gl = Math.hypot(gxv, gyv) || 1;
        const ux = gxv / gl, uy = gyv / gl;
        /* the side of the fold that faces away from the light */
        const facing = inv * (ux * -.45 + uy * .9) * Math.sign(f || 1), near = Math.max(0, 1 - Math.abs(f) / 1.1);
        const s = Math.pow(near, 1.4) * (.25 + .75 * Math.max(0, facing)) + .22 * Math.max(0, light(x, y) - .35);
        if (R() > s) continue;
        const l = .012 + .016 * R();
        c.moveTo(x - ux * l / 2, y - uy * l / 2); c.lineTo(x + ux * l / 2, y + uy * l / 2);
      }
      c.strokeStyle = I(.5); c.lineWidth = lw(.6); c.stroke();
    }
    /* overall shadow wash with long parallel strokes toward the back and the underside */
    hatch(brainPath, [gx0, gy0, gx1, gy1], (x, y) => Math.max(0, light(x, y) - .45) * 1.6,
      () => [.86, -.5], 2600 * det, .09, lw(.5), .35);
    /* the sulci themselves: a firm line plus a lighter echo */
    const strokeSegs = (dx, dy, style, w) => {
      c.beginPath();
      for (let k = 0; k < segs.length; k += 2) { c.moveTo(segs[k][0] + dx, segs[k][1] + dy); c.lineTo(segs[k + 1][0] + dx, segs[k + 1][1] + dy); }
      c.strokeStyle = style; c.lineWidth = w; c.stroke();
    };
    strokeSegs(0, 0, I(.85), lw(1.5));
    strokeSegs(-.7 * px, -.9 * px, I(.35), lw(.7));
    if (P) strokeSegs(1.2 * px, 1.5 * px, P(.55), lw(1.1));
    /* landmarks: lateral (Sylvian) fissure, with the temporal lobe shaded beneath it, and the central sulcus */
    const sylv = [[.58, .17], [.42, .09], [.24, .05], [.04, .0], [-.16, -.05], [-.32, -.12], [-.40, -.2]];
    hatch((cc) => { cc.beginPath(); cc.moveTo(.6, .17); sylv.forEach(p => cc.lineTo(p[0], p[1] + .002)); cc.lineTo(-.42, .1); cc.lineTo(.2, .2); cc.closePath(); },
      [-.45, -.25, .62, .22], () => .55, () => [.55, -.84], 1400 * det, .05, lw(.6), .5);
    inkLine(c, sylv, lw(2.4), I(.95), R, px * 1.2, 2);
    const cen = []; for (let t = 0; t <= 1.0001; t += .1) cen.push([.04 + .17 * t + Math.sin(t * 13) * .018, -.88 + .86 * t]);
    inkLine(c, cen, lw(1.9), I(.9), R, px * 1.2, 2);
    /* a dark rim just inside the outline for volume */
    brainPath(c); c.strokeStyle = I(.16); c.lineWidth = .05; c.stroke();
    c.restore();
    /* the outline: a confident line with a looser second pass */
    inkLine(c, OUTLINE.filter((_, i) => i % 3 === 0), lw(1.8), I(.95), R, px * 1.6, 2, true);
  }

  /* faint construction geometry, as in old proportion studies: circles, axes, diagonals and
     small rings where they cross. cx,cy,r in brain units. */
  function drawConstruction(c, px, ink, alpha, cx, cy, r) {
    const I = (al) => `rgba(${ink[0]},${ink[1]},${ink[2]},${al * alpha})`;
    const R = rng(77);
    c.lineCap = 'round';
    const ring = (x, y, rr, w, al) => { c.beginPath(); c.arc(x + (R() - .5) * px, y + (R() - .5) * px, rr, 0, 6.2832); c.strokeStyle = I(al); c.lineWidth = w * px; c.stroke(); };
    const line = (x0, y0, x1, y1, w, al) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = I(al); c.lineWidth = w * px; c.stroke(); };
    ring(cx, cy, r, 1.1, .55); ring(cx, cy, r * 1.012, .6, .3); ring(cx, cy, r * .62, .8, .35);
    const L = r * 1.18;
    line(cx - L, cy, cx + L, cy, .8, .4); line(cx, cy - L, cx, cy + L, .8, .4);
    const d = r * .707;
    line(cx - L * .8, cy - L * .8, cx + L * .8, cy + L * .8, .6, .28); line(cx - L * .8, cy + L * .8, cx + L * .8, cy - L * .8, .6, .28);
    /* an inscribed square and its tangent lines */
    c.beginPath(); c.rect(cx - d, cy - d, 2 * d, 2 * d); c.strokeStyle = I(.25); c.lineWidth = .6 * px; c.stroke();
    line(cx - L, cy - r, cx + L, cy - r, .5, .22); line(cx - L, cy + r, cx + L, cy + r, .5, .22);
    for (const [x, y] of [[cx + r, cy], [cx - r, cy], [cx, cy - r], [cx, cy + r], [cx + d, cy - d], [cx - d, cy + d], [cx + d, cy + d], [cx - d, cy - d]]) ring(x, y, r * .035, .8, .5);
    /* a few tick marks along the horizontal axis */
    for (let k = -6; k <= 6; k++) { const x = cx + k * r / 6; line(x, cy - r * .02, x, cy + r * .02, .7, .4); }
  }

  /* cached renders: the whole plate (construction + brain) as an image, for a given size and style */
  const cache = {};
  function render(r, style) {
    const d = Math.min(devicePixelRatio || 1, 2), key = Math.round(r) + '@' + d + ':' + style.key;
    if (cache[key]) return cache[key];
    const X0 = style.box[0], Y0 = style.box[1], X1 = style.box[2], Y1 = style.box[3];
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((X1 - X0) * r * d); cv.height = Math.ceil((Y1 - Y0) * r * d);
    const c = cv.getContext('2d'); c.setTransform(r * d, 0, 0, r * d, -X0 * r * d, -Y0 * r * d);
    const px = 1 / r;
    if (style.construction) drawConstruction(c, px, style.ink, style.construction, -0.04, -0.12, 1.08);
    drawBrain(c, px, style);
    return cache[key] = { cv, X0, Y0, d };
  }
  function draw(ctx, cx, cy, r, style) {
    const h = render(r, style);
    ctx.drawImage(h.cv, cx + h.X0 * r, cy + h.Y0 * r, h.cv.width / h.d, h.cv.height / h.d);
  }

  window.DBLBrain = { brainPath, cerebellumPath, stemPath, inside, drawBrain, drawConstruction, render, draw, rng, inkLine, CB };
})();
