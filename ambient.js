/* ==================================================================
   Quiet research-lab ambience, with the speaker button in the menu bar.

   Everything is synthesised live with the Web Audio API, so there is no audio file to
   download or license:
     room       ventilation and fume hoods (filtered noise that drifts slowly)
     freezer    a compressor hum that switches on and off
     lab        now and then: typing, a glass clink, an instrument beep, a centrifuge
     harp       every 35 to 75 s a few soft plucked notes (D major pentatonic)
     strings    every 50 to 100 s a slow chord that swells and fades
   The music goes mostly through a long generated reverb, so it stays in the background.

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
  let ctx = null, master = null;

  function label() {
    const L = LABEL[document.documentElement.lang === 'nl' ? 'nl' : 'en'][wanted ? 'on' : 'off'];
    btn.setAttribute('aria-pressed', String(wanted));
    btn.setAttribute('aria-label', L);
    btn.title = L;
  }

  /* ------------------------------------------------------------ building blocks */
  function brownNoise(seconds) {
    const n = ctx.sampleRate * seconds, buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0, peak = 0;
      for (let i = 0; i < n; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = last; peak = Math.max(peak, Math.abs(last));
      }
      /* crossfade the ends so the loop has no click */
      const fade = ctx.sampleRate * 0.5;
      for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * k + d[n - fade + i] * (1 - k); }
      for (let i = 0; i < n; i++) d[i] /= peak;
    }
    return buf;
  }

  function reverb(seconds) {
    const n = ctx.sampleRate * seconds, buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
    }
    const c = ctx.createConvolver(); c.buffer = buf; return c;
  }

  function lfo(freq, depth, target) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; g.gain.value = depth;
    o.connect(g).connect(target); o.start();
  }

  /* plucked string (Karplus-Strong), rendered once per pitch */
  const plucks = {};
  function pluck(freq) {
    const key = freq.toFixed(1);
    if (plucks[key]) return plucks[key];
    const sr = ctx.sampleRate, n = Math.floor(sr * 3.5), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const P = Math.round(sr / freq), ring = new Float32Array(P);
    for (let i = 0; i < P; i++) ring[i] = Math.random() * 2 - 1;
    for (let i = 0; i < n; i++) {
      const k = i % P, v = ring[k];
      d[i] = v * Math.min(1, i / 40);
      ring[k] = 0.4985 * (v + ring[(k + 1) % P]);   /* averaging neighbours: a soft, harp-like decay */
    }
    return (plucks[key] = buf);
  }

  /* run fn every min..max seconds, only while the sound is actually playing */
  function every(min, max, fn, first) {
    const go = () => {
      if (ctx && ctx.state === 'running' && wanted) fn(ctx.currentTime);
      timers.push(setTimeout(go, (min + Math.random() * (max - min)) * 1000));
    };
    timers.push(setTimeout(go, (first != null ? first : min) * 1000));
  }
  const timers = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];

  function env(g, t, peak, attack, hold, release) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  }
  function panned(dest, p) {
    if (!ctx.createStereoPanner) return dest;
    const pn = ctx.createStereoPanner(); pn.pan.value = p; pn.connect(dest); return pn;
  }

  /* ------------------------------------------------------------ the soundscape */
  function build() {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);

    const verb = reverb(4), wet = ctx.createGain();
    wet.gain.value = 0.5; verb.connect(wet).connect(master);
    const dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(master);
    const bus = ctx.createGain(); bus.connect(dry); bus.connect(verb);
    /* music goes mostly to the reverb, so it stays in the background */
    const music = ctx.createGain(); music.gain.value = 1;
    const mdry = ctx.createGain(); mdry.gain.value = 0.25;
    music.connect(mdry).connect(master); music.connect(verb);

    const noiseBuf = brownNoise(9);

    /* room tone: ventilation and fume hoods */
    const air = ctx.createBufferSource(); air.buffer = noiseBuf; air.loop = true;
    const airF = ctx.createBiquadFilter(); airF.type = 'bandpass'; airF.frequency.value = 420; airF.Q.value = 0.5;
    const airG = ctx.createGain(); airG.gain.value = 0.9;
    air.connect(airF).connect(airG).connect(bus);
    lfo(0.027, 120, airF.frequency);
    lfo(0.013, 0.2, airG.gain);
    air.start();

    /* a freezer compressor that switches on and off: a soft 50 Hz hum with harmonics */
    const fridge = ctx.createGain(); fridge.gain.value = 0.0001;
    const fF = ctx.createBiquadFilter(); fF.type = 'lowpass'; fF.frequency.value = 260;
    fridge.connect(fF).connect(bus);
    [[50, 0.5], [100, 0.35], [150, 0.18], [200, 0.08]].forEach(([f, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.detune.value = rnd(-6, 6); g.gain.value = a;
      o.connect(g).connect(fridge); o.start();
    });
    let fridgeOn = false;
    every(30, 70, t => {
      fridgeOn = !fridgeOn;
      fridge.gain.cancelScheduledValues(t);
      fridge.gain.setValueAtTime(Math.max(fridge.gain.value, 0.0001), t);
      fridge.gain.exponentialRampToValueAtTime(fridgeOn ? 0.09 : 0.0001, t + (fridgeOn ? 1.5 : 3));
    }, 3);

    /* short noise burst, reused for clicks and clinks */
    const click = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
    click.getChannelData(0).forEach((_, i, d) => { d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4); });

    /* someone typing at a keyboard across the room */
    every(14, 40, t => {
      const out = panned(bus, rnd(-0.7, 0.7)), n = 6 + Math.floor(Math.random() * 18);
      const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = rnd(1800, 2600); hp.Q.value = 1.2;
      const g = ctx.createGain(); g.gain.value = 0.22; hp.connect(g).connect(out);
      let at = t;
      for (let i = 0; i < n; i++) {
        const s = ctx.createBufferSource(); s.buffer = click; s.playbackRate.value = rnd(0.8, 1.3);
        const v = ctx.createGain(); v.gain.value = rnd(0.4, 1);
        s.connect(v).connect(hp); s.start(at);
        at += Math.random() < 0.12 ? rnd(0.35, 0.7) : rnd(0.08, 0.2);
      }
    }, 8);

    /* glassware and pipette tips: a small, bright clink */
    every(12, 30, t => {
      const out = panned(verb, rnd(-0.8, 0.8)), base = rnd(2200, 3600);
      for (let h = 0; h < (Math.random() < 0.4 ? 2 : 1); h++) {
        const at = t + h * rnd(0.12, 0.3);
        const s = ctx.createBufferSource(); s.buffer = click;
        const g = ctx.createGain(); g.gain.value = 0.35;
        [1, 1.48, 2.31].forEach((r, i) => {
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = base * r; bp.Q.value = 140;
          const bg = ctx.createGain(); bg.gain.value = 3 / (i + 1);
          s.connect(bp).connect(bg).connect(g);
        });
        g.connect(out); s.start(at);
      }
    }, 5);

    /* an instrument that beeps now and then */
    every(25, 60, t => {
      const out = panned(bus, rnd(-0.9, 0.9)), f = pick([1760, 2093, 2349]), n = pick([1, 2, 3]);
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(out); g.connect(verb);
        const at = t + i * 0.22; env(g, at, 0.035, 0.01, 0.08, 0.06);
        o.start(at); o.stop(at + 0.2);
      }
    }, 18);

    /* a centrifuge that spins up, runs a while and slows down */
    every(70, 140, t => {
      const run = rnd(14, 24), up = 7, down = 10, top = rnd(260, 340);
      const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = 'triangle'; lp.type = 'lowpass'; lp.frequency.value = 900;
      o.frequency.setValueAtTime(40, t);
      o.frequency.exponentialRampToValueAtTime(top, t + up);
      o.frequency.setValueAtTime(top, t + up + run);
      o.frequency.exponentialRampToValueAtTime(30, t + up + run + down);
      env(g, t, 0.03, up, run, down);
      const rotor = ctx.createBufferSource(); rotor.buffer = noiseBuf; rotor.loop = true;
      const rf = ctx.createBiquadFilter(); rf.type = 'bandpass'; rf.Q.value = 3;
      rf.frequency.setValueAtTime(120, t); rf.frequency.exponentialRampToValueAtTime(top * 2, t + up);
      rf.frequency.setValueAtTime(top * 2, t + up + run); rf.frequency.exponentialRampToValueAtTime(100, t + up + run + down);
      const rg = ctx.createGain(); env(rg, t, 0.25, up, run, down);
      const out = panned(bus, rnd(-0.5, 0.5));
      o.connect(lp).connect(g).connect(out); rotor.connect(rf).connect(rg).connect(out);
      const end = t + up + run + down + 0.5;
      o.start(t); o.stop(end); rotor.start(t); rotor.stop(end);
    }, 40);

    /* music, far in the background. D major pentatonic, so any notes sound well together */
    const SCALE = [146.83, 164.81, 185.0, 220.0, 246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33];

    /* harp: a few notes, rolled upwards or downwards */
    every(35, 75, t => {
      const start = Math.floor(rnd(0, 5)), n = 3 + Math.floor(Math.random() * 4), down = Math.random() < 0.3;
      const out = panned(music, rnd(-0.4, 0.4));
      for (let i = 0; i < n; i++) {
        const k = Math.min(SCALE.length - 1, start + (down ? n - 1 - i : i) * (Math.random() < 0.5 ? 1 : 2));
        const s = ctx.createBufferSource(); s.buffer = pluck(SCALE[k]);
        const g = ctx.createGain(); g.gain.value = 0.22 * rnd(0.7, 1);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
        s.connect(lp).connect(g).connect(out); s.start(t + i * rnd(0.28, 0.45));
      }
    }, 12);

    /* strings: a slow, soft chord that swells and fades */
    const CHORDS = [[73.42, 146.83, 220.0, 369.99], [61.74, 123.47, 185.0, 293.66], [98.0, 146.83, 246.94, 293.66], [82.41, 164.81, 246.94, 329.63]];
    every(50, 100, t => {
      const chord = pick(CHORDS), attack = 6, hold = rnd(4, 8), release = 8, end = t + attack + hold + release + 0.5;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 0.4;
      const g = ctx.createGain(); env(g, t, 0.05, attack, hold, release);
      lp.connect(g).connect(music);
      chord.forEach(f => [-7, 7].forEach(det => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det + rnd(-2, 2);
        const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = rnd(4.5, 5.5); vg.gain.value = 3;
        vib.connect(vg).connect(o.detune);
        const v = ctx.createGain(); v.gain.value = 0.12;
        o.connect(v).connect(lp); o.start(t); o.stop(end); vib.start(t); vib.stop(end);
      }));
    }, 25);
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
    fadeTo(VOLUME, 4);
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
