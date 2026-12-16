"""Keeps the website's text in step with the content files that the visual editor
(Pages CMS, configured in .pages.yml) edits.

    python tools/site_content.py build     content/*.json  ->  index.html, people.html
    python tools/site_content.py extract   index.html, people.html  ->  content/*.json
    python tools/site_content.py check     exit 1 if build would change anything

index.html stays the page itself: every editable text carries a data-cms="file.path"
attribute, and build only swaps the text inside those elements, so layout, styling and
scripts are never touched. people.html is generated in full from content/people.json.
The GitHub workflow .github/workflows/content.yml runs build after an edit in the
editor, and extract after someone edits the HTML by hand, so both routes keep working.
Standard library only; Pillow is used when present to shrink uploaded photos.
"""
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from htmltree import parse, inner  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE_DIR = os.path.join(ROOT, 'content', 'site')
PEOPLE_JSON = os.path.join(ROOT, 'content', 'people.json')
INDEX = os.path.join(ROOT, 'index.html')
PEOPLE = os.path.join(ROOT, 'people.html')
PHOTO_DIR = 'img/people'
PHOTO_PX = 240

ENTITY = re.compile(r'&(?!(?:[a-zA-Z][a-zA-Z0-9]*|#\d+|#x[0-9a-fA-F]+);)')


def to_text(fragment):
    """HTML fragment -> what the editor shows (only &amp; is made readable)."""
    return fragment.replace('&amp;', '&')


def to_html(text):
    """Editor text -> HTML fragment. Tags such as <b> or <a href> are kept as typed."""
    return ENTITY.sub('&amp;', text.replace('\r\n', '\n'))


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def write(path, text):
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def load_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def dump_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    write(path, json.dumps(data, ensure_ascii=False, indent=2) + '\n')


# ---------------------------------------------------------------- index.html

def cms_nodes(src):
    return [n for n in parse(src).walk() if 'data-cms' in n.attrs]


def get_path(data, path):
    for part in path:
        if not isinstance(data, dict) or part not in data:
            return None
        data = data[part]
    return data if isinstance(data, str) else None


def set_path(data, path, value):
    for part in path[:-1]:
        data = data.setdefault(part, {})
    data[path[-1]] = value


def site_files():
    out = {}
    if os.path.isdir(SITE_DIR):
        for name in sorted(os.listdir(SITE_DIR)):
            if name.endswith('.json'):
                out[name[:-5]] = load_json(os.path.join(SITE_DIR, name), {})
    return out


def build_index(src, files):
    edits = []
    for n in cms_nodes(src):
        file, *path = n.attrs['data-cms'].split('.')
        value = get_path(files.get(file, {}), path)
        if value is None:
            continue  # not in the content files: leave the page as it is
        new = to_html(value)
        if new != inner(src, n):
            edits.append((n.open_end, n.close_start, new))
        # a visible e-mail address also updates its mailto: link
        if n.tag == 'a' and re.fullmatch(r'[^@\s<>"]+@[^@\s<>"]+\.[a-z]{2,}', value.strip()):
            tag = src[n.start:n.open_end]
            new_tag = re.sub(r'href="mailto:[^"?]*', 'href="mailto:' + value.strip(), tag)
            if new_tag != tag:
                edits.append((n.start, n.open_end, new_tag))
    for a, b, new in sorted(edits, reverse=True):
        src = src[:a] + new + src[b:]
    return fit_hero_lines(src)


def fit_hero_lines(src):
    """The hero heading sizes itself by its longest line (--c); keep that in step."""
    def fix(m):
        lines = re.findall(r'<span [^>]*class="ln[^"]*"[^>]*>(.*?)</span>', m.group(0))
        if not lines:
            return m.group(0)
        n = max(len(html.unescape(re.sub(r'<[^>]+>', '', t))) for t in lines)
        return re.sub(r'--c:\d+', f'--c:{n}', m.group(0), count=1)
    return re.sub(r'<h1 [^>]*style="--c:\d+"[^>]*>.*?</h1>', fix, src, flags=re.S)


def extract_index(src, files):
    for n in cms_nodes(src):
        file, *path = n.attrs['data-cms'].split('.')
        set_path(files.setdefault(file, {}), path, to_text(inner(src, n)))
    return files


# ---------------------------------------------------------------- people.html

SECTION_START = '<section class="band" id="people">'
PLACEHOLDER = re.compile(r'(:\s*(pending|volgt)$)|^(biography to be added\.?|biografie volgt\.?|to be added|volgt)$', re.I)


def two(en, nl):
    """Short bilingual label, the way the site writes it."""
    nl = nl if nl else en
    return f'<span class="l-en">{to_html(en)}</span><span class="l-nl">{to_html(nl)}</span>'


def three(tag, v):
    out = ''
    for cls, key in (('aud-gen l-en', 'en'), ('aud-gen l-nl', 'nl'), ('aud-pro', 'pro')):
        if v.get(key):
            out += f'<{tag} class="{cls}">{to_html(v[key])}</{tag}>'
    return out


def lang_pair(src, node):
    """{'en','nl'} from <x><span class=l-en>..</span><span class=l-nl>..</span></x>, or plain text."""
    if node is None:  # optional element that is not on the page (e.g. an empty profile hint)
        return {'en': '', 'nl': ''}
    en = [c for c in node.walk() if 'l-en' in c.classes]
    nl = [c for c in node.walk() if 'l-nl' in c.classes]
    if en or nl:
        return {'en': to_text(inner(src, en[0])) if en else '', 'nl': to_text(inner(src, nl[0])) if nl else ''}
    t = to_text(inner(src, node))
    return {'en': t, 'nl': ''}


def photo_src(path):
    return path.lstrip('/')


def render_member(m, first):
    name = to_html(m.get('name', ''))
    member = html.escape(m.get('publication_name') or m.get('name', ''), quote=True)
    alt = html.escape(m.get('name', ''), quote=True)
    out = f'<details class="person" data-member="{member}"><summary>'
    if m.get('photo'):
        lazy = '' if first else ' loading="lazy"'
        out += (f'<img alt="{alt}" class="avatar profile-photo" height="200"{lazy} '
                f'src="{html.escape(photo_src(m["photo"]), quote=True)}" width="200"/>')
    role = m.get('role') or {}
    out += f'<h3>{name}</h3><p class="role">{two(role.get("en", ""), role.get("nl", ""))}</p></summary><div class="profile-body">'
    about = {k: v for k, v in (m.get('about') or {}).items() if v and v.strip()}
    if about:
        out += '<h4>' + two('About', 'Over') + '</h4>' + three('p', about)
    # Research interests are no longer shown on the site (removed December 2026).
    links = []
    if (m.get('email') or '').strip():
        e = m['email'].strip()
        links.append(f'<a href="mailto:{html.escape(e, quote=True)}">{to_html(e)}</a>')
    for link in m.get('links') or []:
        url = (link.get('url') or '').strip()
        label = link.get('label') or {}
        if not url or not (label.get('en') or '').strip():
            continue
        text = to_html(label['en']) if not label.get('nl') or label['nl'] == label['en'] else two(label['en'], label['nl'])
        links.append(f'<a href="{html.escape(url, quote=True)}" rel="noopener" target="_blank">{text}</a>')
    if links:
        out += '<h4>' + two('Contact & profiles', 'Contact & profielen') + '</h4><div class="profile-links">\n'
        out += '\n'.join(links) + '</div>'
    return out + '\n</div></details>\n'


def render_people(prefix, data):
    intro = data.get('intro', {})
    g = lambda k: intro.get(k) or {}
    out = prefix + SECTION_START + '<div class="wrap">\n<div class="sec-head">\n'
    out += f'<span class="eyebrow">{two(g("label").get("en", ""), g("label").get("nl", ""))}</span>\n'
    out += f'<h2>{two(g("heading").get("en", ""), g("heading").get("nl", ""))}</h2>\n'
    out += three('p', g('text')) + '</div>\n'
    if (g("hint").get("en") or '').strip():  # optional line under the intro; empty = not shown
        out += f'<p class="profile-hint">{two(g("hint").get("en", ""), g("hint").get("nl", ""))}</p>\n'
    first = True
    for group in data.get('groups', []):
        members = group.get('members') or []
        if not members:
            continue
        t = group.get('title') or {}
        out += f'<h3 class="team-group">{two(t.get("en", ""), t.get("nl", ""))}</h3><div class="people">\n'
        for m in members:
            out += render_member(m, first)
            first = False
        img = group.get('image') or {}
        if (img.get('src') or '').strip():
            out += (f'<figure class="team-figure"><img alt="{html.escape(img.get("alt", ""), quote=True)}" '
                    f'loading="lazy" src="{html.escape(photo_src(img["src"]), quote=True)}"/></figure>\n')
        out += '</div>\n'
    j = g('join_button')
    out += (f'<div style="margin-top:28px"><a class="btn btn-ghost" href="#contact">'
            f'{two(j.get("en", ""), j.get("nl", ""))}</a></div></div></section>\n')
    return out


def extract_people(src):
    root = parse(src)
    section = next(n for n in root.walk() if n.tag == 'section' and n.attrs.get('id') == 'people')
    find = lambda node, test: next((d for d in node.walk() if test(d)), None)
    head = find(section, lambda d: 'sec-head' in d.classes)
    paras = {k: '' for k in ('en', 'nl', 'pro')}
    for p in (c for c in head.children if c.tag == 'p'):
        key = 'pro' if 'aud-pro' in p.classes else 'nl' if 'l-nl' in p.classes else 'en'
        paras[key] = to_text(inner(src, p))
    join = find(section, lambda d: d.tag == 'a' and d.attrs.get('href') == '#contact')
    data = {'intro': {
        'label': lang_pair(src, find(head, lambda d: 'eyebrow' in d.classes)),
        'heading': lang_pair(src, find(head, lambda d: d.tag == 'h2')),
        'text': paras,
        'hint': lang_pair(src, find(section, lambda d: 'profile-hint' in d.classes)),
        'join_button': lang_pair(src, join),
    }, 'groups': []}
    group = None
    for n in section.walk():
        if n.tag == 'h3' and 'team-group' in n.classes:
            group = {'title': lang_pair(src, n), 'members': []}
            data['groups'].append(group)
        elif n.tag == 'details' and 'person' in n.classes:
            group['members'].append(extract_member(src, n))
        elif n.tag == 'figure' and 'team-figure' in n.classes:
            img = find(n, lambda d: d.tag == 'img')
            if img is not None:
                members = group.pop('members')   # keep the key order of content/people.json
                group['image'] = {'src': '/' + img.attrs.get('src', '').lstrip('/'), 'alt': img.attrs.get('alt', '')}
                group['members'] = members
    return data


def extract_member(src, n):
    find = lambda test: next((d for d in n.walk() if test(d)), None)
    img = find(lambda d: d.tag == 'img')
    h3 = find(lambda d: d.tag == 'h3')
    role = find(lambda d: 'role' in d.classes)
    body = find(lambda d: 'profile-body' in d.classes)
    name = to_text(inner(src, h3))
    m = {'name': name, 'publication_name': n.attrs.get('data-member', name),
         'photo': '/' + img.attrs['src'].lstrip('/') if img is not None else '',
         'role': lang_pair(src, role), 'about': {'en': '', 'nl': '', 'pro': ''},
         'interests': [], 'email': '', 'links': []}
    section = None
    for c in body.children:
        if c.tag == 'h4':
            section = lang_pair(src, c)['en']
            continue
        if section == 'About' and c.tag == 'p':
            key = 'pro' if 'aud-pro' in c.classes else 'nl' if 'l-nl' in c.classes else 'en'
            t = to_text(inner(src, c))
            m['about'][key] = '' if PLACEHOLDER.search(t.strip()) else t
        elif section == 'Research interests' and c.tag == 'ul':
            for li in (x for x in c.children if x.tag == 'li'):
                pair = lang_pair(src, li)
                if not PLACEHOLDER.search(pair['en'].strip()):
                    m['interests'].append(pair)
        elif section and section.startswith('Contact') and 'profile-links' in c.classes:
            for a in c.children:
                if a.tag != 'a':
                    continue  # "Email: pending" and similar placeholders
                href = html.unescape(a.attrs.get('href', ''))
                if (href.startswith('mailto:') and not m['email'] and not m['links']
                        and to_text(inner(src, a)).strip() == href[7:]):
                    m['email'] = href[7:]
                else:
                    pair = lang_pair(src, a)
                    if pair['nl'] == pair['en']:
                        pair['nl'] = ''
                    m['links'].append({'label': pair, 'url': href})
    return m


# ---------------------------------------------------------------- photos

def tidy_photos(data):
    """Turn an uploaded photo (any size or format) into a small square .webp like the others."""
    try:
        from PIL import Image, ImageOps
    except ImportError:
        return []
    changed = []
    for group in data.get('groups', []):
        for m in group.get('members') or []:
            rel = photo_src(m.get('photo') or '')
            path = os.path.join(ROOT, rel)
            if not rel or not os.path.exists(path):
                continue
            with Image.open(path) as im:
                if rel.endswith('.webp') and im.size[0] == im.size[1] and im.size[0] <= 2 * PHOTO_PX:
                    continue
                im = ImageOps.exif_transpose(im).convert('RGB')
                im = ImageOps.fit(im, (PHOTO_PX, PHOTO_PX), Image.LANCZOS, centering=(0.5, 0.4))
                name = re.sub(r'\(.*?\)', '', m.get('name') or 'photo').lower()
                slug = re.sub(r'[^a-z0-9]+', '-', name).strip('-') or 'photo'
                new_rel = f'{PHOTO_DIR}/{slug}.webp'
                os.makedirs(os.path.join(ROOT, PHOTO_DIR), exist_ok=True)
                im.save(os.path.join(ROOT, new_rel), 'WEBP', quality=82, method=6)
            if new_rel != rel:
                os.remove(path)
            m['photo'] = '/' + new_rel
            changed.append(new_rel)
    return changed


# ---------------------------------------------------------------- commands

def people_prefix(src):
    i = src.find(SECTION_START)
    return src[:i] if i >= 0 else ''


def build(write_files=True):
    changed = []
    index = read(INDEX)
    new_index = build_index(index, site_files())
    if new_index != index:
        changed.append('index.html')
        if write_files:
            write(INDEX, new_index)
    data = load_json(PEOPLE_JSON)
    if data is not None:
        if write_files and tidy_photos(data):
            dump_json(PEOPLE_JSON, data)
            changed.append('content/people.json')
        people = read(PEOPLE)
        new_people = render_people(people_prefix(people), data)
        if new_people != people:
            changed.append('people.html')
            if write_files:
                write(PEOPLE, new_people)
    return changed


def extract():
    files = extract_index(read(INDEX), site_files())
    for name, data in files.items():
        dump_json(os.path.join(SITE_DIR, name + '.json'), data)
    dump_json(PEOPLE_JSON, extract_people(read(PEOPLE)))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'check'
    if cmd == 'build':
        print('\n'.join(build()) or 'nothing to change')
    elif cmd == 'extract':
        extract()
        print('content files updated from the HTML')
    elif cmd == 'check':
        changed = build(write_files=False)
        if changed:
            print('out of date: ' + ', '.join(changed))
            sys.exit(1)
        print('index.html and people.html match the content files')
    else:
        sys.exit(__doc__)
