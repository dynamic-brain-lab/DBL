# Editing the website

The site's texts, team profiles and photos can be changed in a visual editor,
**Pages CMS** (free, at <https://app.pagescms.org>). You fill in forms; nothing to do
with HTML. Publications are not in the editor: they keep updating from OpenAlex.

## One-time setup (W, about 5 minutes)

1. Go to <https://app.pagescms.org> and choose **Sign in with GitHub**.
2. When asked, **install the Pages CMS GitHub App** on the `dynamic-brain-lab`
   organization. Choosing "Only select repositories" with just `DBL` is enough.
3. Open the `dynamic-brain-lab/DBL` project, branch `main`. You should see **People** and
   a **Page texts** group in the sidebar.
4. Invite Nadia: open **Collaborators**, choose **Invite collaborator**, enter her e-mail
   address and send. She doesn't need a GitHub account.

## Logging in (Nadia and other editors)

1. Open the invitation e-mail from Pages CMS and follow the link.
2. Sign in with **the same e-mail address** the invitation went to.
3. Next time, go straight to <https://app.pagescms.org> and sign in the same way. The DBL
   project is under your shared projects.

## Making a change

1. In the sidebar pick **People** or one of the **Page texts** (Menu bar, Top of the page,
   Why dynamics, Mission, …). The fields follow the order of the page.
2. Change the text and press **Save**.
3. After a minute or two the live site shows the change:
   <https://dynamic-brain-lab.github.io/DBL/>. Refresh the page if you still see the old text.

Good to know:

- Most texts come in three versions: **English** and **Dutch** (shown with "For everyone")
  and **For researchers** (shown when a visitor picks "For researchers", always English).
  Update all versions that exist.
- A few texts contain small tags such as `<b>…</b>` (bold) or `<a href="…">…</a>` (a
  link). Leave the tags in place and edit only the words between them.
- **Photos:** in a person's profile, click the photo field and upload any photo. After
  saving, it is cropped to a square and made small automatically.
- **New person:** in People, open the right group and add an item. Their papers only
  appear on the site once W (or Claude) adds them to the publication lists; the "Name in
  the publications list" field links them.
- **Removing a person:** delete them from their group. A group with nobody left is hidden.
- Every save is a normal change in GitHub, so anything can be undone from the history.

## How it works (for maintainers)

- `content/site/*.json` hold the page texts and `content/people.json` the team.
  `.pages.yml` tells Pages CMS which fields to show.
- In `index.html` every editable text has a `data-cms="file.path"` attribute.
  `tools/site_content.py build` swaps the text in those elements (nothing else in the page
  changes) and generates `people.html` from `content/people.json`.
- The workflow `.github/workflows/content.yml` runs on every push to `main`:
  - after an edit in the editor (content files or photos changed) it runs `build` and
    commits the updated HTML;
  - after a hand edit of `index.html` or `people.html` it runs `extract`, which copies the
    texts back into the content files, so editing the HTML directly keeps working.
- New text added to `index.html` by hand only becomes editable once it gets a `data-cms`
  attribute, a value in the matching `content/site/*.json` file and a field in
  `.pages.yml`.
- `python tools/site_content.py check` reports whether the HTML and the content files agree.
