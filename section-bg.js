/* ==================================================================
   Animated backgrounds for the sections below "Why".
   (The hero network and the Why wave field have their own code in index.html.)

   Like the Why section, each background fills the whole section, under a soft veil
   that keeps the text readable. The four motifs come from the Active work card images:
     sensors  OPM-MEG helmet: rows of sensors in arcs that light up in a slow sweep
     field    TMS: a figure-of-eight coil whose field rings pulse outwards over the section
     waves    tACS: bundles of currents between electrodes, drifting in and out of phase
     traces   EEGlab: multichannel EEG traces scrolling by

   Light on purpose: no libraries, one plain 2D canvas per section that is never taller
   than the window (it stays put while a tall section scrolls past it, so Publications
   does not need a 14,000 px canvas), about 30 frames a second, and only while the
   section is on screen and the tab is visible. Reduced motion gets one still frame.
   To change which section gets which motif, edit PLAN below.
================================================================== */
(() => {
  const PLAN = {
    mission:           { motif: 'waves',   alpha: .85 },
    research:          { motif: 'traces',  alpha: .85 },
    story:             { motif: 'field',   alpha: .9  },
    projects:          { motif: 'sensors', alpha: .8  },
    people:            { motif: 'waves',   alpha: .75 },
    network:           { motif: 'sensors', alpha: .7  },
    'keyword-network': { motif: 'field',   alpha: .8  },
    publications:      { motif: 'traces',  alpha: .75 },
    contact:           { motif: 'waves',   alpha: .8  },
  };

  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  const TEAL = '45,212,191', BLUE = '58,134,255', GREY = '186,194,214';
  const TAU = Math.PI * 2;

  /* small seeded random, so every visit draws the same picture */
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

  /* soft round glow, drawn once per colour and stamped with drawImage (cheaper than gradients) */
  const glows = {};
  function glow(rgb) {
    if (glows[rgb]) return glows[rgb];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(.35, `rgba(${rgb},.35)`); r.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return (glows[rgb] = c);
  }

  /* ---------------------------------------------------------------- motifs
     make(w, h) sets a motif up for a canvas of w x h CSS pixels and returns draw(ctx, t). */
  const MOTIFS = {

    /* the OPM helmet seen from the front, scaled up so its arcs of sensors cover the section */
    sensors(w, h) {
      const mobile = w < 760, cx = w * .5, cy = h * 1.08;
      const Rmax = Math.hypot(Math.max(cx, w - cx), cy) * 1.02, R0 = h * .28;
      const gap = mobile ? 30 : 40, box = mobile ? 5 : 7;
      const rows = [];
      for (let R = R0, r = 0; R < Rmax; R += gap, r++) {
        const n = Math.max(6, Math.round(Math.PI * R / gap)), pts = [];
        for (let i = 0; i <= n; i++) {
          const a = Math.PI + Math.PI * i / n;
          const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
          if (x < -gap || x > w + gap || y < -gap || y > h + gap) continue;
          pts.push({ x, y, a, c: (r + i) % 3 ? TEAL : BLUE });
        }
        rows.push({ R, r, pts });
      }
      return (c, t) => {
        c.lineWidth = 1;
        for (const { R } of rows) {
          c.strokeStyle = `rgba(${BLUE},.07)`;
          c.beginPath(); c.arc(cx, cy, R, Math.PI, TAU); c.stroke();
        }
        for (const { r, pts } of rows) for (const p of pts) {
          /* a slow sweep runs over the helmet, as if a rhythm passes under it */
          const k = .5 + .5 * Math.sin(p.a * 5 - t * .9 + r * .35);
          const on = k * k * k;
          if (on > .25) {
            c.globalAlpha = .45 * on; const s = box * 5;
            c.drawImage(glow(p.c), p.x - s / 2, p.y - s / 2, s, s); c.globalAlpha = 1;
          }
          c.strokeStyle = `rgba(${p.c},${.22 + .55 * on})`;
          c.strokeRect(p.x - box / 2, p.y - box / 2, box, box);
          c.fillStyle = `rgba(${p.c},${.25 + .65 * on})`;
          c.fillRect(p.x - 1, p.y - 1, 2, 2);
        }
      };
    },

    /* a figure-of-eight TMS coil; each pulse sends field rings out across the whole section */
    field(w, h) {
      const mobile = w < 760;
      const cx = mobile ? w * .5 : w * .76, cy = h * (mobile ? .3 : .22);
      const s = Math.min(w, h) * (mobile ? .32 : .26), r = s * .42, gap = s * .45;
      const far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) * 1.15;
      return (c, t) => {
        c.globalAlpha = .5; const gs = s * 3.2;
        c.drawImage(glow(BLUE), cx - gs / 2, cy + r * .4 - gs / 2, gs, gs); c.globalAlpha = 1;
        c.lineWidth = 1;
        /* resting field lines */
        for (let i = 1; i <= 9; i++) {
          const R = far * i / 9;
          c.strokeStyle = `rgba(${BLUE},${.09 * (1 - i / 11)})`;
          c.beginPath(); c.ellipse(cx, cy + r * .4, R, R * .42, 0, 0, TAU); c.stroke();
        }
        /* pulses travelling outwards */
        for (let i = 0; i < 8; i++) {
          const u = (t * .12 + i / 8) % 1, R = s * .5 + far * u;
          c.strokeStyle = `rgba(${i % 2 ? TEAL : BLUE},${.38 * Math.sin(Math.PI * u) * (1 - u * .5)})`;
          c.lineWidth = 1.4;
          c.beginPath(); c.ellipse(cx, cy + r * .4, R, R * .42, 0, 0, TAU); c.stroke();
        }
        /* the coil: two sets of windings that brighten with each pulse */
        const beat = Math.pow(.5 + .5 * Math.sin(t * .75), 4);
        c.lineWidth = 1;
        for (const x of [cx - gap, cx + gap]) for (let k = 0; k < 9; k++) {
          c.strokeStyle = `rgba(${GREY},${.18 + .12 * (k / 8) + .25 * beat * (1 - k / 9)})`;
          c.beginPath(); c.arc(x, cy, r * (.35 + k * .08), 0, TAU); c.stroke();
        }
        c.strokeStyle = `rgba(${GREY},.35)`; c.lineWidth = 2;
        c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, cy - r * .1); c.stroke();
      };
    },

    /* tACS: bundles of currents stretched between pairs of electrodes, across the full width */
    waves(w, h) {
      const mobile = w < 760, nb = Math.max(2, Math.min(4, Math.round(h / 260)));
      const x0 = mobile ? 14 : w * .04, x1 = w - x0, rnd = rng(7), bundles = [];
      for (let b = 0; b < nb; b++) {
        const y = h * (b + .5) / nb, lines = [];
        for (let i = 0; i < 9; i++) lines.push({ off: (i - 4) * (mobile ? 7 : 11), ph: rnd() * TAU, c: i % 2 ? TEAL : BLUE });
        bundles.push({ y, lines, sp: .8 + rnd() * .6, ph: rnd() * TAU });
      }
      const amp = Math.min(h / nb * .22, mobile ? 26 : 46), step = mobile ? 4 : 6;
      return (c, t) => {
        c.lineWidth = 1.2;
        for (const b of bundles) {
          /* the lines drift out of phase and back into step: the "nudge back to rhythm" */
          const sync = .5 + .5 * Math.cos(t * .2 + b.ph);
          for (const ln of b.lines) {
            c.strokeStyle = `rgba(${ln.c},.5)`;
            c.beginPath();
            for (let x = x0; x <= x1 + .1; x += step) {
              const u = (x - x0) / (x1 - x0), env = .3 + .7 * Math.sin(Math.PI * u);
              const y = b.y + ln.off * (.35 + .65 * env) + amp * env * Math.sin(u * TAU * (mobile ? 1.6 : 3) - t * 1.2 * b.sp + ln.ph * sync);
              x === x0 ? c.moveTo(x, y) : c.lineTo(x, y);
            }
            c.stroke();
          }
          for (const x of [x0, x1]) {
            const gs = amp * 3; c.globalAlpha = .4;
            c.drawImage(glow(TEAL), x - gs / 2, b.y - gs / 2, gs, gs); c.globalAlpha = 1;
            c.strokeStyle = `rgba(${GREY},.4)`; c.lineWidth = 1;
            c.strokeRect(x - 7, b.y - amp * .9, 14, amp * 1.8);
            c.fillStyle = 'rgba(232,236,246,.7)';
            c.beginPath(); c.arc(x, b.y, 3, 0, TAU); c.fill();
            c.lineWidth = 1.2;
          }
        }
      };
    },

    /* EEG: a full page of channels scrolling to the left, with one-second grid lines */
    traces(w, h) {
      const mobile = w < 760, gapY = mobile ? 30 : 38, N = Math.ceil(h / gapY) + 1;
      const rnd = rng(11), ch = [];
      for (let i = 0; i < N; i++) {
        const comps = [];
        for (let k = 0; k < 5; k++) comps.push({ f: .01 + rnd() * .06 * (k + 1) / 2, a: (rnd() * .6 + .2) / (k + 1), p: rnd() * TAU });
        ch.push({ y: gapY * (i + .5), comps, c: i % 3 === 0 ? TEAL : GREY });
      }
      const amp = gapY * .4, step = mobile ? 3 : 4, grid = 160, speed = 40;
      return (c, t) => {
        c.lineWidth = 1;
        c.strokeStyle = `rgba(${BLUE},.13)`;
        for (let x = ((-t * speed) % grid + grid) % grid; x < w; x += grid) {
          c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
        }
        for (const k of ch) {
          c.strokeStyle = `rgba(${k.c},${k.c === TEAL ? .6 : .4})`;
          c.beginPath();
          for (let x = 0; x <= w; x += step) {
            const q = x + t * speed;
            let v = 0;
            for (const m of k.comps) v += m.a * Math.sin(q * m.f + m.p);
            const y = k.y + amp * v;
            x === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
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
    const h = Math.round(Math.min(r.height, window.innerHeight));
    /* phones resize the window as the address bar slides; ignore small height changes */
    if (!w || !h || (w === it.w && Math.abs(h - it.h) < 80)) return;
    it.w = w; it.h = h;
    it.cv.width = Math.round(w * DPR); it.cv.height = Math.round(h * DPR);
    it.cv.style.height = h + 'px';
    it.draw = MOTIFS[it.plan.motif](w, h);
    paint(it);
  }

  function paint(it) {
    if (!it.draw) return;
    const c = it.ctx;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.clearRect(0, 0, it.w, it.h);
    it.draw(c, REDUCE ? 6 : clock + it.seed);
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

  const find = el => items.find(i => i.el === el);
  const io = new IntersectionObserver(es => {
    for (const e of es) { const it = find(e.target); if (it) it.on = e.isIntersecting; }
    update();
  });
  const ro = new ResizeObserver(es => { for (const e of es) { const it = find(e.target); if (it) size(it); } });
  addEventListener('resize', () => items.forEach(size));
  document.addEventListener('visibilitychange', update);

  /* the veil uses the section's own background colour, so the edges melt into it */
  function veil(el) {
    const cs = getComputedStyle(el), body = getComputedStyle(document.body).backgroundColor;
    let col = cs.backgroundColor;
    if (/rgba\(.*,\s*0\)$|transparent/.test(col)) col = body;
    const top = cs.backgroundImage.includes('gradient') ? body : col;
    const fade = (c, a) => c.replace(/rgba?\(([^)]+)\)/, (m, v) => `rgba(${v.split(',').slice(0, 3).join(',')},${a})`);
    const v = document.createElement('div');
    v.className = 'sbg-veil';
    v.style.background =
      `linear-gradient(180deg,${top} 0,${fade(top, 0)} 140px,${fade(col, 0)} calc(100% - 140px),${col} 100%),` +
      `linear-gradient(90deg,${fade(col, .6)} 0%,${fade(col, .25)} 55%,${fade(col, .35)} 100%)`;
    return v;
  }

  function attach(el) {
    const plan = PLAN[el.id];
    if (!plan || el.dataset.sbg) return;
    el.dataset.sbg = plan.motif;
    el.classList.add('has-sbg');
    const box = document.createElement('div'), cv = document.createElement('canvas');
    box.className = 'sbg'; box.setAttribute('aria-hidden', 'true');
    cv.style.opacity = plan.alpha;
    box.appendChild(cv);
    el.prepend(box, veil(el));
    const it = { el, cv, ctx: cv.getContext('2d'), plan, w: 0, h: 0, on: false, seed: items.length * 3.7 };
    items.push(it);
    size(it); ro.observe(el); io.observe(el);
  }

  Object.keys(PLAN).forEach(id => { const el = document.getElementById(id); if (el) attach(el); });
  /* the People section is loaded later from people.html */
  const people = document.getElementById('people-container');
  if (people) new MutationObserver(() => { const el = document.getElementById('people'); if (el) attach(el); }).observe(people, { childList: true });
})();
