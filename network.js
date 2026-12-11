/* Collaboration network for the Dynamic Brain Lab site.
   Draws who publishes with whom inside the lab, built from publications.json (the same catalogue
   as the Publications section) and the member list in pure-members.json.
   - Each circle is a researcher with at least one paper in the chosen period; its size grows with their number of papers.
   - Each line is a pair who co-authored papers; thicker = more shared papers.
   - Click (or Enter on) a circle to list that person's shared papers, grouped by collaborator.
   - Click a line to list the papers of that pair. Circles can be dragged.
   Needs <div id="network-container"></div> in index.html. Follows the site language ('dbl:view'). */
(function () {
  const root = document.getElementById('network-container');
  if (!root) return;

  const TXT = {
    hint: { en: 'Click a researcher to see who they publish with and on which papers.',
            nl: 'Klik op een onderzoeker om te zien met wie die publiceert, en welke artikelen.' },
    period: { en: 'Period', nl: 'Periode' },
    all: { en: 'All years', nl: 'Alle jaren' },
    last: { en: 'Last {n} years', nl: 'Laatste {n} jaar' },
    papers: { en: '{n} papers', nl: '{n} publicaties' },
    paper1: { en: '1 paper', nl: '1 publicatie' },
    shared: { en: 'Shared papers with lab members', nl: 'Gedeelde publicaties met teamleden' },
    noShared: { en: 'No co-authored papers with other lab members in this period.',
                nl: 'Geen gezamenlijke publicaties met andere teamleden in deze periode.' },
    together: { en: 'Papers together', nl: 'Samen gepubliceerd' },
    profile: { en: 'View profile ↓', nl: 'Bekijk profiel ↓' },
    reset: { en: 'Show everyone', nl: 'Toon iedereen' },
    legend: { en: 'Circle size = number of papers · line thickness = number of shared papers',
              nl: 'Grootte = aantal publicaties · dikte van de lijn = aantal gedeelde publicaties' },
    empty: { en: 'The network could not be loaded.', nl: 'Het netwerk kon niet worden geladen.' }
  };
  const lang = () => (document.documentElement.dataset.lang === 'nl' ? 'nl' : 'en');
  const T = (k, n) => (TXT[k][lang()] || TXT[k].en).replace('{n}', n);
  const count = (n) => (n === 1 ? T('paper1') : T('papers', n));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const initials = (name) => { const p = name.replace(/\b[A-Z]\.\s*/g, '').split(/\s+/).filter(w => /^[A-Z]/.test(w)); return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); };
  const shortName = (name) => name.replace(/\s+[A-Z]\.(\s*[A-Z]\.)*/g, '');

  /* Portraits: taken from the People section (people.html), so a photo added there appears here too. */
  const photoOf = (name) => {
    for (const d of document.querySelectorAll('#people-container .person[data-member]'))
      if (d.dataset.member === name) { const im = d.querySelector('img'); return im ? im.getAttribute('src') : null; }
    return null;
  };
  document.addEventListener('dbl:people', () => { if (nodes.length) draw(); });

  /* ---------- styles (scoped to #network) ---------- */
  const css = el('style');
  css.textContent = `
#network .net-grid{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:22px;align-items:start}
@media(max-width:880px){#network .net-grid{grid-template-columns:1fr}}
#network .net-stage{position:relative;background:var(--void);border:1px solid var(--line);border-radius:16px;overflow:hidden}
#network svg{display:block;width:100%;height:auto;touch-action:none;user-select:none}
#network .net-edge{stroke:var(--tide);stroke-linecap:round;opacity:.38;cursor:pointer;transition:opacity .2s,stroke .2s}
#network .net-hit{stroke:transparent;cursor:pointer}
#network .net-node{cursor:pointer;outline:none}
#network .net-node circle.body{fill:url(#net-grad);stroke:var(--void);stroke-width:2;transition:opacity .2s}
#network .net-node circle.ring{fill:none;stroke:var(--tide);stroke-width:2.5;opacity:0;transition:opacity .2s}
#network .net-node:focus-visible circle.ring,#network .net-node.on circle.ring{opacity:1}
#network .net-node text{font-family:var(--body);fill:var(--ink);font-size:12.5px;text-anchor:middle;pointer-events:none;transition:opacity .2s;paint-order:stroke;stroke:var(--void);stroke-width:4px;stroke-linejoin:round}
#network .net-node text.ini{fill:var(--void);font-weight:600;font-size:12px;dominant-baseline:central;stroke:none}
#network .net-node image.face{pointer-events:none;transition:opacity .2s}
#network .net-node circle.edge-ring{fill:none;stroke:var(--tide);stroke-width:1.5;opacity:.7;pointer-events:none}
#network svg.focus .net-node.dim image.face,#network svg.focus .net-node.dim circle.edge-ring{opacity:.2}
#network .net-node.none circle.body{fill:var(--panel);stroke:var(--line)}
#network .net-node.none text.ini{fill:var(--mute)}
#network svg.focus .net-node.dim circle.body,#network svg.focus .net-node.dim text{opacity:.2}
#network svg.focus .net-edge{opacity:.07}
#network svg.focus .net-edge.hot{opacity:.9;stroke:#7fe9da}
#network .net-panel{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:22px;max-height:560px;overflow:auto}
#network .net-panel h3{margin:0 0 4px;font-size:1.2rem}
#network .net-panel .sub{font-family:var(--mono);font-size:12px;color:var(--tide);margin:0 0 14px}
#network .net-panel p{color:var(--mute);font-size:14px;margin:0 0 12px}
#network .net-panel details{border-top:1px solid var(--line);padding:10px 0}
#network .net-panel summary{cursor:pointer;display:flex;justify-content:space-between;gap:10px;font-size:14.5px}
#network .net-panel summary span:last-child{font-family:var(--mono);font-size:12px;color:var(--tide);white-space:nowrap}
#network .net-panel ul{list-style:none;padding:0;margin:8px 0 0}
#network .net-panel li{font-size:13.5px;margin:0 0 10px;line-height:1.4}
#network .net-panel li a{color:var(--ink);text-decoration:underline;text-decoration-color:var(--line);text-underline-offset:3px}
#network .net-panel li a:hover{text-decoration-color:var(--tide)}
#network .net-panel li .yr{font-family:var(--mono);color:var(--tide);font-size:12px;margin-right:6px}
#network .net-panel .links{display:flex;gap:14px;flex-wrap:wrap;margin-top:14px;font-size:13px}
#network .net-panel .links a,#network .net-panel .links button{color:var(--tide);background:none;border:0;padding:0;font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
#network .net-bar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin:0 0 14px}
#network .net-bar label{color:var(--mute);font-size:13px;display:flex;gap:8px;align-items:center}
#network .net-bar select{padding:7px 10px;background:var(--abyss);color:var(--ink);border:1px solid var(--line);border-radius:6px;font:inherit}
#network .net-legend{color:var(--mute);font-size:12px;margin-top:10px}
@media(max-width:600px){#network .net-node text{font-size:21px;stroke-width:6px}#network .net-node text.ini{font-size:17px}}`;
  root.append(css);

  /* ---------- static markup ---------- */
  root.insertAdjacentHTML('beforeend', `
<div class="sec-head">
  <span class="eyebrow"><span class="l-en">Collaboration</span><span class="l-nl">Samenwerking</span></span>
  <h2><span class="l-en">Who works with whom</span><span class="l-nl">Wie werkt met wie</span></h2>
  <p class="aud-gen l-en">Science is teamwork. Each circle is one of our researchers; a line means two of them wrote papers together.</p>
  <p class="aud-gen l-nl">Wetenschap is teamwerk. Elke cirkel is een van onze onderzoekers; een lijn betekent dat twee van hen samen artikelen schreven.</p>
  <p class="aud-pro">Co-authorship network within the lab, derived from the publication catalogue below. Select a researcher or a link to list the shared papers.</p>
</div>
<div class="net-bar"><label><span class="net-t" data-k="period"></span><select class="net-period"></select></label></div>
<div class="net-grid">
  <div><div class="net-stage"><svg viewBox="0 0 800 560" role="group" aria-label="Collaboration network"></svg></div>
  <div class="net-legend net-t" data-k="legend"></div></div>
  <aside class="net-panel" aria-live="polite"></aside>
</div>`);

  const svg = root.querySelector('svg'), panel = root.querySelector('.net-panel'), period = root.querySelector('.net-period');
  const W = 800, H = 560;

  let DATA = [], MEMBERS = [], nodes = [], edges = [], selected = null, selectedEdge = null;

  /* ---------- data ---------- */
  function build() {
    const now = new Date().getFullYear(), since = period.value ? now - Number(period.value) + 1 : 0;
    const rows = DATA.filter(r => r.year >= since);
    const byName = new Map(MEMBERS.map(n => [n, { name: n, papers: [], x: 0, y: 0, vx: 0, vy: 0 }]));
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
    const old = new Map(nodes.map(n => [n.name, n]));
    nodes = [...byName.values()].filter(n => n.papers.length); // only people with papers in this period
    nodes.forEach((n, i) => {
      n.r = 15 + 3.2 * Math.sqrt(n.papers.length);
      const o = old.get(n.name);
      if (o) { n.x = o.x; n.y = o.y; }
      else { const a = (i / nodes.length) * Math.PI * 2; n.x = W / 2 + 200 * Math.cos(a); n.y = H / 2 + 170 * Math.sin(a); }
    });
    const idx = new Map(nodes.map(n => [n.name, n]));
    edges = [...pairs.values()].map(p => ({ ...p, s: idx.get(p.a), t: idx.get(p.b), w: p.papers.length }));
    layout(old.size ? 150 : 400);
  }

  /* Small force layout: repulsion between all circles, springs along links, pull to centre. */
  function layout(iter) {
    const maxW = Math.max(1, ...edges.map(e => e.w));
    for (let k = 0; k < iter; k++) {
      const cool = 1 - k / iter;
      for (const a of nodes) {
        for (const b of nodes) if (a !== b) {
          let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy || 0.01, d = Math.sqrt(d2);
          const f = 7000 / d2 + (d < a.r + b.r + 46 ? 4 : 0);
          a.vx += (dx / d) * f; a.vy += (dy / d) * f;
        }
        const iso = !edges.some(e => e.s === a || e.t === a);
        a.vx += (W / 2 - a.x) * (iso ? 0.004 : 0.012); a.vy += (H / 2 - a.y) * (iso ? 0.004 : 0.012);
      }
      for (const e of edges) {
        const dx = e.t.x - e.s.x, dy = e.t.y - e.s.y, d = Math.hypot(dx, dy) || 1;
        const target = 250 - 100 * (e.w / maxW), f = (d - target) * 0.02 * (0.6 + e.w / maxW);
        e.s.vx += (dx / d) * f; e.s.vy += (dy / d) * f; e.t.vx -= (dx / d) * f; e.t.vy -= (dy / d) * f;
      }
      for (const n of nodes) {
        if (n.fixed) { n.vx = n.vy = 0; continue; }
        n.x += Math.max(-12, Math.min(12, n.vx * 0.5 * cool)); n.y += Math.max(-12, Math.min(12, n.vy * 0.5 * cool));
        n.vx *= 0.55; n.vy *= 0.55;
        n.x = Math.max(n.r + 50, Math.min(W - n.r - 50, n.x)); n.y = Math.max(n.r + 12, Math.min(H - n.r - 28, n.y));
      }
    }
  }

  /* ---------- drawing ---------- */
  function draw() {
    svg.replaceChildren();
    const defs = sv('defs', {}), g = sv('linearGradient', { id: 'net-grad', x1: 0, y1: 0, x2: 1, y2: 1 });
    g.append(sv('stop', { offset: '0', 'stop-color': '#2DD4BF' }), sv('stop', { offset: '1', 'stop-color': '#3A86FF' }));
    defs.append(g); svg.append(defs);
    const bg = sv('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent' });
    bg.addEventListener('click', () => select(null));
    svg.append(bg);

    const maxW = Math.max(1, ...edges.map(e => e.w));
    for (const e of edges) {
      const attrs = { x1: e.s.x, y1: e.s.y, x2: e.t.x, y2: e.t.y };
      e.line = sv('line', { ...attrs, class: 'net-edge', 'stroke-width': 1.5 + 7 * Math.sqrt(e.w / maxW) });
      const hit = sv('line', { ...attrs, class: 'net-hit', 'stroke-width': 16 });
      const tip = sv('title', {}); tip.textContent = `${shortName(e.a)} – ${shortName(e.b)}: ${count(e.w)}`;
      hit.append(tip); e.hit = hit;
      hit.addEventListener('click', (ev) => { ev.stopPropagation(); selectEdge(e); });
      svg.append(e.line, hit);
    }
    for (const n of nodes) {
      const gr = sv('g', { class: 'net-node' + (n.papers.length ? '' : ' none'), tabindex: 0, role: 'button', transform: `translate(${n.x},${n.y})` });
      gr.setAttribute('aria-label', `${n.name}, ${count(n.papers.length)}`);
      gr.append(sv('circle', { class: 'ring', r: n.r + 5 }), sv('circle', { class: 'body', r: n.r }));
      const lab = sv('text', { y: n.r + 17 }); lab.textContent = shortName(n.name);
      const src = photoOf(n.name);
      if (src) {
        /* portrait from the People section, cut to a circle */
        const id = 'net-face-' + nodes.indexOf(n), cp = sv('clipPath', { id }); cp.append(sv('circle', { r: n.r }));
        const img = sv('image', { href: src, x: -n.r, y: -n.r, width: 2 * n.r, height: 2 * n.r, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${id})`, class: 'face' });
        gr.append(cp, img, sv('circle', { class: 'edge-ring', r: n.r }), lab);
      } else {
        const ini = sv('text', { class: 'ini' }); ini.textContent = initials(n.name);
        gr.append(ini, lab);
      }
      gr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select(n); } });
      drag(gr, n);
      n.g = gr; svg.append(gr);
    }
    highlight();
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
      gr.setAttribute('transform', `translate(${n.x},${n.y})`);
      for (const e of edges) if (e.s === n || e.t === n)
        for (const l of [e.line, e.hit]) { l.setAttribute('x1', e.s.x); l.setAttribute('y1', e.s.y); l.setAttribute('x2', e.t.x); l.setAttribute('y2', e.t.y); }
    });
    gr.addEventListener('pointerup', (ev) => { if (start && !start.moved) select(n); start = null; ev.stopPropagation(); });
    gr.addEventListener('click', (ev) => ev.stopPropagation());
  }

  function highlight() {
    const focus = selected || selectedEdge;
    svg.classList.toggle('focus', !!focus);
    const keep = new Set();
    if (selected) { keep.add(selected); edges.forEach(e => { if (e.s === selected || e.t === selected) { keep.add(e.s); keep.add(e.t); } }); }
    if (selectedEdge) { keep.add(selectedEdge.s); keep.add(selectedEdge.t); }
    for (const n of nodes) { n.g.classList.toggle('dim', !!focus && !keep.has(n)); n.g.classList.toggle('on', n === selected || (selectedEdge && keep.has(n))); }
    for (const e of edges) e.line.classList.toggle('hot', selectedEdge ? e === selectedEdge : !!selected && (e.s === selected || e.t === selected));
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
  function resetLink(box) {
    const b = el('button', null, T('reset')); b.type = 'button'; b.onclick = () => select(null); box.append(b);
  }
  function profileLink(box, name) {
    const card = document.querySelector(`#people details[data-member="${CSS.escape(name)}"]`);
    if (!card) return;
    const a = el('a', null, T('profile')); a.href = '#people';
    a.onclick = (ev) => { ev.preventDefault(); card.open = true; card.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    box.append(a);
  }
  function renderPanel() {
    panel.replaceChildren();
    if (selectedEdge) {
      const e = selectedEdge;
      panel.append(el('h3', null, `${shortName(e.a)} & ${shortName(e.b)}`), el('p', 'sub', `${T('together')} · ${count(e.w)}`), paperList(e.papers));
      const links = el('div', 'links'); resetLink(links); panel.append(links);
      return;
    }
    if (!selected) { panel.append(el('p', null, T('hint'))); return; }
    const n = selected;
    panel.append(el('h3', null, n.name), el('p', 'sub', count(n.papers.length)));
    const mine = edges.filter(e => e.s === n || e.t === n).sort((a, b) => b.w - a.w);
    if (!mine.length) panel.append(el('p', null, T('noShared')));
    else {
      panel.append(el('p', null, T('shared')));
      mine.forEach((e, i) => {
        const other = e.s === n ? e.t : e.s, d = el('details'); if (i === 0) d.open = true;
        const s = el('summary'); s.append(el('span', null, other.name), el('span', null, count(e.w)));
        d.append(s, paperList(e.papers)); panel.append(d);
      });
    }
    const links = el('div', 'links'); profileLink(links, n.name); resetLink(links); panel.append(links);
  }
  function select(n) { selected = n; selectedEdge = null; highlight(); renderPanel(); }
  function selectEdge(e) { selected = null; selectedEdge = e; highlight(); renderPanel(); }

  /* ---------- texts that follow the site language ---------- */
  function relabel() {
    root.querySelectorAll('.net-t').forEach(e => { e.textContent = T(e.dataset.k); });
    const v = period.value; period.replaceChildren(new Option(T('all'), ''), new Option(T('last', 5), '5'), new Option(T('last', 2), '2')); period.value = v;
    for (const n of nodes) n.g && n.g.setAttribute('aria-label', `${n.name}, ${count(n.papers.length)}`);
    renderPanel();
  }
  period.addEventListener('input', () => {
    const keepName = selected && selected.name;
    build(); draw();
    selected = keepName ? nodes.find(n => n.name === keepName) : null; selectedEdge = null;
    highlight(); renderPanel();
  });
  document.addEventListener('dbl:view', relabel);

  /* ---------- load ---------- */
  Promise.all([fetch('publications.json').then(r => { if (!r.ok) throw Error('publications.json'); return r.json(); }),
               fetch('pure-members.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}))])
    .then(([data, members]) => {
      DATA = data.filter(r => Array.isArray(r.members) && r.year);
      const names = Object.keys(members).filter(k => !k.startsWith('_'));
      MEMBERS = names.length ? names : [...new Set(DATA.flatMap(r => r.members))];
      period.replaceChildren(new Option('', ''));
      relabel(); build(); draw(); renderPanel();
    })
    .catch(err => { console.error(err); panel.textContent = T('empty'); });
})();
