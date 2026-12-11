"""Minimal HTML tree with exact source offsets, so text can be swapped in place
without reformatting the rest of the file. Standard library only."""
from html.parser import HTMLParser

VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
        'source', 'track', 'wbr'}
RAW = {'script', 'style'}


class Node:
    def __init__(self, tag, attrs, parent, start, open_end):
        self.tag, self.attrs, self.parent = tag, dict(attrs), parent
        self.start, self.open_end = start, open_end      # '<tag ...>' spans start..open_end
        self.close_start = self.end = open_end            # '</tag>' spans close_start..end
        self.children, self.texts = [], []                # texts: (start, end) of direct text

    @property
    def classes(self):
        return (self.attrs.get('class') or '').split()

    def walk(self):
        yield self
        for c in self.children:
            yield from c.walk()

    def ancestors(self):
        n = self.parent
        while n is not None:
            yield n
            n = n.parent


class _Builder(HTMLParser):
    def __init__(self, src):
        super().__init__(convert_charrefs=False)
        self.src = src
        self.lines = [0]
        for i, ch in enumerate(src):
            if ch == '\n':
                self.lines.append(i + 1)
        self.root = Node('#root', {}, None, 0, 0)
        self.cur = self.root

    def _off(self):
        line, col = self.getpos()
        return self.lines[line - 1] + col

    def handle_starttag(self, tag, attrs):
        start = self._off()
        end = start + len(self.get_starttag_text())
        node = Node(tag, attrs, self.cur, start, end)
        self.cur.children.append(node)
        if tag not in VOID:
            self.cur = node

    def handle_startendtag(self, tag, attrs):
        start = self._off()
        node = Node(tag, attrs, self.cur, start, start + len(self.get_starttag_text()))
        self.cur.children.append(node)

    def handle_endtag(self, tag):
        start = self._off()
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is self.root:
            return  # stray end tag
        # close any unclosed children implicitly at this point
        c = self.cur
        while c is not n:
            c.close_start = c.end = start
            c = c.parent
        n.close_start = start
        n.end = self.src.index('>', start) + 1
        self.cur = n.parent

    def _text(self, length):
        start = self._off()
        self.cur.texts.append((start, start + length))

    def handle_data(self, data):
        self._text(len(data))

    def handle_entityref(self, name):
        self._text(len(name) + 2)

    def handle_charref(self, name):
        self._text(len(name) + 3)


def parse(src):
    b = _Builder(src)
    b.feed(src)
    b.close()
    return b.root


def inner(src, node):
    return src[node.open_end:node.close_start]


def has_text(src, node):
    return any(src[a:b].strip() for a, b in node.texts)
