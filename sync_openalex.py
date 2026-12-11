"""Update publications.json from OpenAlex (https://openalex.org), a free, open catalogue of research papers.

Replaces the Pure scraper (sync_pure.py). Run monthly by .github/workflows/publications.yml, or by hand:
    python sync_openalex.py            # update publications.json
    python sync_openalex.py --lookup   # list candidate OpenAlex profiles per member, to fill in openalex-members.json
    python sync_openalex.py --dry-run  # fetch and report, but do not write

Members are configured in openalex-members.json. The script fails without touching publications.json if
OpenAlex cannot be reached or returns nothing, so a bad run never empties the website.
Set the environment variable OPENALEX_API_KEY (free key from openalex.org/settings/api) for production use.

Conference abstracts are left out (see is_abstract); anything else can be removed by hand in
publications-exclude.json. Each paper gets a one-sentence summary, kept in summaries.json: written by Claude
when ANTHROPIC_API_KEY is set, otherwise the conclusion sentence of the abstract. Summaries are made once
per paper; edit one by hand in summaries.json and set its "by" to "manual" to keep it.
"""
import json
import os
import re
import sys
import time
import unicodedata
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent
API = 'https://api.openalex.org'
CONFIG = json.loads((ROOT / 'openalex-members.json').read_text(encoding='utf-8'))
AFFIL = re.compile(CONFIG.get('affiliation_pattern', 'amsterdam'), re.I)
SINCE = int(CONFIG.get('since', 2015))
SKIP_TYPES = ['paratext', 'erratum', 'retraction', 'peer-review', 'dataset', 'preprint', 'other', 'supplementary-materials']

TOPICS = {'tACS': r'\btacs\b|transcranial alternating current', 'TMS': r'\br?tms\b|transcranial magnetic stimulation',
          'MEG': r'\bmeg\b|magnetoencephalogra', 'EEG': r'\beeg\b|electroencephalogra',
          'OPM-MEG': r'\bopm\b|optically pumped magnetomet', 'Alzheimer’s disease': r'alzheimer',
          'Epilepsy': r'epilep|seizure', 'tDCS': r'\btdcs\b|transcranial direct current',
          'Brain networks': r'network|connectiv', 'Computational modelling': r'modell?ing|simulation',
          'Biomarkers': r'biomarker', 'Excitation–inhibition': r'excitation|inhibition',
          'Brain stimulation': r'stimulation', 'Neural oscillations': r'oscillat|gamma|theta',
          'Electric-field modelling': r'electric.field', 'Neuroimaging': r'neuroimaging|\bmri\b',
          'Parkinson’s disease': r'parkinson', 'Multiple sclerosis': r'multiple sclerosis'}
# Keywords for the "How our topics connect" network on the site (network.js gives each a Dutch name and a group).
# Matched against the title and the keywords OpenAlex assigns to the paper. A paper can have several.
KEYWORDS = {
    # methods
    'MEG': r'\bmeg\b|magnetoencephalogra',
    'OPM-MEG': r'optically.pumped|\bopms?\b',
    'EEG': r'\beeg\b|electroencephalogra',
    'Functional connectivity': r'functional connectivity|functional (brain )?networks?|phase lag|amplitude envelope|'
                               r'effective connectivity|directed connectivity|transfer entropy|synchroni[sz]|coherence',
    'Structural connectivity': r'structural connectivity|structural (brain )?networks?|structural connectome|'
                               r'diffusion (tensor|mri|weighted)|white matter|tractograph',
    'Network topology': r'minimum spanning tree|topolog|graph theor|centrality|\bhubs?\b|small.world|leaf fraction|'
                        r'modularity|rich.club|complex networks?',
    'Brain rhythms': r'oscillat|(alpha|beta|theta|delta|gamma)[ -](band|power|activity|rhythm)|spectral|'
                     r'dominant frequency|slowing|frequency band',
    'Source localisation': r'source locali|beamform|virtual electrode|source reconstruct|inverse (problem|solution)',
    'Computational modelling': r'neural mass|computational model|whole.brain model|spreading model|in silico|simulat|'
                               r'model(l)?ing|digital twin',
    'Brain stimulation': r'stimulation|\br?tms\b|\btacs\b|\btdcs\b|neuromodulat',
    'Machine learning': r'machine learning|deep learning|graph neural|classifier|artificial intelligence',
    'Blood & CSF biomarkers': r'cerebrospinal|\bcsf\b|plasma|blood.based|amyloid|\bp?-?tau\b|neurofilament',
    'Resting state': r'resting.state',
    # conditions
    'Alzheimer’s disease': r'alzheimer',
    'Dementia': r'dementia|frontotemporal|lewy',
    'Cognitive decline': r'cognitive (impairment|decline)|\bmci\b|\bscd\b',
    'Epilepsy': r'epilep|seizure|ictal',
    'Brain tumours': r'glioma|tumou?r|meningioma|brain cancer',
    'Parkinson’s disease': r'parkinson',
    'Multiple sclerosis': r'multiple sclerosis',
    'ALS': r'amyotrophic lateral|\bals\b|motor neuron disease',
    'Delirium & consciousness': r'delirium|intensive care|\bicu\b|\bcoma\b|consciousness|anesthe|anaesthe',
    'Psychiatry & addiction': r'depress|schizophren|obsessive|psychiatr|\bocd\b|psychosis|smok|craving|addict',
    'Cerebral palsy & spasticity': r'cerebral palsy|spastic|rhizotomy',
    # themes
    'Excitation–inhibition': r'excitat|hyperexcitab|e/i (balance|ratio)|inhibitory',
    'Cognition': r'cognitive (performance|function)|memory|executive function|attention|cognition|neuropsycholog',
    'Prognosis': r'prognos|predict|outcome|progression|follow.up|longitudinal',
    'Neurosurgery': r'surger|surgical|resection|preoperative|intraoperative',
    'Children': r'p(a)?ediatric|child|infant|neonat|preterm|adolescen',
    'Ageing': r'\bag(e)?ing\b|older adults|elderly|lifespan',
}


def keywords_for(title, openalex_keywords):
    text = ' | '.join([title] + [k.get('display_name') or '' for k in openalex_keywords or []])
    return [k for k, p in KEYWORDS.items() if re.search(p, text, re.I)]

ABSTRACT_CODE = re.compile(r'^\[?\s*([A-Z]{1,3})\s?[\-‐–]?\s?(\d+(?:[.\-‐–][\dA-Za-z]+)*)\s*\]?\s*(:?)\s')
STRONG_CODES = {'PO', 'PL', 'IC', 'EP', 'FV', 'OP', 'OC', 'SY'}
PARTICLES = {'van', 'der', 'de', 'den', 'het', 'ten', 'ter', 'te', 'von', 'la', 'le', 'du', 'da', 'di'}



def is_abstract(title, venue, issue='', first='', last=''):
    """Return why a work looks like a conference abstract (or a repository copy), or '' if it looks like a paper."""
    issue, first, last = str(issue or ''), str(first or ''), str(last or '')
    if re.search(r'repository|^pure\b', venue or '', re.I):
        return 'repository copy'
    if re.search(r'(^|[^a-z])s\d|suppl|_part', issue, re.I):
        return 'supplement issue'
    if re.match(r'^S\d', first):
        return 'supplement page'
    if re.match(r'^e\d{1,4}$', first) and (not last or last == first):
        return 'meeting abstract page'
    m = ABSTRACT_CODE.match(title)
    if m and (m.group(3) or '[' in m.group(0) or m.group(1) in STRONG_CODES
              or (m.group(1) in {'P', 'O', 'S'} and re.fullmatch(r'\d{1,3}(?:[.\-‐–][\dA-Z]{1,3})+', m.group(2)))):
        return 'abstract code in title'
    letters = re.sub(r'[^A-Za-z]', '', title)
    if len(letters) > 20 and sum(c.isupper() for c in letters) / len(letters) > 0.8:
        return 'title in capitals'
    if re.match(r'journal of vision', venue or '', re.I) and first.isdigit() and int(first) >= 100:
        return 'meeting abstract (VSS)'
    return ''


# ---------- Summaries ----------
SUMMARY_FILE = ROOT / 'summaries.json'
CONCLUSION = re.compile(r'\b(in conclusion|to conclude|we conclude|these (?:results|findings|data) (?:suggest|indicate|show|demonstrate)|'
                        r'our (?:results|findings) (?:suggest|indicate|show|demonstrate)|this (?:study|work) (?:shows|demonstrates|suggests))', re.I)


def abstract_text(inverted):
    if not inverted:
        return ''
    words = sorted((p, w) for w, ps in inverted.items() for p in ps)
    return ' '.join(w for _, w in words)


def extract_summary(abstract):
    """Pick the conclusion sentence of an abstract."""
    head = re.search(r'\b(?:conclusions?|interpretation|significance)\s*[:.]?\s+(?=[A-Z])', abstract, re.I)
    if head and head.end() < len(abstract) - 30:
        abstract = abstract[head.end():]
        sentences = re.split(r'(?<=[.!?])\s+(?=[A-Z])', abstract.strip())
        return sentences[0].strip()
    sentences = [x.strip() for x in re.split(r'(?<=[.!?])\s+(?=[A-Z])', abstract.strip()) if len(x.split()) > 6]
    if not sentences:
        return ''
    return next((x for x in reversed(sentences) if CONCLUSION.search(x)), sentences[-1])


def claude_summary(title, abstract):
    key = os.environ.get('ANTHROPIC_API_KEY')
    if not key:
        return None
    prompt = (f'Title: {title}\n\nAbstract: {abstract}\n\n'
              'Write ONE sentence (at most 30 words) that tells an interested non-specialist what this study did '
              'and found. Plain language, no jargon or abbreviations, no hype, nothing that is not in the abstract. '
              'Also give the same sentence in Dutch. Reply with JSON only: {"en": "...", "nl": "..."}')
    r = requests.post('https://api.anthropic.com/v1/messages', timeout=60, json={
        'model': os.environ.get('ANTHROPIC_MODEL', 'claude-haiku-5-5'), 'max_tokens': 4000,
        # Thinking counts against max_tokens; low effort keeps it short, and the schema makes the reply plain JSON.
        'output_config': {'effort': 'low', 'format': {'type': 'json_schema', 'schema': {
            'type': 'object', 'additionalProperties': False, 'required': ['en', 'nl'],
            'properties': {'en': {'type': 'string'}, 'nl': {'type': 'string'}}}}},
        'messages': [{'role': 'user', 'content': prompt}]},
        headers={'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json'})
    r.raise_for_status()
    body = r.json()
    text = ''.join(b.get('text', '') for b in body.get('content', []) if b.get('type') == 'text')
    found = re.search(r'\{.*\}', text, re.S)
    if not found:
        raise ValueError(f"no JSON in reply (stop_reason {body.get('stop_reason')})")
    out = json.loads(found.group(0))
    return {'en': out['en'].strip(), 'nl': out.get('nl', '').strip(), 'by': 'claude'}


CLAUDE_OFF = False


def summarise(cache, wid, title, abstract):
    """Return the cached summary for a work, making one if needed."""
    have = cache.get(wid)
    if have and (have.get('by') != 'extract' or not os.environ.get('ANTHROPIC_API_KEY')):
        return have
    if not abstract or len(abstract.split()) < 40:
        return have
    try:
        made = None if CLAUDE_OFF else claude_summary(title, abstract)
    except Exception as e:  # a failed summary must never stop the update
        detail = getattr(getattr(e, 'response', None), 'text', '') or ''
        print(f'  ! summary for {wid} failed: {e} {detail[:500]}')
        status = getattr(getattr(e, 'response', None), 'status_code', 0) or 0
        if 400 <= status < 500 and status != 429:  # bad key, no credit or unknown model: stop asking for this run
            globals()['CLAUDE_OFF'] = True
            print('  ! Claude summaries switched off for this run; using abstract sentences instead')
        made = None
    if not made:
        text = extract_summary(abstract)
        made = {'en': text, 'by': 'extract'} if text else None
    if made:
        cache[wid] = made
    return made


session = requests.Session()
session.headers['User-Agent'] = 'DynamicBrainLab-publication-sync/2.0 (+https://github.com/dynamic-brain-lab/DBL)'


def get(path, **params):
    """GET from the OpenAlex API, retrying briefly on rate limits and server errors."""
    key = os.environ.get('OPENALEX_API_KEY')
    if key:
        params['api_key'] = key
    for attempt in range(5):
        r = session.get(API + path, params=params, timeout=60)
        if r.status_code in (429, 500, 502, 503, 504):
            time.sleep(2 ** attempt * 2)
            continue
        r.raise_for_status()
        return r.json()
    r.raise_for_status()
    raise RuntimeError('OpenAlex did not answer: ' + path)


def short_id(url):
    return (url or '').rstrip('/').rsplit('/', 1)[-1]


def norm(text):
    text = unicodedata.normalize('NFKD', text or '').encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]', '', text.lower())


def surname(name):
    return norm(name.split()[-1]) if name.strip() else ''


def affiliated(item):
    """True if an OpenAlex author or authorship mentions an Amsterdam affiliation."""
    names = [i.get('display_name') or '' for i in item.get('institutions') or item.get('last_known_institutions') or []]
    names += [(a.get('institution') or {}).get('display_name') or '' for a in item.get('affiliations') or []]
    names += item.get('raw_affiliation_strings') or []
    return any(AFFIL.search(n) for n in names)


def candidates(query):
    found = get('/authors', search=query, per_page=25,
                select='id,display_name,orcid,works_count,last_known_institutions,affiliations')['results']
    return [a for a in found if surname(a['display_name']) == surname(query)]


# ---------- 1. Who is who in OpenAlex ----------
def resolve(name, cfg):
    """Return (author ids, orcid, needs_affiliation_check)."""
    orcid = (cfg.get('orcid') or '').strip().replace('https://orcid.org/', '')
    ids = [short_id(i) for i in cfg.get('openalex') or [] if i]
    if ids:
        return ids, orcid, False
    if orcid:
        try:
            return [short_id(get('/authors/orcid:' + orcid, select='id')['id'])], orcid, False
        except requests.HTTPError as e:
            if e.response is None or e.response.status_code != 404:
                raise
            print(f'  ! {name}: ORCID {orcid} not (yet) in OpenAlex; matching by ORCID on papers only')
            return [], orcid, False
    queries = cfg.get('search') or name
    queries = [queries] if isinstance(queries, str) else queries
    ids = []
    for q in queries:
        ids += [short_id(a['id']) for a in candidates(q) if affiliated(a) and a.get('works_count')]
    return sorted(set(ids)), '', True


def lookup():
    for name, cfg in CONFIG['members'].items():
        queries = cfg.get('search') or name
        print('\n' + name)
        for q in [queries] if isinstance(queries, str) else queries:
            for a in candidates(q):
                inst = ', '.join(i['display_name'] for i in a.get('last_known_institutions') or [])
                mark = '*' if affiliated(a) else ' '
                print(f"  {mark} {short_id(a['id']):<13} {a['display_name']:<28} {a.get('works_count', 0):>4} works  "
                      f"orcid={short_id(a.get('orcid')) or '-':<20} {inst}")
    print('\n* = Amsterdam affiliation. Copy the right ids into openalex-members.json, or better, the ORCID.')


# ---------- 2. Formatting ----------
def cite_name(display):
    """'Anne M. van Nifterick' -> 'van Nifterick AM'."""
    parts = display.replace('.', '. ').split()
    if len(parts) < 2:
        return display
    i = len(parts) - 1
    while i > 1 and parts[i - 1].lower() in PARTICLES:
        i -= 1
    last = ' '.join(parts[i:])
    initials = ''.join(p[0] for p in parts[:i] if p[0].isalpha()).upper()
    return f'{last} {initials}'.strip()


def source_line(w):
    names = [cite_name((a.get('author') or {}).get('display_name') or '') for a in w.get('authorships') or []]
    names = [n for n in names if n]
    authors = ', '.join(names) if len(names) <= 8 else ', '.join(names[:6]) + ', …, ' + names[-1]
    src = ((w.get('primary_location') or {}).get('source') or {}).get('display_name') or ''
    b = w.get('biblio') or {}
    ref = b.get('volume') or ''
    if b.get('issue'):
        ref += f"({b['issue']})"
    if b.get('first_page'):
        ref += ':' + b['first_page'] + (f"–{b['last_page']}" if b.get('last_page') and b['last_page'] != b['first_page'] else '')
    venue = ' '.join(x for x in (src, ref) if x)
    return ' · '.join(x for x in (authors, venue) if x)


def link(w):
    if w.get('doi'):
        return w['doi'].replace('http://', 'https://')
    url = (w.get('primary_location') or {}).get('landing_page_url') or ''
    return url if url.startswith('https://') else w['id'].replace('http://', 'https://')


# ---------- 3. Fetch and build ----------
def main(dry_run=False):
    by_id, by_orcid, check_affil, unresolved = {}, {}, set(), []
    for name, cfg in CONFIG['members'].items():
        if cfg.get('skip'):
            unresolved.append(name)
            continue
        ids, orcid, check = resolve(name, cfg)
        if not ids and not orcid:
            print(f'  - {name}: not found in OpenAlex; keeping the hand-written entries')
            unresolved.append(name)
            continue
        for i in ids:
            by_id[i] = name
        if orcid:
            by_orcid[orcid] = name
        if check:
            check_affil.add(name)
        print(f'  + {name}: {", ".join(ids) or "-"}{"  orcid " + orcid if orcid else ""}{"  (name match)" if check else ""}')

    if not by_id and not by_orcid:
        raise RuntimeError('No members could be found in OpenAlex')

    works = {}
    filters = [f'from_publication_date:{SINCE}-01-01', 'is_retracted:false'] + [f'type:!{t}' for t in SKIP_TYPES]
    keys = [('author.id', i) for i in by_id] + [('author.orcid', 'https://orcid.org/' + o) for o in by_orcid]
    for field in ('author.id', 'author.orcid'):
        values = [v for f, v in keys if f == field]
        for start in range(0, len(values), 50):  # OpenAlex allows up to 100 OR-values per filter
            cursor = '*'
            while cursor:
                page = get('/works', filter=','.join(filters + [f'{field}:' + '|'.join(values[start:start + 50])]),
                           per_page=200, cursor=cursor,
                           select='id,doi,title,display_name,publication_year,publication_date,type,'
                                  'primary_location,biblio,authorships,abstract_inverted_index,keywords')
                for w in page['results']:
                    works[w['id']] = w
                cursor = page['meta'].get('next_cursor') if page['results'] else None

    exclude_file = ROOT / 'publications-exclude.json'
    exclude = json.loads(exclude_file.read_text(encoding='utf-8')) if exclude_file.exists() else {}
    excluded = {norm(x) for x in exclude.get('remove', [])}
    forced = {norm(x) for x in exclude.get('keep', [])}
    summaries = json.loads(SUMMARY_FILE.read_text(encoding='utf-8')) if SUMMARY_FILE.exists() else {}
    skipped = {}

    records = {}
    for w in works.values():
        title = re.sub(r'<[^>]+>', '', w.get('display_name') or w.get('title') or '').strip()
        if not title or not w.get('publication_year'):
            continue
        b = w.get('biblio') or {}
        venue = ((w.get('primary_location') or {}).get('source') or {}).get('display_name') or ''
        ids = {norm(w.get('doi') or ''), norm(short_id(w['id'])), norm(title)} - {''}
        why = '' if ids & forced else is_abstract(title, venue, b.get('issue'), b.get('first_page'), b.get('last_page'))
        if ids & excluded:
            why = 'publications-exclude.json'
        if why:
            skipped[why] = skipped.get(why, 0) + 1
            continue
        members = []
        for a in w.get('authorships') or []:
            au = a.get('author') or {}
            name = by_id.get(short_id(au.get('id'))) or by_orcid.get(short_id(au.get('orcid')))
            if not name or name in members:
                continue
            if name in check_affil and not affiliated(a):
                continue  # same name, but not our colleague on this paper
            members.append(name)
        if not members:
            continue
        key = norm(w['doi']) if w.get('doi') else norm(title)
        row = dict(title=title, year=w['publication_year'], date=w.get('publication_date') or '',
                   url=link(w), source=source_line(w), members=members,
                   topics=[t for t, p in TOPICS.items() if re.search(p, title, re.I)] or ['Other'],
                   keywords=keywords_for(title, w.get('keywords')),
                   openalex=short_id(w['id']), synced=True)
        summary = summarise(summaries, short_id(w['id']), title, abstract_text(w.get('abstract_inverted_index')))
        if summary and summary.get('en'):
            row['summary'] = summary['en']
            if summary.get('nl'):
                row['summary_nl'] = summary['nl']
        same_title = next((k for k, r in records.items() if norm(r['title']) == norm(title)), None)
        if same_title:  # keep one version of a paper that OpenAlex lists twice
            old = records[same_title]
            old['members'] = list(dict.fromkeys(old['members'] + members))
            continue
        records[key] = row

    if not records:
        raise RuntimeError('OpenAlex returned no papers; publications.json left unchanged')

    # Keep hand-written entries for members that OpenAlex does not cover (e.g. new PhD candidates).
    path = ROOT / 'publications.json'
    old = json.loads(path.read_text(encoding='utf-8')) if path.exists() else []
    titles = {norm(r['title']): r for r in records.values()}
    kept = 0
    for r in old:
        if r.get('synced'):
            continue
        missing = [n for n in r.get('members', []) if n in unresolved]
        if not missing:
            continue
        match = titles.get(norm(r['title']))
        if match:
            match['members'] = list(dict.fromkeys(match['members'] + missing))
        else:
            r = dict(r, members=missing, synced=False)
            r.pop('pure', None)
            records['manual:' + norm(r['title'])] = r
            kept += 1

    out = sorted(records.values(), key=lambda r: r['title'])
    out.sort(key=lambda r: (r['year'], r.get('date') or ''), reverse=True)
    print(f'{len(works)} works fetched, {len(out)} in catalogue ({kept} kept by hand), since {SINCE}')
    print('  left out: ' + (', '.join(f'{n} {why}' for why, n in sorted(skipped.items())) or 'nothing'))
    print(f'  with summary: {sum("summary" in r for r in out)}')
    for name in CONFIG['members']:
        print(f'  {name}: {sum(name in r["members"] for r in out)}')
    if not dry_run:
        path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        SUMMARY_FILE.write_text(json.dumps(summaries, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')


if __name__ == '__main__':
    if '--lookup' in sys.argv:
        lookup()
    else:
        main(dry_run='--dry-run' in sys.argv)
