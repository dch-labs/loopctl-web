# loopctl-site

The website for [loopctl](https://github.com/dch-labs/loopctl) — a landing page
and the full knowledge base, served at **https://loopctl.rs** via GitHub Pages.

Built with [Astro](https://astro.build) + [Starlight](https://starlight.astro.build)
(the docs engine behind the knowledge base), themed as an editorial "printing
house": paper and ink, Fraunces for display, Newsreader for text, JetBrains Mono
for code, a light **paper** and dark **dim** mode.

## Commands

| Command | What it does |
|---|---|
| `npm install` | install dependencies |
| `npm run dev` | dev server at `localhost:4321` |
| `npm run build` | static build into `dist/`: the search index and the whole knowledge base as one PDF |
| `npm run build:pdf` | re-print the knowledge base PDF from the current `dist/` |
| `npm run preview` | serve the production build locally |
| `npm run port:kb` | re-port the knowledge base markdown (see below) |

## Content pipeline

The knowledge base markdown lives in this repository under `knowledge-base/` —
it is the source of truth for the *words*; this repo owns the presentation.
The pages under `src/content/docs/` are generated from it and committed, so
the site builds anywhere without extra steps.

`npm run port:kb` re-runs the port (`scripts/port-kb.mjs`):

- strips numeric filename prefixes and folder numbering into clean URLs
  (`02-engine/06-compaction.md` → `/engine/compaction/`),
- extracts each page's `# Heading` into frontmatter `title`,
- adds `sidebar.order` from the numeric prefixes so reading order survives,
- rewrites relative `.md` links into site-absolute URLs,
- maps folder `README.md` files to section index pages.

Ported output is committed, so the site builds standalone.

## The knowledge base as a PDF

Every build also prints the whole knowledge base into
`dist/loopctl-knowledge-base.pdf`, served at `/loopctl-knowledge-base.pdf`:
about 330 A4 pages, typeset as a paper (a title block with an abstract on
page one, numbered sections in a serif, justified paragraphs, rule-only
tables, typewriter code, a centred page number), with a table of
contents, bookmarks per section and page, the mermaid diagrams, and page links
that jump inside the file. The site offers it through a PDF icon beside the
theme toggle in the knowledge base header (it downloads the file), and on the
landing page a quiet View PDF / Download PDF row under the section list, a
footer link, and a line on the guide page.

`scripts/build-pdf.mjs` runs after `astro build`. It serves `dist/` over a
local port, opens a real page in headless Chrome (puppeteer), and replaces the
body with every page's content in sidebar order, so the PDF is exactly what the
site renders: the built stylesheets and syntax colours all apply, and links
between pages become anchors. `scripts/kb-print.css` re-typesets that content
for A4 (STIX Two Text at 10pt, headings numbered `1`, `1.1`, `1.1.1`). The fonts are embedded as devDependencies
(`@fontsource/stix-two-text`, `@fontsource/jetbrains-mono`, with DejaVu Serif
and Mono for arrows and mathematical signs), so the file typesets the same on
a CI runner as locally.

### Workflow for a content change

Since the reader-voice rewrite (PR #3), the words live in `src/content/docs/`:
edit the pages there directly, and keep `knowledge-base/` factually in sync when
you can — it is the retained pre-rewrite source and reads as different prose.
`npm run port:kb` is kept for reference, but running it against today's
`knowledge-base/` would overwrite the rewrite, so do not run it as part of a
normal edit.

1. Edit the page under `src/content/docs/` (new pages: copy the frontmatter
   shape — `title` plus `sidebar: order` for sections that use it).
2. Run `npm run style` and `npm run facts` (see STYLE.md); fix what they flag.
3. For a brand-new section only: add one sidebar entry in
   `astro.config.mjs`.
4. Commit, push — CI deploys.

## Deployment

GitHub Actions builds and deploys on every push to `master`
(`.github/workflows/deploy.yml`). One-time setup in GitHub:

1. Push this repository to `dch-labs/loopctl-web`.
2. Repo Settings → Pages → Source: **GitHub Actions**.
3. For https://loopctl.rs: add the custom domain in Settings → Pages (the
   `public/CNAME` file is already in the build) and create the DNS records
   GitHub shows you (ALIAS/AAAA for the apex, CNAME for `www`).

The Starlight search index is built at deploy time by Pagefind — no external
service involved.
