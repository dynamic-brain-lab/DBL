/* ==================================================================
   Quiet industrial ambient soundscape, with the speaker button in the menu bar.

   Everything is synthesised live with the Web Audio API, so there is no audio file to
   download or license:
     rumble   brown noise through a slowly breathing low-pass filter (a distant hall)
     hum      a low, slightly detuned machine drone (A1 with a fifth and an octave)
     metal    every 7 to 16 s a faint, far-off metallic ring (inharmonic resonators)
   all sent through a long generated reverb, at a low master volume.

   Browsers do not allow sound before the visitor interacts with the page, so the sound
   fades in on the first click, tap or key press. The speaker button turns it off and
   on; the choice is remembered (localStorage 'dbl-sound'). The sound pauses while the
   tab is hidden.
================================================================== */
(() => {
  const btn = document.getElementById('soundBtn');
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!btn || !AC) { if (btn) btn.hidden = true; return; }

  const VOLUME = 0.05;          // master level when on: quiet on purpose
  const LABEL = {
    en: { on: 'Turn ambient sound off', off: 'Turn ambient sound on' },
    nl: { on: 'Achtergrondgeluid uit', off: 'Achtergrondgeluid aan' },
  };

  let wanted = true;
  try { wanted = localStorage.getItem('dbl-sound') !== 'off'; } catch (e) {}
  let ctx = null, master = null, metalTimer = 0;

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

  /* ------------------------------------------------------------ the soundscape */
  function build() {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);

    const verb = reverb(5), wet = ctx.createGain();
    wet.gain.value = 0.55; verb.connect(wet).connect(master);
    const dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(master);
    const bus = ctx.createGain(); bus.connect(dry); bus.connect(verb);

    /* rumble */
    const noise = ctx.createBufferSource();
    noise.buffer = brownNoise(9); noise.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 0.7;
    const ng = ctx.createGain(); ng.gain.value = 0.9;
    noise.connect(lp).connect(ng).connect(bus);
    lfo(0.031, 160, lp.frequency);      // the hall slowly breathes
    lfo(0.017, 0.25, ng.gain);
    noise.start();

    /* hum */
    const humF = ctx.createBiquadFilter(); humF.type = 'lowpass'; humF.frequency.value = 220; humF.Q.value = 2;
    const humG = ctx.createGain(); humG.gain.value = 0.16;
    humF.connect(humG).connect(bus);
    [[55, 'sawtooth', 0.5, -4], [55, 'sawtooth', 0.5, 5], [82.4, 'sine', 0.35, 0], [110.3, 'triangle', 0.18, 0]]
      .forEach(([f, type, amp, detune]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = f; o.detune.value = detune; g.gain.value = amp;
        o.connect(g).connect(humF); o.start();
      });
    lfo(0.05, 90, humF.frequency);
    lfo(0.023, 0.06, humG.gain);

    /* metal: a short noise strike rings a handful of inharmonic resonators */
    const metalBus = ctx.createGain(); metalBus.gain.value = 0.5;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { metalBus.connect(pan).connect(verb); } else metalBus.connect(verb);
    const strikeBuf = ctx.createBuffer(1, ctx.sampleRate * 0.08, ctx.sampleRate);
    strikeBuf.getChannelData(0).forEach((_, i, d) => { d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); });

    function strike() {
      const t = ctx.currentTime, base = 180 + Math.random() * 160;
      if (pan) pan.pan.setValueAtTime(Math.random() * 1.6 - 0.8, t);
      const src = ctx.createBufferSource(); src.buffer = strikeBuf;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5 + Math.random() * 0.4, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
      [1, 2.76, 5.4, 8.93].forEach((r, i) => {
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
        bp.frequency.value = base * r; bp.Q.value = 60 + i * 30;
        const bg = ctx.createGain(); bg.gain.value = 1.6 / (i + 1);
        src.connect(bp).connect(bg).connect(g);
      });
      g.connect(metalBus);
      src.start(t);
      metalTimer = setTimeout(strike, 7000 + Math.random() * 9000);
    }
    metalTimer = setTimeout(strike, 4000);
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
