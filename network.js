/* Two networks for the Dynamic Brain Lab site, both built from publications.json (the same catalogue as the
   Publications section):
   1. Who works with whom (#network-container): each circle is a researcher (members from pure-members.json),
      sized by their number of papers; a line joins two researchers who co-authored papers, thicker = more.
   2. How our topics connect (#keyword-network-container): each circle is a keyword (the "keywords" field that
      sync_openalex.py adds from titles and OpenAlex keywords), sized by its number of papers; a line joins
      keywords that often appear on the same papers.
   Click (or Enter on) a circle or a line to list the papers behind it. Circles can be dragged.
   Like the hero network, activity runs through both: now and then a circle fires and a signal travels along
   its links, setting off its neighbours. The animation pauses off screen and is left out for visitors who
   prefer reduced motion. Texts follow the site language ('dbl:view'). */
(function () {
  const lang = () => (document.documentElement.dataset.lang === 'nl' ? 'nl' : 'en');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- shared styles (scoped to .dbl-net) ---------- */
  const css = el('style');
  css.textContent = `
.dbl-net .net-grid{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:22px;align-items:start}
@media(max-width:880px){.dbl-net .net-grid{grid-template-columns:1fr}}
.dbl-net .net-stage{position:relative;background:var(--void);border:1px solid var(--line);border-radius:16px;overflow:hidden}
.dbl-net .net-stage canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.dbl-net svg{position:relative;display:block;width:100%;height:auto;touch-action:none;user-select:none}
.dbl-net .net-edge{stroke:var(--tide);stroke-linecap:round;opacity:.3;cursor:pointer;transition:opacity .2s,stroke .2s}
.dbl-net .net-hit{stroke:transparent;cursor:pointer}
.dbl-net .net-node{cursor:pointer;outline:none}
.dbl-net .net-node circle.body{fill:url(#net-grad);stroke:var(--void);stroke-width:2;transition:opacity .2s}
.dbl-net .net-node circle.ring{fill:none;stroke:var(--tide);stroke-width:2.5;opacity:0;transition:opacity .2s}
.dbl-net .net-node:focus-visible circle.ring,.dbl-net .net-node.on circle.ring{opacity:1}
.dbl-net .net-node text{font-family:var(--body);fill:var(--ink);font-size:12.5px;text-anchor:middle;pointer-events:none;transition:opacity .2s;paint-order:stroke;stroke:var(--void);stroke-width:4px;stroke-linejoin:round}
.dbl-net .net-node text.ini{fill:var(--void);font-weight:600;font-size:12px;dominant-baseline:central;stroke:none}
.dbl-net .net-node image.face{pointer-events:none;transition:opacity .2s}
.dbl-net .net-node circle.edge-ring{fill:none;stroke:var(--tide);stroke-width:1.5;opacity:.7;pointer-events:none}
.dbl-net svg.focus .net-node.dim image.face,.dbl-net svg.focus .net-node.dim circle.edge-ring{opacity:.2}
.dbl-net svg.focus .net-node.dim circle.body,.dbl-net svg.focus .net-node.dim text{opacity:.2}
.dbl-net svg.focus .net-edge{opacity:.06}
.dbl-net svg.focus .net-edge.hot{opacity:.85;stroke:#7fe9da}
.dbl-net .net-panel{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:22px;max-height:560px;overflow:auto}
.dbl-net .net-panel h3{margin:0 0 4px;font-size:1.2rem}
.dbl-net .net-panel .sub{font-family:var(--mono);font-size:12px;color:var(--tide);margin:0 0 14px}
.dbl-net .net-panel p{color:var(--mute);font-size:14px;margin:0 0 12px}
.dbl-net .net-panel details{border-top:1px solid var(--line);padding:10px 0}
.dbl-net .net-panel summary{cursor:pointer;display:flex;justify-content:space-between;gap:10px;font-size:14.5px}
.dbl-net .net-panel summary span:last-child{font-family:var(--mono);font-size:12px;color:var(--tide);white-space:nowrap}
.dbl-net .net-panel ul{list-style:none;padding:0;margin:8px 0 0}
.dbl-net .net-panel li{font-size:13.5px;margin:0 0 10px;line-height:1.4}
.dbl-net .net-panel li a{color:var(--ink);text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px}
.dbl-net .net-panel li a:hover{text-decoration-color:var(--tide)}
.dbl-net .net-panel li .yr{font-family:var(--mono);color:var(--tide);font-size:12px;margin-right:6px}
.dbl-net .net-panel .links{display:flex;gap:14px;flex-wrap:wrap;margin-top:14px;font-size:13px}
.dbl-net .net-panel .links a,.dbl-net .net-panel .links button{color:var(--tide);background:none;border:0;padding:0;font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.dbl-net .net-bar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin:0 0 14px}
.dbl-net .net-bar label{color:var(--mute);font-size:13px;display:flex;gap:8px;align-items:center}
.dbl-net .net-bar select{padding:7px 10px;background:var(--abyss);color:var(--ink);border:1px solid var(--line);border-radius:6px;font:inherit}
.dbl-net .net-legend{color:var(--mute);font-size:12px;margin-top:10px;display:flex;flex-wrap:wrap;gap:6px 16px}
.dbl-net .net-legend .key{display:inline-flex;align-items:center;gap:6px}
.dbl-net .net-legend .key i{width:10px;height:10px;border-radius:50%;display:inline-block}
#keyword-network .net-node text.kw{font-size:12px}
#keyword-network .net-node.g-method circle.body{fill:url(#kw-grad-method)}
#keyword-network .net-node.g-condition circle.body{fill:url(#kw-grad-condition)}
#keyword-network .net-node.g-theme circle.body{fill:url(#kw-grad-theme)}
@media(max-width:600px){.dbl-net .net-node text{font-size:21px;stroke-width:6px}.dbl-net .net-node text.ini{font-size:17px}#keyword-network .net-node text.kw{font-size:16px}}`;
  document.head.append(css);

  /* ---------- glow sprites, as in the hero: teal → blue with a white-hot core ---------- */
  const TEAL = [45, 212, 191], BLUE = [58, 134, 255], HUES = 6;
  const mix = (t) => TEAL.map((c, i) => Math.round(c + (BLUE[i] - c) * t));
  const sprites = [];
  for (let h = 0; h < HUES; h++) {
    const c = mix(h / (HUES - 1)), s = document.createElement('canvas'); s.width = s.height = 64;
    const g = s.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.12, `rgba(${c},1)`);
    rg.addColorStop(.35, `rgba(${c},.35)`); rg.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64); sprites.push(s);
  }

  /* ==================================================================
     The network engine: layout, drawing, selection, side panel, animation.
     cfg describes one network: its texts, how to build nodes and links from the papers,
     how to draw a node and what the side panel shows.
  ================================================================== */
  function makeNetwork(root, cfg) {
    const W = cfg.W || 800, H = cfg.H || 560;
    const TXT = Object.assign({
      period: { en: 'Period', nl: 'Periode' },
      all: { en: 'All years', nl: 'Alle jaren' },
      last: { en: 'Last {n} years', nl: 'Laatste {n} jaar' },
      papers: { en: '{n} papers', nl: '{n} publicaties' },
      paper1: { en: '1 paper', nl: '1 publicatie' },
      reset: { en: 'Show everything', nl: 'Toon alles' },
      empty: { en: 'The network could not be loaded.', nl: 'Het netwerk kon niet worden geladen.' }
    }, cfg.TXT);
    const T = (k, n) => (TXT[k][lang()] || TXT[k].en).replace('{n}', n);
    const count = (n) => (n === 1 ? T('paper1') : T('papers', n));
    const api = { T, count, el, sv, paperList, select: (n) => select(n), W, H };

    root.classList.add('dbl-net');
    root.insertAdjacentHTML('beforeend', `${cfg.head}
<div class="net-bar"><label><span class="net-t" data-k="period"></span><select class="net-period"></select></label></div>
<div class="net-grid">
  <div><div class="net-stage"><canvas aria-hidden="true"></canvas><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${cfg.aria}"></svg></div>
  <div class="net-legend"></div></div>
  <aside class="net-panel" aria-live="polite"></aside>
</div>`);
    const svg = root.querySelector('svg'), panel = root.querySelector('.net-panel'), period = root.querySelector('.net-period');
    const legend = root.querySelector('.net-legend'), stage = root.querySelector('.net-stage'), cv = stage.querySelector('canvas');

    let DATA = [], nodes = [], edges = [], selected = null, selectedEdge = null;

    /* ---------- data ---------- */
    function build() {
      const now = new Date().getFullYear(), since = period.value ? now - Number(period.value) + 1 : 0;
      const g = cfg.graph(DATA.filter(r => r.year >= since));
      const old = new Map(nodes.map(n => [n.id, n]));
      nodes = g.nodes;
      nodes.forEach((n, i) => {
        n.r = cfg.radius(n); n.vx = n.vy = 0; n.act = 0; n.ref = 0;
        n.hue = cfg.hue ? cfg.hue(n) : i % HUES;
        const o = old.get(n.id);
        if (o) { n.x = o.x; n.y = o.y; }
        else { const a = (i / nodes.length) * Math.PI * 2; n.x = W / 2 + 0.3 * W * Math.cos(a); n.y = H / 2 + 0.3 * H * Math.sin(a); }
      });
      const idx = new Map(nodes.map(n => [n.id, n]));
      edges = g.edges.map(e => ({ ...e, s: idx.get(e.a), t: idx.get(e.b), w: e.papers.length, glow: 0 })).filter(e => e.s && e.t);
      nodes.forEach(n => { n.adj = edges.filter(e => e.s === n || e.t === n); });
      layout(old.size ? 150 : 400);
      signals = [];
    }

    /* Small force layout: repulsion between all circles (and their labels), springs along links, pull to centre. */
    function layout(iter) {
      const maxW = Math.max(1, ...edges.map(e => e.w)), L = cfg.spring || [250, 100], K = cfg.repel || 7000, pad = cfg.pad || 46;
      for (let k = 0; k < iter; k++) {
        const cool = 1 - k / iter;
        for (const a of nodes) {
          for (const b of nodes) if (a !== b) {
            const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy || 0.01, d = Math.sqrt(d2);
            /* labels sit under the circles, so keep circles further apart sideways than up and down */
            const near = Math.abs(a.y + a.r - b.y - b.r) < 26 && Math.abs(dx) < (a.lw || 0) / 2 + (b.lw || 0) / 2 + 8;
            const f = K / d2 + (d < a.r + b.r + pad || near ? 4 : 0);
            a.vx += (dx / d) * f; a.vy += (dy / d) * f;
          }
          const iso = !a.adj.length;
          a.vx += (W / 2 - a.x) * (iso ? 0.004 : 0.012); a.vy += (H / 2 - a.y) * (iso ? 0.004 : 0.012);
        }
        for (const e of edges) {
          const dx = e.t.x - e.s.x, dy = e.t.y - e.s.y, d = Math.hypot(dx, dy) || 1;
          const target = L[0] - L[1] * (e.w / maxW), f = (d - target) * 0.02 * (0.6 + e.w / maxW);
          e.s.vx += (dx / d) * f; e.s.vy += (dy / d) * f; e.t.vx -= (dx / d) * f; e.t.vy -= (dy / d) * f;
        }
        for (const n of nodes) {
          n.x += Math.max(-12, Math.min(12, n.vx * 0.5 * cool)); n.y += Math.max(-12, Math.min(12, n.vy * 0.5 * cool));
          n.vx *= 0.55; n.vy *= 0.55;
          const side = Math.max(n.r + 10, (n.lw || 0) / 2 + 6);
          n.x = Math.max(side, Math.min(W - side, n.x)); n.y = Math.max(n.r + 12, Math.min(H - n.r - 28, n.y));
        }
      }
    }

    /* ---------- drawing ---------- */
    function draw() {
      svg.replaceChildren();
      const defs = sv('defs', {});
      for (const [id, a, b] of cfg.gradients || [['net-grad', '#2DD4BF', '#3A86FF']]) {
        const g = sv('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 });
        g.append(sv('stop', { offset: '0', 'stop-color': a }), sv('stop', { offset: '1', 'stop-color': b }));
        defs.append(g);
      }
      svg.append(defs);
      const bg = sv('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent' });
      bg.addEventListener('click', () => select(null));
      svg.append(bg);

      const maxW = Math.max(1, ...edges.map(e => e.w));
      for (const e of edges) {
        const attrs = { x1: e.s.x, y1: e.s.y, x2: e.t.x, y2: e.t.y };
        e.width = 1.5 + (cfg.edgeWidth || 7) * Math.sqrt(e.w / maxW);
        e.line = sv('line', { ...attrs, class: 'net-edge', 'stroke-width': e.width });
        const hit = sv('line', { ...attrs, class: 'net-hit', 'stroke-width': 16 });
        const tip = sv('title', {}); tip.textContent = `${cfg.label(e.s)} – ${cfg.label(e.t)}: ${count(e.w)}`;
        hit.append(tip); e.hit = hit;
        hit.addEventListener('click', (ev) => { ev.stopPropagation(); selectEdge(e); });
        svg.append(e.line, hit);
      }
      nodes.forEach((n, i) => {
        const gr = sv('g', { class: 'net-node' + (cfg.nodeClass ? ' ' + cfg.nodeClass(n) : ''), tabindex: 0, role: 'button', transform: `translate(${n.x},${n.y})` });
        gr.setAttribute('aria-label', `${cfg.label(n)}, ${count(n.papers.length)}`);
        gr.append(sv('circle', { class: 'ring', r: n.r + 5 }), sv('circle', { class: 'body', r: n.r }));
        cfg.drawNode(gr, n, i, api);
        gr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select(n); } });
        gr.addEventListener('pointerenter', () => fire(n, null, true));
        drag(gr, n);
        n.g = gr; svg.append(gr);
      });
      highlight();
    }

    function moved(n) {
      n.g.setAttribute('transform', `translate(${n.x},${n.y})`);
      for (const e of n.adj)
        for (const l of [e.line, e.hit]) { l.setAttribute('x1', e.s.x); l.setAttribute('y1', e.s.y); l.setAttribute('x2', e.t.x); l.setAttribute('y2', e.t.y); }
    }
    function drag(gr, n) {
      let start = null;
      gr.addEventListener('pointerdown', (ev) => { start = { x: ev.clientX, y: ev.clientY, moved: false }; gr.setPointerCapture(ev.pointerId); });
      gr.addEventListener('pointermove', (ev) => {
        if (!start) return;
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 4) start.moved = true;
        if (!start.moved) return;
        const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        const p = pt.matrixTransform(svg.getScreenCTM().inverse());
        n.x = Math.max(n.r, Math.min(W - n.r, p.x)); n.y = Math.max(n.r, Math.min(H - n.r, p.y));
        moved(n); paint();
      });
      gr.addEventListener('pointerup', (ev) => { if (start && !start.moved) select(n); start = null; ev.stopPropagation(); });
      gr.addEventListener('click', (ev) => ev.stopPropagation());
    }

    const keepSet = () => {
      const keep = new Set();
      if (selected) { keep.add(selected); selected.adj.forEach(e => { keep.add(e.s); keep.add(e.t); }); }
      if (selectedEdge) { keep.add(selectedEdge.s); keep.add(selectedEdge.t); }
      return keep;
    };
    const isHot = (e) => (selectedEdge ? e === selectedEdge : !!selected && (e.s === selected || e.t === selected));
    function highlight() {
      const focus = selected || selectedEdge, keep = keepSet();
      svg.classList.toggle('focus', !!focus);
      for (const n of nodes) { n.g.classList.toggle('dim', !!focus && !keep.has(n)); n.g.classList.toggle('on', n === selected || (!!selectedEdge && keep.has(n))); }
      for (const e of edges) e.line.classList.toggle('hot', isHot(e));
      /* a burst of activity from what was just picked */
      if (selected) fire(selected, null, true);
      if (selectedEdge) { fire(selectedEdge.s, null, true); }
    }

    /* ---------- side panel ---------- */
    function paperList(papers) {
      const ul = el('ul');
      for (const r of [...papers].sort((a, b) => b.year - a.year || a.title.localeCompare(b.title))) {
        const li = el('li'); li.append(el('span', 'yr', r.year));
        if (r.url && /^https:\/\//.test(r.url)) { const a = el('a', null, r.title); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; li.append(a); }
        else li.append(document.createTextNode(r.title));
        ul.append(li);
      }
      return ul;
    }
    function resetLink(box) { const b = el('button', null, T('reset')); b.type = 'button'; b.onclick = () => select(null); box.append(b); }
    function renderPanel() {
      panel.replaceChildren();
      if (selectedEdge) {
        const e = selectedEdge;
        panel.append(el('h3', null, `${cfg.label(e.s)} & ${cfg.label(e.t)}`), el('p', 'sub', `${T('together')} · ${count(e.w)}`), paperList(e.papers));
        const links = el('div', 'links'); resetLink(links); panel.append(links);
        return;
      }
      if (!selected) { panel.append(el('p', null, T('hint'))); return; }
      const n = selected;
      panel.append(el('h3', null, cfg.title ? cfg.title(n) : cfg.label(n)), el('p', 'sub', count(n.papers.length)));
      cfg.panel(panel, n, [...n.adj].sort((a, b) => b.w - a.w), api);
      const links = el('div', 'links'); if (cfg.links) cfg.links(links, n, api); resetLink(links); panel.append(links);
    }
    function select(n) { selected = n; selectedEdge = null; highlight(); renderPanel(); }
    function selectEdge(e) { selected = null; selectedEdge = e; highlight(); renderPanel(); }

    /* ---------- texts that follow the site language ---------- */
    function relabel() {
      root.querySelectorAll('.net-t').forEach(e => { e.textContent = T(e.dataset.k); });
      legend.replaceChildren(el('span', null, T('legend')));
      if (cfg.legend) cfg.legend(legend, api);
      const v = period.value; period.replaceChildren(new Option(T('all'), ''), new Option(T('last', 5), '5'), new Option(T('last', 2), '2')); period.value = v;
      for (const n of nodes) {
        if (!n.g) continue;
        n.g.setAttribute('aria-label', `${cfg.label(n)}, ${count(n.papers.length)}`);
        if (cfg.relabelNode) cfg.relabelNode(n, api);
      }
      renderPanel();
    }
    period.addEventListener('input', () => {
      const keepId = selected && selected.id;
      build(); draw();
      selected = keepId ? nodes.find(n => n.id === keepId) || null : null; selectedEdge = null;
      highlight(); renderPanel();
    });
    document.addEventListener('dbl:view', () => {
      if (cfg.relayout) { const keepId = selected && selected.id; build(); draw(); selected = keepId ? nodes.find(n => n.id === keepId) || null : null; highlight(); }
      relabel();
    });

    /* ==================================================================
       Activity, in the style of the hero: a circle fires, a signal runs along each of its links
       (which light up for a moment) and may set off the circle at the other end.
       Drawn on a canvas under the SVG, so circles, labels and clicks stay as they are.
    ================================================================== */
    const ctx = cv.getContext('2d');
    let signals = [], time = 0, nextSpont = 0, scale = 1, D = 1;
    function fire(n, from, force) {
      if (REDUCE || !n) return;
      if (n.ref > 0 && !force) return;
      n.act = 1; n.ref = 1.4;
      const focus = selected || selectedEdge;
      const damp = Math.max(.2, 1 - signals.length / 40);
      for (const e of n.adj) {
        const to = e.s === n ? e.t : e.s; if (to === from) continue;
        if (focus && !isHot(e)) continue;          /* with something picked, activity stays on its links */
        const p = (force ? .9 : .5) * damp * (0.55 + 0.45 * Math.sqrt(e.w / maxEdge));
        if (Math.random() < p) signals.push({ e, from: n, to, u: 0, v: (cfg.speed || 220) / Math.max(60, Math.hypot(to.x - n.x, to.y - n.y)) * (.8 + Math.random() * .5) });
      }
    }
    let maxEdge = 1;
    function step(dt) {
      time += dt;
      maxEdge = Math.max(1, ...edges.map(e => e.w));
      if (time > nextSpont && nodes.length) {
        const focus = selected || selectedEdge;
        const pool = focus ? [...keepSet()] : nodes.filter(n => n.adj.length);
        /* busier circles fire more often */
        let pick = null, tot = pool.reduce((s, n) => s + Math.sqrt(n.papers.length), 0), x = Math.random() * tot;
        for (const n of pool) { x -= Math.sqrt(n.papers.length); if (x <= 0) { pick = n; break; } }
        fire(pick || pool[0], null);
        nextSpont = time + (focus ? .35 : .45) + Math.random() * .6;
      }
      for (const n of nodes) { n.act *= Math.exp(-dt / .55); n.ref = Math.max(0, n.ref - dt); }
      for (const e of edges) e.glow *= Math.exp(-dt / .5);
      for (let i = signals.length - 1; i >= 0; i--) {
        const g = signals[i]; g.u += dt * g.v;
        g.e.glow = Math.max(g.e.glow, 1 - g.u * .35);
        if (g.u >= 1) { signals.splice(i, 1); fire(g.to, g.from); }
      }
      if (signals.length > 60) signals.splice(0, signals.length - 60);
    }
    function size() {
      D = Math.min(devicePixelRatio || 1, 2);
      const w = stage.clientWidth, h = svg.clientHeight || stage.clientHeight;
      scale = w / W;
      cv.width = Math.round(w * D); cv.height = Math.round(h * D);
    }
    function paint() {
      if (REDUCE) return;
      if (!cv.width) size();
      ctx.setTransform(D * scale, 0, 0, D * scale, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const focus = selected || selectedEdge, keep = focus ? keepSet() : null;
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'lighter';
      /* links light up while a signal passes */
      for (const e of edges) {
        if (e.glow < .04) continue;
        const dim = focus && !isHot(e) ? .15 : 1;
        const c = mix(((e.s.hue + e.t.hue) / 2) / (HUES - 1));
        ctx.strokeStyle = `rgba(${c},${.22 * e.glow * dim})`; ctx.lineWidth = e.width + 8;
        ctx.beginPath(); ctx.moveTo(e.s.x, e.s.y); ctx.lineTo(e.t.x, e.t.y); ctx.stroke();
        ctx.strokeStyle = `rgba(${c},${.55 * e.glow * dim})`; ctx.lineWidth = Math.max(1.2, e.width * .6);
        ctx.beginPath(); ctx.moveTo(e.s.x, e.s.y); ctx.lineTo(e.t.x, e.t.y); ctx.stroke();
      }
      /* circles flare when they fire */
      for (const n of nodes) {
        if (n.act < .03) continue;
        const dim = focus && !keep.has(n) ? .15 : 1, sz = (n.r * 2 + 10) * (1.1 + 1.1 * n.act);
        ctx.globalAlpha = Math.min(1, n.act * .9) * dim;
        ctx.drawImage(sprites[n.hue], n.x - sz / 2, n.y - sz / 2, sz, sz);
      }
      /* travelling signals */
      for (const g of signals) {
        const u = g.u, x = g.from.x + (g.to.x - g.from.x) * u, y = g.from.y + (g.to.y - g.from.y) * u;
        ctx.globalAlpha = .95; const sz = 22;
        ctx.drawImage(sprites[g.from.hue], x - sz / 2, y - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    let raf = 0, last = 0, visible = false;
    function frame(now) {
      raf = 0;
      const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
      step(dt); paint(); schedule();
    }
    function schedule() { if (!raf && visible && !document.hidden && !REDUCE && nodes.length) raf = requestAnimationFrame(frame); }
    function pause() { if (raf) { cancelAnimationFrame(raf); raf = 0; } last = 0; }
    if (!REDUCE) {
      new IntersectionObserver(es => { visible = es[0].isIntersecting; visible ? schedule() : pause(); }).observe(stage);
      document.addEventListener('visibilitychange', () => { document.hidden ? pause() : schedule(); });
      new ResizeObserver(() => { size(); paint(); }).observe(stage);
    } else cv.remove();

    /* ---------- load ---------- */
    return {
      start(data) {
        DATA = data;
        period.replaceChildren(new Option('', ''));
        relabel(); build(); draw(); renderPanel();
        for (let k = 0; k < 40; k++) step(1 / 30);   /* start with some activity under way */
        schedule();
      },
      redraw() { if (nodes.length) { draw(); } },
      fail() { panel.textContent = T('empty'); }
    };
  }

  /* ==================================================================
     1. Who works with whom
  ================================================================== */
  const initials = (name) => { const p = name.replace(/\b[A-Z]\.\s*/g, '').split(/\s+/).filter(w => /^[A-Z]/.test(w)); return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); };
  const shortName = (name) => name.replace(/\s+[A-Z]\.(\s*[A-Z]\.)*/g, '');
  /* Portraits: taken from the People section (people.html), so a photo added there appears here too. */
  const photoOf = (name) => {
    for (const d of document.querySelectorAll('#people-container .person[data-member]'))
      if (d.dataset.member === name) { const im = d.querySelector('img'); return im ? im.getAttribute('src') : null; }
    return null;
  };
  let MEMBERS = [];
  const authorRoot = document.getElementById('network-container');
  const authors = authorRoot && makeNetwork(authorRoot, {
    aria: 'Collaboration network',
    TXT: {
      hint: { en: 'Click a researcher to see who they publish with and on which papers.',
              nl: 'Klik op een onderzoeker om te zien met wie die publiceert, en welke artikelen.' },
      shared: { en: 'Shared papers with lab members', nl: 'Gedeelde publicaties met teamleden' },
      noShared: { en: 'No co-authored papers with other lab members in this period.',
                  nl: 'Geen gezamenlijke publicaties met andere teamleden in deze periode.' },
      together: { en: 'Papers together', nl: 'Samen gepubliceerd' },
      profile: { en: 'View profile ↓', nl: 'Bekijk profiel ↓' },
      reset: { en: 'Show everyone', nl: 'Toon iedereen' },
      legend: { en: 'Circle size = number of papers · line thickness = number of shared papers',
                nl: 'Grootte = aantal publicaties · dikte van de lijn = aantal gedeelde publicaties' }
    },
    head: `
<div class="sec-head">
  <span class="eyebrow"><span class="l-en">Collaboration</span><span class="l-nl">Samenwerking</span></span>
  <h2><span class="l-en">Who works with whom</span><span class="l-nl">Wie werkt met wie</span></h2>
  <p class="aud-gen l-en">Science is teamwork. Each circle is one of our researchers; a line means two of them wrote papers together.</p>
  <p class="aud-gen l-nl">Wetenschap is teamwerk. Elke cirkel is een van onze onderzoekers; een lijn betekent dat twee van hen samen artikelen schreven.</p>
  <p class="aud-pro">Co-authorship network within the lab, derived from the publication catalogue below. Select a researcher or a link to list the shared papers.</p>
</div>`,
    graph(rows) {
      const byName = new Map(MEMBERS.map(n => [n, { id: n, name: n, papers: [] }]));
      const pairs = new Map();
      for (const r of rows) {
        const m = [...new Set(r.members)].filter(n => byName.has(n));
        m.forEach(n => byName.get(n).papers.push(r));
        for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
          const [a, b] = [m[i], m[j]].sort(), k = a + '|' + b;
          if (!pairs.has(k)) pairs.set(k, { a, b, papers: [] });
          pairs.get(k).papers.push(r);
        }
      }
      return { nodes: [...byName.values()].filter(n => n.papers.length), edges: [...pairs.values()] };
    },
    radius: (n) => 15 + 3.2 * Math.sqrt(n.papers.length),
    label: (n) => shortName(n.name),
    title: (n) => n.name,
    drawNode(gr, n, i, { sv }) {
      const lab = sv('text', { y: n.r + 17 }); lab.textContent = shortName(n.name);
      const src = photoOf(n.name);
      if (src) {
        /* portrait from the People section, cut to a circle */
        const id = 'net-face-' + i, cp = sv('clipPath', { id }); cp.append(sv('circle', { r: n.r }));
        const img = sv('image', { href: src, x: -n.r, y: -n.r, width: 2 * n.r, height: 2 * n.r, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${id})`, class: 'face' });
        gr.append(cp, img, sv('circle', { class: 'edge-ring', r: n.r }), lab);
      } else {
        const ini = sv('text', { class: 'ini' }); ini.textContent = initials(n.name);
        gr.append(ini, lab);
      }
    },
    panel(panel, n, mine, { T, el, count, paperList }) {
      if (!mine.length) { panel.append(el('p', null, T('noShared'))); return; }
      panel.append(el('p', null, T('shared')));
      mine.forEach((e, i) => {
        const other = e.s === n ? e.t : e.s, d = el('details'); if (i === 0) d.open = true;
        const s = el('summary'); s.append(el('span', null, other.name), el('span', null, count(e.w)));
        d.append(s, paperList(e.papers)); panel.append(d);
      });
    },
    links(box, n, { T, el }) {
      const card = document.querySelector(`#people details[data-member="${CSS.escape(n.name)}"]`);
      if (!card) return;
      const a = el('a', null, T('profile')); a.href = '#people';
      a.onclick = (ev) => { ev.preventDefault(); card.open = true; card.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      box.append(a);
    }
  });
  if (authors) document.addEventListener('dbl:people', () => authors.redraw());

  /* ==================================================================
     2. How our topics connect: keywords that appear on the same papers.
     The keywords themselves are set by sync_openalex.py (KEYWORDS there); here they get a Dutch name
     and a group: method (teal), condition (blue) or theme (light blue).
  ================================================================== */
  const KW = {
    'MEG': ['MEG', 'method'], 'OPM-MEG': ['OPM-MEG', 'method'], 'EEG': ['EEG', 'method'],
    'Functional connectivity': ['Functionele connectiviteit', 'method'],
    'Structural connectivity': ['Structurele connectiviteit', 'method'],
    'Network topology': ['Netwerktopologie', 'method'],
    'Brain rhythms': ['Hersenritmes', 'method'],
    'Source localisation': ['Bronlokalisatie', 'method'],
    'Computational modelling': ['Computermodellen', 'method'],
    'Brain stimulation': ['Hersenstimulatie', 'method'],
    'Machine learning': ['Machine learning', 'method'],
    'Blood & CSF biomarkers': ['Biomarkers in bloed en liquor', 'method'],
    'Resting state': ['Rusttoestand', 'method'],
    'Alzheimer’s disease': ['Ziekte van Alzheimer', 'condition'],
    'Dementia': ['Dementie', 'condition'],
    'Cognitive decline': ['Cognitieve achteruitgang', 'condition'],
    'Epilepsy': ['Epilepsie', 'condition'],
    'Brain tumours': ['Hersentumoren', 'condition'],
    'Parkinson’s disease': ['Ziekte van Parkinson', 'condition'],
    'Multiple sclerosis': ['Multipele sclerose', 'condition'],
    'ALS': ['ALS', 'condition'],
    'Delirium & consciousness': ['Delier en bewustzijn', 'condition'],
    'Psychiatry & addiction': ['Psychiatrie en verslaving', 'condition'],
    'Cerebral palsy & spasticity': ['Cerebrale parese en spasticiteit', 'condition'],
    'Excitation–inhibition': ['Excitatie–inhibitie', 'theme'],
    'Cognition': ['Cognitie', 'theme'],
    'Prognosis': ['Prognose', 'theme'],
    'Neurosurgery': ['Neurochirurgie', 'theme'],
    'Children': ['Kinderen', 'theme'],
    'Ageing': ['Veroudering', 'theme']
  };
  const GROUPS = {
    method: { en: 'Methods', nl: 'Methoden', grad: ['#2DD4BF', '#1FA99A'], hue: 0 },
    condition: { en: 'Conditions', nl: 'Aandoeningen', grad: ['#3A86FF', '#2563D9'], hue: HUES - 1 },
    theme: { en: 'Themes', nl: 'Thema’s', grad: ['#9CC2FF', '#5E9BFF'], hue: Math.round((HUES - 1) * .6) }
  };
  const kwName = (k) => (lang() === 'nl' && KW[k] ? KW[k][0] : k);
  const kwGroup = (k) => (KW[k] ? KW[k][1] : 'theme');
  /* label width, so that the layout keeps labels from running into each other */
  const textWidth = (() => { const c = document.createElement('canvas').getContext('2d'); return (s) => { c.font = '12px system-ui, sans-serif'; return c.measureText(s).width * (innerWidth <= 600 ? 1.4 : 1); }; })();
  const kwRoot = document.getElementById('keyword-network-container');
  const keywords = kwRoot && makeNetwork(kwRoot, {
    aria: 'Keyword network',
    H: 600,
    spring: [270, 120], repel: 16000, pad: 34, edgeWidth: 8, speed: 240,
    relayout: true,   /* Dutch labels are longer: lay out again when the language changes */
    gradients: Object.entries(GROUPS).map(([g, v]) => ['kw-grad-' + g, ...v.grad]),
    TXT: {
      hint: { en: 'Click a keyword to see its papers and the topics it is most often combined with. Click a line for the papers on both.',
              nl: 'Klik op een trefwoord om de artikelen te zien en de onderwerpen waarmee het het vaakst samengaat. Klik op een lijn voor de artikelen over allebei.' },
      all_papers: { en: 'All papers on this topic', nl: 'Alle artikelen over dit onderwerp' },
      related: { en: 'Most often combined with', nl: 'Gaat het vaakst samen met' },
      noShared: { en: 'No strong links to other keywords in this period.', nl: 'Geen sterke verbanden met andere trefwoorden in deze periode.' },
      together: { en: 'Papers on both', nl: 'Artikelen over allebei' },
      reset: { en: 'Show all keywords', nl: 'Toon alle trefwoorden' },
      legend: { en: 'Circle size = number of papers · line thickness = papers with both keywords',
                nl: 'Grootte = aantal publicaties · dikte van de lijn = artikelen met beide trefwoorden' }
    },
    head: `
<div class="sec-head">
  <span class="eyebrow"><span class="l-en">Research themes</span><span class="l-nl">Onderzoeksthema’s</span></span>
  <h2><span class="l-en">How our topics connect</span><span class="l-nl">Hoe onze onderwerpen samenhangen</span></h2>
  <p class="aud-gen l-en">The same papers, seen through what they are about. Each circle is a keyword; the bigger it is, the more papers it appears in. A line means the two keywords often go together in one paper.</p>
  <p class="aud-gen l-nl">Dezelfde artikelen, nu bekeken vanuit waar ze over gaan. Elke cirkel is een trefwoord: hoe groter, hoe meer artikelen. Een lijn betekent dat de twee trefwoorden vaak samen in één artikel voorkomen.</p>
  <p class="aud-pro">Keyword co-occurrence network of the publication catalogue below. Keywords are assigned from titles and OpenAlex keywords; each keyword is linked to its strongest associations (cosine similarity of paper sets), line width shows the number of shared papers.</p>
</div>`,
    graph(rows) {
      const by = new Map();
      for (const r of rows) for (const k of new Set(r.keywords || [])) {
        if (!by.has(k)) by.set(k, { id: k, papers: [] });
        by.get(k).papers.push(r);
      }
      const list = [...by.values()].filter(n => n.papers.length >= (rows.length > 60 ? 2 : 1));
      for (const n of list) n.lw = textWidth(kwName(n.id)) + 6;
      /* link each keyword to its 3 strongest partners (cosine similarity, at least 2 shared papers) */
      const all = [];
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], set = new Set(a.papers);
        const papers = b.papers.filter(p => set.has(p));
        if (papers.length < 2) continue;
        all.push({ a: a.id, b: b.id, papers, cos: papers.length / Math.sqrt(a.papers.length * b.papers.length) });
      }
      const keep = new Set();
      for (const n of list) all.filter(e => e.a === n.id || e.b === n.id).sort((x, y) => y.cos - x.cos).slice(0, 3).forEach(e => keep.add(e));
      return { nodes: list, edges: [...keep] };
    },
    radius: (n) => 6 + 2.4 * Math.sqrt(n.papers.length),
    hue: (n) => GROUPS[kwGroup(n.id)].hue,
    nodeClass: (n) => 'g-' + kwGroup(n.id),
    label: (n) => kwName(n.id),
    drawNode(gr, n, i, { sv }) {
      const lab = sv('text', { class: 'kw', y: n.r + 15 }); lab.textContent = kwName(n.id);
      gr.append(lab);
    },
    panel(panel, n, mine, { T, el, count, paperList }) {
      const all = el('details'); all.open = true;
      const s = el('summary'); s.append(el('span', null, T('all_papers')), el('span', null, count(n.papers.length)));
      all.append(s, paperList(n.papers)); panel.append(all);
      if (!mine.length) { panel.append(el('p', null, T('noShared'))); return; }
      panel.append(el('p', null, T('related')));
      for (const e of mine) {
        const other = e.s === n ? e.t : e.s, d = el('details');
        const sm = el('summary'); sm.append(el('span', null, kwName(other.id)), el('span', null, count(e.w)));
        d.append(sm, paperList(e.papers)); panel.append(d);
      }
    },
    legend(box, { el }) {
      for (const [g, v] of Object.entries(GROUPS)) {
        const k = el('span', 'key'), i = el('i'); i.style.background = `linear-gradient(135deg,${v.grad[0]},${v.grad[1]})`;
        k.append(i, document.createTextNode(v[lang()])); box.append(k);
      }
    }
  });

  /* ---------- load ---------- */
  if (!authors && !keywords) return;
  Promise.all([fetch('publications.json').then(r => { if (!r.ok) throw Error('publications.json'); return r.json(); }),
               fetch('pure-members.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}))])
    .then(([data, members]) => {
      const rows = data.filter(r => Array.isArray(r.members) && r.year);
      const names = Object.keys(members).filter(k => !k.startsWith('_'));
      MEMBERS = names.length ? names : [...new Set(rows.flatMap(r => r.members))];
      if (authors) authors.start(rows);
      if (keywords) keywords.start(rows.filter(r => Array.isArray(r.keywords) && r.keywords.length));
    })
    .catch(err => { console.error(err); authors && authors.fail(); keywords && keywords.fail(); });
})();
