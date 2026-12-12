/* ==================================================================
   Quiet animated backgrounds for the sections below "Why".
   (The hero network and the Why wave field have their own code in index.html.)

   The four motifs are taken from the background images of the Active work cards:
     sensors  OPM-MEG helmet: arcs of sensors that light up in a slow sweep
     field    TMS: a figure-of-eight coil whose field rings pulse outwards
     waves    tACS: currents flowing between two electrodes, drifting in and out of phase
     traces   EEGlab: multichannel EEG traces scrolling by

   Light on purpose: one plain 2D canvas per section, no libraries, at most ~30 frames a
   second, and only while the section is on screen and the tab is visible. Visitors who
   ask for reduced motion get a single still frame. The motif sits on the right, away
   from the text, and fades out towards the left and the top and bottom edges.
   To change which section gets which motif, edit PLAN below.
================================================================== */
(() => {
  /* top: height of the motif's centre in px from the section top (negative: from the bottom);
     dx: how far left of the content column's right edge the centre sits, in motif sizes. */
  const PLAN = {
    mission:           { motif: 'waves',   top: -48,  dx: 1.25, alpha: .55 },
    research:          { motif: 'traces',  top: 240,  dx: .7 ,  alpha: .55 },
    story:             { motif: 'field',   top: 210,  dx: .9,   alpha: .65 },
    projects:          { motif: 'sensors', top: 150,  dx: .75,  alpha: .6  },
    people:            { motif: 'waves',   top: 215,  dx: 1.1,  alpha: .55 },
    network:           { motif: 'sensors', top: 150,  dx: .75,  alpha: .5  },
    'keyword-network': { motif: 'field',   top: 100,  dx: .9,   alpha: .55 },
    publications:      { motif: 'traces',  top: 215,  dx: .7 ,  alpha: .5  },
    contact:           { motif: 'waves',   top: 395,  dx: 1.1,  alpha: .55 },
  };

  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  const TEAL = '45,212,191', BLUE = '58,134,255', GREY = '186,194,214';
  const TAU = Math.PI * 2;
  const BAND = 720;                                     /* tallest canvas, in CSS px */

  /* small seeded random, so every visit draws the same picture */
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

  /* ---------------------------------------------------------------- motifs
     Each motif is set up once per size: make(w, h, cx, cy, s) returns draw(ctx, t).
     (cx, cy) is the motif's centre, s its scale in CSS pixels. */
  const MOTIFS = {

    sensors(w, h, cx, cy, s) {
      const rows = [], R0 = s * .34, R1 = s * .95, N = 6;
      for (let r = 0; r < N; r++) {
        const R = R0 + (R1 - R0) * r / (N - 1);
        const n = Math.round(9 + r * 3.2), span = Math.PI * (.62 + r * .045);
        const pts = [];
        for (let i = 0; i < n; i++) {
          const a = -Math.PI / 2 - span / 2 + span * i / (n - 1);
          pts.push({ x: cx + Math.cos(a) * R, y: cy + s * .35 + Math.sin(a) * R * .9, a, c: (r + i) % 3 ? TEAL : BLUE });
        }
        rows.push({ R, pts });
      }
      const box = Math.max(4, s * .022);
      return (c, t) => {
        c.lineWidth = 1;
        for (const { R } of rows) {              /* faint guide arcs */
          c.strokeStyle = `rgba(${BLUE},.10)`;
          c.beginPath(); c.ellipse(cx, cy + s * .35, R, R * .9, 0, Math.PI, TAU); c.stroke();
        }
        rows.forEach((row, r) => row.pts.forEach(p => {
          /* a slow sweep runs across the helmet, as if a rhythm passes under it */
          const k = .5 + .5 * Math.sin(p.a * 3 - t * 1.1 + r * .55);
          const glow = Math.pow(k, 3);
          if (glow > .2) {
            const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, box * 3.2);
            g.addColorStop(0, `rgba(${p.c},${.35 * glow})`); g.addColorStop(1, `rgba(${p.c},0)`);
            c.fillStyle = g; c.fillRect(p.x - box * 3.2, p.y - box * 3.2, box * 6.4, box * 6.4);
          }
          c.strokeStyle = `rgba(${p.c},${.28 + .5 * glow})`;
          c.strokeRect(p.x - box / 2, p.y - box / 2, box, box);
          c.fillStyle = `rgba(${p.c},${.3 + .6 * glow})`;
          c.beginPath(); c.arc(p.x, p.y, box * .18 + .4, 0, TAU); c.fill();
        }));
      };
    },

    field(w, h, cx, cy, s) {
      const r = s * .2, gap = s * .21;
      const coils = [cx - gap, cx + gap];
      return (c, t) => {
        /* soft blue glow under the coil */
        const g = c.createRadialGradient(cx, cy + r * .35, 0, cx, cy + r * .35, s * .75);
        g.addColorStop(0, `rgba(${BLUE},.22)`); g.addColorStop(1, `rgba(${BLUE},0)`);
        c.fillStyle = g; c.fillRect(cx - s, cy - s, s * 2, s * 2);
        /* field rings pulse outwards from under the coil, one pulse every few seconds */
        c.lineWidth = 1;
        for (let i = 0; i < 6; i++) {
          const u = ((t * .16 + i / 6) % 1);
          const a = Math.sin(Math.PI * u) * .3;
          c.strokeStyle = `rgba(${BLUE},${a})`;
          c.beginPath(); c.ellipse(cx, cy + r * .35, s * (.25 + .85 * u), s * (.07 + .26 * u), 0, 0, TAU); c.stroke();
        }
        /* the figure-of-eight coil: two sets of windings that brighten with each pulse */
        const beat = Math.pow(.5 + .5 * Math.sin(t * 1.0), 4);
        for (const x of coils) for (let k = 0; k < 7; k++) {
          c.strokeStyle = `rgba(${GREY},${.16 + .1 * (k / 6) + .22 * beat * (1 - k / 7)})`;
          c.beginPath(); c.arc(x, cy, r * (.42 + k * .1), 0, TAU); c.stroke();
        }
        /* handle */
        c.strokeStyle = `rgba(${GREY},.35)`; c.lineWidth = 2;
        c.beginPath(); c.moveTo(cx, cy - s * .55); c.lineTo(cx, cy - r * .1); c.stroke();
      };
    },

    waves(w, h, cx, cy, s) {
      const L = Math.min(s * 1.25, w * .46), x0 = cx - L, x1 = cx + L;
      const N = 7, rnd = rng(7), lines = [];
      for (let i = 0; i < N; i++) lines.push({ off: (i - (N - 1) / 2) * s * .055, ph: rnd() * TAU, c: i % 2 ? TEAL : BLUE });
      const amp = s * .09, step = Math.max(4, Math.round(L / 90));
      return (c, t) => {
        /* lines drift out of phase and back into step: the "nudge back to rhythm" */
        const sync = .5 + .5 * Math.cos(t * .22);
        c.lineWidth = 1.3;
        for (const ln of lines) {
          c.strokeStyle = `rgba(${ln.c},.5)`;
          c.beginPath();
          for (let x = x0; x <= x1 + .1; x += step) {
            const u = (x - x0) / (x1 - x0);
            const env = .35 + .65 * Math.sin(Math.PI * u);
            const y = cy + ln.off * (.4 + .6 * env) + amp * env * Math.sin(u * TAU * 2.2 - t * 1.4 + ln.ph * sync);
            x === x0 ? c.moveTo(x, y) : c.lineTo(x, y);
          }
          c.stroke();
        }
        /* two electrodes with a teal glow */
        for (const x of [x0, x1]) {
          const g = c.createRadialGradient(x, cy, 0, x, cy, s * .2);
          g.addColorStop(0, `rgba(${TEAL},.3)`); g.addColorStop(1, `rgba(${TEAL},0)`);
          c.fillStyle = g; c.fillRect(x - s * .2, cy - s * .2, s * .4, s * .4);
          c.strokeStyle = `rgba(${GREY},.45)`; c.lineWidth = 1;
          c.strokeRect(x - s * .045, cy - s * .1, s * .09, s * .2);
          c.strokeStyle = `rgba(${TEAL},.6)`;
          c.beginPath(); c.arc(x, cy, s * .028, 0, TAU); c.stroke();
          c.fillStyle = `rgba(232,236,246,.75)`;
          c.beginPath(); c.arc(x, cy, s * .014, 0, TAU); c.fill();
        }
      };
    },

    traces(w, h, cx, cy, s) {
      const W = Math.min(w * .62, s * 2.2), x0 = Math.max(0, cx - W / 2), x1 = Math.min(w, x0 + W);
      const N = w < 760 ? 8 : 14, gapY = s * (w < 760 ? .55 : 1.15) / N, top = cy - gapY * (N - 1) / 2;
      const rnd = rng(11), ch = [];
      for (let i = 0; i < N; i++) {
        const comps = [];
        for (let k = 0; k < 5; k++) comps.push({ f: .012 + rnd() * .07 * (k + 1) / 2, a: (rnd() * .6 + .2) / (k + 1), p: rnd() * TAU });
        ch.push({ y: top + i * gapY, comps, c: i % 3 === 0 ? TEAL : GREY });
      }
      const amp = gapY * .32, step = 3;
      return (c, t) => {
        c.lineWidth = 1;
        c.strokeStyle = `rgba(${BLUE},.16)`;          /* one-second grid lines */
        for (let x = x0 + ((-t * 40) % 140 + 140) % 140; x < x1; x += 140) {
          c.beginPath(); c.moveTo(x, top - gapY); c.lineTo(x, top + gapY * N); c.stroke();
        }
        for (const k of ch) {
          c.strokeStyle = `rgba(${k.c},${k.c === TEAL ? .55 : .38})`;
          c.beginPath();
          for (let x = x0; x <= x1; x += step) {
            const q = x + t * 40;                        /* the record scrolls to the left */
            let v = 0;
            for (const m of k.comps) v += m.a * Math.sin(q * m.f + m.p);
            const y = k.y + amp * v;
            x === x0 ? c.moveTo(x, y) : c.lineTo(x, y);
          }
          c.stroke();
        }
      };
    },
  };

  /* ---------------------------------------------------------------- engine */
  const items = [];
  let running = false, last = 0, clock = 0;

  function size(it) {
    const r = it.el.getBoundingClientRect(), w = Math.round(r.width);
    /* the canvas only covers the band where the motif is drawn (some sections are very tall);
       on phones that band is the empty space at the bottom of the section, below the text */
    const mobile = w < 760, p = it.plan;
    const h = Math.min(Math.round(r.height), mobile ? 96 : BAND);
    if (!w || !h || (w === it.w && h === it.h)) return;
    it.w = w; it.h = h;
    it.cv.width = Math.round(w * DPR); it.cv.height = Math.round(h * DPR);
    it.cv.style.height = h + 'px';
    const bottom = mobile || p.top < 0;
    it.cv.style.top = bottom ? 'auto' : '0'; it.cv.style.bottom = bottom ? '0' : 'auto';
    const s = mobile ? Math.min(w * .36, 150) : Math.min(Math.max(w * .15, 190), 250);
    const right = (w + Math.min(w, 1160)) / 2;
    const cx = mobile ? w * .5 : right - p.dx * s;
    const cy = mobile ? h - (p.motif === 'sensors' ? 30 : 48) : (p.top < 0 ? h + p.top : p.top);
    it.draw = MOTIFS[p.motif](w, h, cx, cy, s);
    paint(it);
  }

  function paint(it) {
    if (!it.draw) return;
    const c = it.ctx;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.clearRect(0, 0, it.w, it.h);
    it.draw(c, REDUCE ? 4 : clock + it.seed);
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (now - last < 33) return;                         /* about 30 frames a second is plenty */
    clock += Math.min(now - last, 100) / 1000; last = now;
    for (const it of items) if (it.on) paint(it);
  }
  function update() {
    const want = !REDUCE && !document.hidden && items.some(i => i.on);
    if (want && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
    else if (!want) running = false;
  }

  const io = new IntersectionObserver(es => {
    for (const e of es) { const it = items.find(i => i.el === e.target); if (it) it.on = e.isIntersecting; }
    update();
  }, { rootMargin: '80px 0px' });
  const ro = new ResizeObserver(es => { for (const e of es) { const it = items.find(i => i.el === e.target); if (it) size(it); } });
  document.addEventListener('visibilitychange', update);

  function attach(el) {
    const plan = PLAN[el.id];
    if (!plan || el.dataset.sbg) return;
    el.dataset.sbg = plan.motif;
    el.classList.add('has-sbg');
    const cv = document.createElement('canvas');
    cv.className = 'sbg'; cv.setAttribute('aria-hidden', 'true');
    cv.style.opacity = plan.alpha;
    el.prepend(cv);
    const it = { el, cv, ctx: cv.getContext('2d'), plan, w: 0, h: 0, on: false, seed: items.length * 3.7 };
    items.push(it);
    size(it); ro.observe(el); io.observe(el);
  }

  Object.keys(PLAN).forEach(id => { const el = document.getElementById(id); if (el) attach(el); });
  /* the People section is loaded later from people.html */
  const box = document.getElementById('people-container');
  if (box) new MutationObserver(() => { const el = document.getElementById('people'); if (el) attach(el); }).observe(box, { childList: true });
})();
