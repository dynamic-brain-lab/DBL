# Publications and collaboration network

## How it works
- `publications.json` is the catalogue of recent papers. It feeds three parts of the site: the searchable list
  under Publications (`publications.js`), the per-person lists in the team profiles, and the
  "Who works with whom" network (`network.js`).
- `sync_openalex.py` refreshes `publications.json` from **OpenAlex** (openalex.org), a free and open database
  of research papers. It replaced the Pure scraper, which stopped working because the Amsterdam UMC Pure portal
  does not allow automated downloads.
- `.github/workflows/publications.yml` runs the sync on the 1st of every month, and on demand from the
  Actions tab ("Update publications from OpenAlex" → "Run workflow").
- Selected papers at the top of the Publications section are still edited by hand in `publications.html`.

## One-time setup
1. **API key (free).** Create an account at openalex.org, copy the key from openalex.org/settings/api, and add it
   in GitHub: Settings → Secrets and variables → Actions → New repository secret, name `OPENALEX_API_KEY`.
   The monthly run uses a few dozen requests, far inside the free daily allowance.
2. **ORCIDs (recommended).** In `openalex-members.json`, fill in each member's ORCID. With an ORCID the
   match is exact. Without one, the script searches by name and keeps only papers on which that name has an
   Amsterdam affiliation; this works well for distinctive names, but check the result.
   To see which OpenAlex profiles the script would pick, run locally:
   `pip install requests && OPENALEX_API_KEY=... python sync_openalex.py --lookup`
3. **Summaries (optional key).** Every paper gets a one-sentence summary from its abstract, stored in
   `summaries.json`. Without extra setup this is the conclusion sentence of the abstract. For a real
   plain-language summary in English and Dutch, add a secret `ANTHROPIC_API_KEY` (from console.anthropic.com);
   each paper is summarised only once, so this costs very little. To correct a summary, edit it in
   `summaries.json` and set its `"by"` to `"manual"`; the script will then leave it alone.
4. Run the workflow once by hand and check the counts it prints per member in the Actions log.

## Conference abstracts
OpenAlex also lists conference abstracts. The script leaves them out automatically (supplement issues,
abstract page numbers such as S20 or e86, poster codes such as "P3‐023:" in the title, titles in capitals,
repository copies). Fine-tune in `publications-exclude.json`: a DOI, OpenAlex id or title under `remove`
leaves a work out; under `keep` it brings back something removed by mistake.

## Settings in openalex-members.json
- `since`: first year to include (default 2015).
- Per member: `orcid`, or `openalex` author ids (several if OpenAlex split one person into more profiles),
  `search` (the name used for searching), or `"skip": true` to keep a hand-written list.
- Names must match `data-member` in `people.html` and the keys in `pure-members.json`.
- Members who cannot be found (e.g. new PhD candidates with no papers yet) keep any entries
  written by hand in `publications.json`.

## The network
- One circle per person in `pure-members.json` (order and names come from there); size = number of papers.
- A line joins two people who share papers; thicker = more shared papers. Click a circle for that
  person's shared papers grouped by collaborator, or a line for the papers of that pair. A period
  filter (all years / last 5 / last 2) is above the graph.
- It updates automatically whenever `publications.json` changes. No other maintenance is needed.
- Signals run along the links, like the hero network (left out for visitors who prefer reduced motion).

## The keyword network
- Below the co-author network: one circle per keyword, sized by its number of papers; a line joins keywords that
  often appear on the same papers (each keyword is linked to its 3 strongest partners, at least 2 shared papers).
- Keywords are the `keywords` field in `publications.json`, set by `sync_openalex.py` (the `KEYWORDS` list there)
  from each paper's title and the keywords OpenAlex gives it. To add or rename a keyword, edit `KEYWORDS` and add its
  Dutch name and group (method, condition or theme) to `KW` in `network.js`.

## Safety
If OpenAlex is unreachable or returns nothing, the script stops with an error and leaves
`publications.json` unchanged, so the website never loses its list. GitHub Pages branch deployments may not
start from a commit made by the workflow's token; if the site does not refresh, add a Pages deployment workflow.
