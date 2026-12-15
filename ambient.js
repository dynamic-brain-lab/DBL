/* ==================================================================
   Ambient sound: every section has its own quiet soundscape, matched to its background,
   and they crossfade into each other as you scroll. Speaker button in the menu bar.

   Everything is synthesised live with the Web Audio API (no audio files):
     top              the firing network: soft notes that set each other off, over a low hum
     why              the wave field: slow swells, like a distant sea
     mission          a warm string chord that slowly changes
     research         EEG: tones that pulse with the brain's own rhythms (alpha 10 Hz, theta 6 Hz)
     story            TMS: the click and low ring of magnetic pulses, in short trains
     projects         a research lab: ventilation, typing, a beep now and then
     people           harp: a few soft plucked notes
     network          OPM sensors: a glassy sweep of high notes across the helmet
     keyword-network  field rings: low, soft blooms that spread out
     publications     a library: pages turning, someone typing far away
     contact          tACS: two pairs of tones drifting slowly in and out of phase
   Each section's level follows how much of the window it fills (VOICES below sets them).

   Browsers do not allow sound before the visitor interacts with the page, so the sound
   fades in on the first click, tap or key press. The speaker button turns it off and
   on; the choice is remembered (localStorage 'dbl-sound'). The sound pauses while the
   tab is hidden.
================================================================== */
(() => {
  const btn = document.getElementById('soundBtn');
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!btn || !AC) { if (btn) btn.hidden = true; return; }

  const VOLUME = 0.08;          // master level when on: quiet on purpose
  const LABEL = {
    en: { on: 'Turn ambient sound off', off: 'Turn ambient sound on' },
    nl: { on: 'Achtergrondgeluid uit', off: 'Achtergrondgeluid aan' },
  };

  let wanted = true;
  try { wanted = localStorage.getItem('dbl-sound') !== 'off'; } catch (e) {}
  let ctx = null, master = null, verb = null;

  function label() {
    const L = LABEL[document.documentElement.lang === 'nl' ? 'nl' : 'en'][wanted ? 'on' : 'off'];
    btn.setAttribute('aria-pressed', String(wanted));
    btn.setAttribute('aria-label', L);
    btn.title = L;
  }

  /* ------------------------------------------------------------ small helpers */
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  /* D major pentatonic, so any notes sound well together */
  const PENTA = [146.83, 164.81, 185.0, 220.0, 246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];

  function noise(seconds, brown) {
    const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0, peak = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        d[i] = brown ? (last = (last + 0.02 * w) / 1.02) : w;
        peak = Math.max(peak, Math.abs(d[i]));
      }
      const fade = Math.floor(ctx.sampleRate * 0.5);   /* crossfade the ends so the loop has no click */
      for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * k + d[n - fade + i] * (1 - k); }
      for (let i = 0; i < n; i++) d[i] /= peak;
    }
    return buf;
  }
  function loop(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(ctx.currentTime + Math.random()); return s; }
  function filter(type, f, q) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; }
  function gain(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
  function osc(type, f) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; }
  function lfo(freq, depth, target) { const o = osc('sine', freq), g = gain(depth); o.connect(g).connect(target); return o; }
  function pan(p, dest) {
    if (!ctx.createStereoPanner) return dest;
    const n = ctx.createStereoPanner(); n.pan.value = p; n.connect(dest); return n;
  }
  /* exponential envelope on a gain: in, hold, out */
  function env(g, t, peak, a, h, r) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + h);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + h + r);
  }
  /* a short sine note with a soft attack and a ringing tail */
  function note(dest, t, f, peak, ring, type) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    env(g, t, peak, 0.012, 0, ring);
    o.connect(g).connect(dest); o.start(t); o.stop(t + ring + 0.1);
  }
  /* plucked string (Karplus-Strong), rendered once per pitch */
  const plucks = {};
  function pluck(f) {
    const key = f.toFixed(1);
    if (plucks[key]) return plucks[key];
    const sr = ctx.sampleRate, n = Math.floor(sr * 3.5), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const P = Math.round(sr / f), ring = new Float32Array(P);
    for (let i = 0; i < P; i++) ring[i] = Math.random() * 2 - 1;
    for (let i = 0; i < n; i++) {
      const k = i % P, v = ring[k];
      d[i] = v * Math.min(1, i / 40);
      ring[k] = 0.4985 * (v + ring[(k + 1) % P]);   /* averaging neighbours: a soft, harp-like decay */
    }
    return (plucks[key] = buf);
  }
  let clickBuf = null, noiseBuf = null, brownBuf = null;
  function burst(dest, t, rate, peak) {
    const s = ctx.createBufferSource(); s.buffer = clickBuf; s.playbackRate.value = rate || 1;
    const g = gain(peak); s.connect(g).connect(dest); s.start(t);
  }
  /* send a voice both dry and to the shared reverb */
  function sends(out, wet) { const g = gain(1); g.connect(out); const w = gain(wet); g.connect(w).connect(verb); return g; }

  /* ------------------------------------------------------------ the voices
     Each make(out) wires its continuous sound to out and returns tick(t), which is called
     about 4 times a second while the section is audible, to start events. */
  const VOICES = {
    top: { level: 1, make(out) {
      const hum = gain(0.06); hum.connect(filter('lowpass', 300)).connect(out);
      [110, 164.81, 220.5].forEach((f, i) => { const o = osc('sine', f); o.connect(gain(1 / (i + 1))).connect(hum); });
      lfo(0.05, 0.03, hum.gain);
      const s = sends(out, 1.2);
      let next = 0;
      return t => {
        if (t < next) return;
        /* one node fires and sets off a few neighbours, like the cascades in the picture */
        const k = Math.floor(rnd(5, 12)), n = 2 + Math.floor(Math.random() * 4), p = pan(rnd(-0.6, 0.6), s);
        for (let i = 0, at = t; i < n; i++, at += rnd(0.09, 0.22))
          note(p, at, PENTA[Math.min(PENTA.length - 1, k + Math.floor(rnd(-2, 3)))], 0.12 / (1 + i * 0.4), 0.9);
        next = t + rnd(0.6, 1.8);
      };
    } },

    why: { level: 0.7, make(out) {
      const sea = loop(brownBuf), f = filter('lowpass', 420, 0.6), g = gain(0.5);
      sea.connect(f).connect(g).connect(out);
      lfo(0.09, 0.42, g.gain);            /* swells */
      lfo(0.045, 180, f.frequency);
      const low = gain(0.05); low.connect(out);
      osc('sine', 55).connect(low); lfo(0.09, 0.04, low.gain);
      return null;
    } },

    mission: { level: 0.9, make(out) {
      const s = sends(out, 1), lp = filter('lowpass', 750, 0.4); lp.connect(s);
      const CH = [[73.42, 146.83, 220.0, 369.99], [61.74, 123.47, 185.0, 293.66], [98.0, 146.83, 246.94, 293.66], [82.41, 164.81, 246.94, 329.63]];
      let next = 0, c = 0;
      return t => {
        if (t < next) return;
        const chord = CH[c++ % CH.length], g = gain(0.0001); g.connect(lp);
        env(g, t, 0.045, 5, 4, 6);
        chord.forEach(f => [-7, 7].forEach(det => {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
          const v = ctx.createOscillator(), vg = gain(3); v.frequency.value = rnd(4.5, 5.5); v.connect(vg).connect(o.detune);
          o.connect(gain(0.12)).connect(g); o.start(t); o.stop(t + 16); v.start(t); v.stop(t + 16);
        }));
        next = t + 10;                      /* chords overlap: each fades in as the last fades out */
      };
    } },

    research: { level: 1.1, make(out) {
      [[220, 10, 0.05], [329.63, 6, 0.035], [146.83, 2.5, 0.04]].forEach(([f, rate, a]) => {
        const g = gain(a); osc('sine', f).connect(g).connect(out);
        lfo(rate, a * 0.8, g.gain);      /* the tone pulses at a brain rhythm */
      });
      const hiss = loop(noiseBuf), g = gain(0.015); hiss.connect(filter('bandpass', 3500, 0.7)).connect(g).connect(out);
      return null;
    } },

    story: { level: 1.4, make(out) {
      const s = sends(out, 1.4);
      let next = 0;
      return t => {
        if (t < next) return;
        /* a short train of TMS pulses: a dry click and a low, ringing thump */
        const n = 2 + Math.floor(Math.random() * 4), gap = rnd(0.9, 1.4);
        for (let i = 0; i < n; i++) {
          const at = t + i * gap;
          const hp = filter('bandpass', 2600, 1.5); hp.connect(s); burst(hp, at, 1.2, 0.35);
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(70, at + 0.5);
          env(g, at, 0.16, 0.005, 0, 1.2); o.connect(g).connect(s); o.start(at); o.stop(at + 1.4);
        }
        next = t + n * gap + rnd(2.5, 5);
      };
    } },

    projects: { level: 0.9, make(out) {
      const air = loop(brownBuf), af = filter('bandpass', 420, 0.5), ag = gain(0.5);
      air.connect(af).connect(ag).connect(out); lfo(0.027, 120, af.frequency);
      const hum = gain(0.05); hum.connect(filter('lowpass', 260)).connect(out);
      [[50, 1], [100, 0.6], [150, 0.3]].forEach(([f, a]) => osc('sine', f).connect(gain(a)).connect(hum));
      const s = sends(out, 0.8);
      let nextType = 1, nextBeep = 4;
      return t => {
        if (t > nextType) {
          const p = pan(rnd(-0.7, 0.7), s), bp = filter('bandpass', rnd(1800, 2600), 1.2); bp.connect(gain(0.3)).connect(p);
          for (let i = 0, at = t, n = 6 + Math.floor(Math.random() * 14); i < n; i++) {
            burst(bp, at, rnd(0.8, 1.3), rnd(0.4, 1));
            at += Math.random() < 0.12 ? rnd(0.35, 0.7) : rnd(0.08, 0.2);
          }
          nextType = t + rnd(5, 12);
        }
        if (t > nextBeep) {
          const p = pan(rnd(-0.9, 0.9), s), f = pick([1760, 2093, 2349]);
          for (let i = 0, n = pick([1, 2, 3]); i < n; i++) note(p, t + i * 0.22, f, 0.03, 0.12);
          nextBeep = t + rnd(9, 20);
        }
      };
    } },

    people: { level: 1.4, make(out) {
      const s = sends(out, 1.3), lp = filter('lowpass', 2400); lp.connect(s);
      let next = 0;
      return t => {
        if (t < next) return;
        const start = Math.floor(rnd(0, 7)), n = 3 + Math.floor(Math.random() * 4), down = Math.random() < 0.3;
        const p = pan(rnd(-0.4, 0.4), lp);
        for (let i = 0; i < n; i++) {
          const k = Math.min(PENTA.length - 1, start + (down ? n - 1 - i : i) * (Math.random() < 0.5 ? 1 : 2));
          const b = ctx.createBufferSource(); b.buffer = pluck(PENTA[k]);
          b.connect(gain(0.3 * rnd(0.7, 1))).connect(p); b.start(t + i * rnd(0.25, 0.4));
        }
        next = t + rnd(4, 8);
      };
    } },

    network: { level: 1.0, make(out) {
      const s = sends(out, 1.5);
      let next = 0;
      return t => {
        if (t < next) return;
        /* a sweep runs over the helmet's rows of sensors, from one side to the other */
        const n = 6 + Math.floor(Math.random() * 4), base = Math.floor(rnd(8, 11)), dir = Math.random() < 0.5 ? 1 : -1;
        for (let i = 0; i < n; i++) {
          const p = pan(dir * (-0.8 + 1.6 * i / (n - 1)), s);
          note(p, t + i * 0.16, PENTA[Math.min(PENTA.length - 1, base + (i % 4))] * 2, 0.12, 1.6, 'triangle');
        }
        next = t + rnd(3.5, 6);
      };
    } },

    'keyword-network': { level: 1.0, make(out) {
      const s = sends(out, 1.6);
      let next = 0;
      return t => {
        if (t < next) return;
        /* a ring of field spreading out: a low bloom whose filter opens and closes */
        const o = ctx.createOscillator(), lp = filter('lowpass', 120, 4), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.value = pick([73.42, 82.41, 98.0, 110.0]);
        lp.frequency.setValueAtTime(100, t); lp.frequency.exponentialRampToValueAtTime(900, t + 1.2); lp.frequency.exponentialRampToValueAtTime(90, t + 3.5);
        env(g, t, 0.14, 0.8, 0.3, 2.6);
        o.connect(lp).connect(g).connect(s); o.start(t); o.stop(t + 4);
        next = t + rnd(2.5, 4.5);
      };
    } },

    publications: { level: 1.5, make(out) {
      const room = loop(brownBuf), g = gain(0.25); room.connect(filter('lowpass', 300)).connect(g).connect(out);
      const s = sends(out, 0.7);
      let nextPage = 2, nextType = 5;
      return t => {
        if (t > nextPage) {
          /* a page turning: a short swish of noise that rises and falls */
          const b = ctx.createBufferSource(); b.buffer = noiseBuf;
          const bp = filter('bandpass', 2500, 0.8), pg = ctx.createGain();
          bp.frequency.setValueAtTime(1200, t); bp.frequency.exponentialRampToValueAtTime(4500, t + 0.25); bp.frequency.exponentialRampToValueAtTime(1500, t + 0.5);
          env(pg, t, 0.12, 0.12, 0.05, 0.35);
          b.connect(bp).connect(pg).connect(pan(rnd(-0.5, 0.5), s)); b.start(t, rnd(0, 4)); b.stop(t + 0.7);
          nextPage = t + rnd(5, 11);
        }
        if (t > nextType) {
          const bp = filter('bandpass', 2000, 1.2); bp.connect(gain(0.15)).connect(pan(rnd(-0.8, 0.8), s));
          for (let i = 0, at = t, n = 5 + Math.floor(Math.random() * 10); i < n; i++) { burst(bp, at, rnd(0.8, 1.2), rnd(0.4, 1)); at += rnd(0.1, 0.25); }
          nextType = t + rnd(8, 16);
        }
      };
    } },

    contact: { level: 1.5, make(out) {
      /* two pairs of nearly equal tones: they drift in and out of phase, so the sound slowly swells and thins */
      [[196.0, 196.35], [293.66, 294.1]].forEach(([a, b], i) => {
        const g = gain(0.045 / (i + 1)); g.connect(out);
        osc('sine', a).connect(pan(-0.5, g)); osc('sine', b).connect(pan(0.5, g));
      });
      return null;
    } },
  };

  /* ------------------------------------------------------------ build and mix */
  const voices = [];
  function build() {
    ctx = new AC();
    master = gain(0);
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    const n = Math.floor(ctx.sampleRate * 4), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
    verb = ctx.createConvolver(); verb.buffer = ir; verb.connect(gain(0.5)).connect(master);
    clickBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
    clickBuf.getChannelData(0).forEach((_, i, d) => { d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4); });
    noiseBuf = noise(5, false);
    brownBuf = noise(9, true);
    for (const id in VOICES) {
      const out = gain(0); out.connect(master);
      voices.push({ id, out, level: VOICES[id].level, tick: VOICES[id].make(out), w: 0 });
    }
    mix(true);
    setInterval(tick, 250);
  }

  /* each section's level follows how much of the window it fills, so sounds blend while scrolling */
  function mix(now) {
    if (!ctx) return;
    const vh = innerHeight, t = ctx.currentTime;
    for (const v of voices) {
      const el = document.getElementById(v.id);
      let w = 0;
      if (el) { const r = el.getBoundingClientRect(); w = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)) / vh; }
      v.w = w;
      v.out.gain.setTargetAtTime(w * v.level, t, now === true ? 0.01 : 0.6);
    }
  }
  let mixQueued = false;
  addEventListener('scroll', () => { if (!mixQueued) { mixQueued = true; requestAnimationFrame(() => { mixQueued = false; mix(); }); } }, { passive: true });
  addEventListener('resize', () => mix(), { passive: true });

  function tick() {
    if (!ctx || ctx.state !== 'running' || !wanted) return;
    mix();
    const t = ctx.currentTime + 0.05;
    for (const v of voices) if (v.tick && v.w > 0.03) v.tick(t);
  }

  /* ------------------------------------------------------------ on / off */
  function fadeTo(v, sec) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(v, t + sec);
  }

  function start() {
    if (!ctx) build();
    ctx.resume();
    fadeTo(VOLUME, 3);
  }

  function stop() {
    if (!ctx) return;
    fadeTo(0, 0.6);
    setTimeout(() => { if (!wanted && ctx) ctx.suspend(); }, 700);
  }

  btn.addEventListener('click', e => {
    e.stopPropagation();
    wanted = !wanted;
    try { localStorage.setItem('dbl-sound', wanted ? 'on' : 'off'); } catch (err) {}
    label();
    wanted ? start() : stop();
  });

  /* start on the first interaction anywhere else on the page */
  const first = e => {
    if (btn.contains(e.target)) return;
    ['pointerdown', 'keydown', 'touchstart'].forEach(t => removeEventListener(t, first, true));
    if (wanted) start();
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach(t => addEventListener(t, first, true));

  document.addEventListener('visibilitychange', () => {
    if (!ctx || !wanted) return;
    document.hidden ? ctx.suspend() : ctx.resume();
  });
  document.addEventListener('dbl:view', label);
  label();
})();
