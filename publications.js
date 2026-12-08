/* Publications for the Dynamic Brain Lab site.
   1. Loads publications.html into #publications-container and builds the searchable catalogue
      from publications.json (kept up to date from OpenAlex by sync_openalex.py).
   2. Builds the per-person publication lists in the team profiles (people.html), for members
      listed in pure-members.json, once the catalogue has been synced from Pure.
   Labels follow the site language (window.DBL, defined in index.html); both parts re-render
   when the visitor switches language or audience (the 'dbl:view' event). */

/* Fallback when index.html does not provide translations. */
const PUB_I18N = window.DBL || {
  t: (key, vars) => ({
    'pubs.count': '{n} publications', 'pubs.none': 'No matching publications.', 'pubs.more': 'Load more',
    'pubs.view': 'View →', 'pubs.synced': 'Source: OpenAlex, updated automatically every month · topic labels are automatic',
    'pubs.allTopics': 'All topics', 'pubs.allMembers': 'All members', 'pubs.allYears': 'All years',
    'pubs.heading': 'Publications', 'pubs.filter': 'Filter by topic', 'pubs.pure': 'Full publication record on Pure ↗'
  }[key] || key).replace('{n}', vars && vars.n),
  topic: (name) => name,
  translate: () => {}
};
const pubT = (k, v) => (window.DBL || PUB_I18N).t(k, v);
const pubTopic = (n) => (window.DBL || PUB_I18N).topic(n);

function pubEl(tag, text, cls) {
  const e = document.createElement(tag);
  if (text !== undefined && text !== null && text !== '') e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function pubSort(a, b) {
  return b.year - a.year || (b.date || '').localeCompare(a.date || '') || a.title.localeCompare(b.title);
}

/* ---------- 1. Catalogue in the Publications section ---------- */
(async () => {
  const root = document.getElementById('publications-container');
  if (!root) return;
  try {
    const get = async (url) => { const r = await fetch(url); if (!r.ok) throw Error(url); return r; };
    root.innerHTML = await (await get('publications.html')).text();
    const data = await (await get('publications.json')).json();
    const q = (id) => root.querySelector('#' + id);

    const topics = ['tACS', 'TMS', 'MEG', 'EEG', 'OPM-MEG', 'Alzheimer’s disease', 'Epilepsy', 'tDCS', ...data.flatMap(r => r.topics)];
    for (const t of [...new Set(topics)].sort()) q('pub-topic').add(new Option(t, t));
    for (const a of [...new Set(data.flatMap(r => r.members))].sort()) q('pub-author').add(new Option(a, a));
    for (const y of [...new Set(data.map(r => r.year))].sort((a, b) => b - a)) q('pub-filter-year').add(new Option(y, y));
    const synced = data.length && data.some(r => r.synced || r.pure);
    if (synced) q('pub-status').dataset.i18n = 'pubs.synced';

    let limit = 50;
    function render() {
      const term = q('pub-search').value.toLowerCase();
      const topic = q('pub-topic').value, author = q('pub-author').value, yearFilter = q('pub-filter-year').value;
      const rows = data.filter(r =>
        (!yearFilter || String(r.year) === yearFilter) &&
        (!topic || r.topics.includes(topic)) &&
        (!author || r.members.includes(author)) &&
        [r.title, r.source, ...r.members, ...r.topics].join(' ').toLowerCase().includes(term)
      ).sort(pubSort);

      q('pub-count').textContent = pubT('pubs.count', { n: rows.length });
      const out = q('pub-results');
      out.replaceChildren();
      let year;
      for (const r of rows.slice(0, limit)) {
        if (year !== r.year) { year = r.year; out.append(pubEl('h3', year, 'pub-year')); }
        const card = pubEl('div', '', 'pub'), meta = pubEl('div', '', 'meta');
        card.append(pubEl('span', r.year, 'yr'));
        meta.append(pubEl('h3', r.title), pubEl('div', r.source || r.members.join(', '), 'src'),
                    pubEl('div', [...new Set(r.topics)].map(pubTopic).join(' · '), 'pub-tags'));
        card.append(meta);
        if (r.url && /^https:\/\//.test(r.url)) {
          const a = pubEl('a', pubT('pubs.view'), 'go');
          a.href = r.url; a.target = '_blank'; a.rel = 'noopener';
          card.append(a);
        }
        out.append(card);
      }
      if (!rows.length) out.append(pubEl('p', pubT('pubs.none')));
      if (rows.length > limit) {
        const b = pubEl('button', pubT('pubs.more'), 'btn btn-ghost');
        b.type = 'button';
        b.onclick = () => { limit += 50; render(); };
        out.append(b);
      }
      (window.DBL || PUB_I18N).translate(root);
    }
    for (const id of ['pub-search', 'pub-topic', 'pub-author', 'pub-filter-year'])
      q(id).addEventListener('input', () => { limit = 50; render(); });
    document.addEventListener('dbl:view', render);
    render();
  } catch (e) {
    root.textContent = 'Publications could not be loaded.';
    console.error(e);
  }
})();

/* ---------- 2. Per-person lists in the team profiles ---------- */
(async function () {
  const root = document.getElementById('people-container');
  if (!root) return;
  try {
    const response = await fetch('publications.json');
    if (!response.ok) throw Error('Catalogue unavailable');
    const data = await response.json();
    const configResponse = await fetch('pure-members.json');
    if (!configResponse.ok) throw Error('Member configuration unavailable');
    const members = await configResponse.json();
    const synced = data.some(r => r.synced === true || r.pure === true);
    const redraws = [];

    function build() {
      for (const card of root.querySelectorAll('details[data-member]')) {
        if (card.dataset.catalogueReady) continue;
        card.dataset.catalogueReady = '1';
        const name = card.dataset.member, body = card.querySelector('.profile-body');
        if (!synced || !members[name]) continue; // keep the manual list for members not (yet) synced
        const old = body.querySelector('.publication-list');
        if (old) { const h = old.previousElementSibling; if (h && h.tagName === 'H4') h.remove(); old.remove(); }
        const rows = data.filter(r => r.members.includes(name)).sort(pubSort);
        if (!rows.length) continue;

        const heading = pubEl('h4'), list = pubEl('div', '', 'publication-list');
        const label = pubEl('label', '', 'publication-filter'), labelText = pubEl('span');
        const select = pubEl('select');
        select.setAttribute('aria-label', 'Filter publications by topic');
        select.add(new Option('All topics', ''));
        for (const t of [...new Set(rows.flatMap(r => r.topics))].sort()) select.add(new Option(t, t));
        label.append(labelText, select);
        const results = pubEl('div'), link = pubEl('a');
        link.href = members[name]; link.target = '_blank'; link.rel = 'noopener';
        list.append(label, results, link);
        let limit = 20;

        function draw() {
          heading.textContent = pubT('pubs.heading');
          labelText.textContent = pubT('pubs.filter');
          link.textContent = pubT('pubs.pure');
          results.replaceChildren();
          let year, ul;
          const filtered = rows.filter(r => !select.value || r.topics.includes(select.value));
          for (const r of filtered.slice(0, limit)) {
            if (year !== r.year) {
              year = r.year;
              const group = pubEl('div', '', 'publication-year');
              group.append(pubEl('h5', String(year)));
              ul = pubEl('ul'); group.append(ul); results.append(group);
            }
            const li = pubEl('li');
            if (r.url && /^https:\/\//.test(r.url)) {
              const a = pubEl('a', r.title); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; li.append(a);
            } else li.textContent = r.title;
            ul.append(li);
          }
          if (filtered.length > limit) {
            const b = pubEl('button', pubT('pubs.more')); b.type = 'button';
            b.onclick = () => { limit += 20; draw(); };
            results.append(b);
          }
          (window.DBL || PUB_I18N).translate(list);
        }
        select.onchange = () => { limit = 20; draw(); };
        redraws.push(draw);
        draw();
        body.append(heading, list);
      }
    }
    new MutationObserver(build).observe(root, { childList: true });
    document.addEventListener('dbl:view', () => redraws.forEach(f => f()));
    build();
  } catch (e) {
    console.warn('Individual publication catalogue:', e);
  }
})();
