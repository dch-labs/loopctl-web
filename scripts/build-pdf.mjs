#!/usr/bin/env node
/* Builds the whole knowledge base into one PDF: dist/loopctl-knowledge-base.pdf.
 *
 * Runs after `astro build` (`npm run build` chains the two). The pages come
 * from dist/, so the PDF is exactly what the site renders: every stylesheet,
 * font and syntax colour is the built site's own. Headless Chrome opens a real
 * page, its body is replaced with every page's content in sidebar order, the
 * mermaid diagrams are rendered, and the result is printed with a title block,
 * a table of contents, bookmarks from the headings and a page-number footer.
 *
 * Links between pages become anchors inside the document. Links to pages the
 * PDF does not contain (the landing page) become absolute URLs to the site.
 *
 * Usage: node scripts/build-pdf.mjs   (needs a current dist/)
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const SITE = 'https://loopctl.rs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const OUT = join(DIST, 'loopctl-knowledge-base.pdf');
const PRINT_CSS = join(ROOT, 'scripts/kb-print.css');
const FONT_FILES = {
  SERIF_400: '@fontsource/stix-two-text/files/stix-two-text-latin-400-normal.woff2',
  SERIF_400I: '@fontsource/stix-two-text/files/stix-two-text-latin-400-italic.woff2',
  SERIF_700: '@fontsource/stix-two-text/files/stix-two-text-latin-700-normal.woff2',
  SERIF_700I: '@fontsource/stix-two-text/files/stix-two-text-latin-700-italic.woff2',
  SERIF_FALLBACK_400: '@fontsource/dejavu-serif/files/dejavu-serif-latin-400-normal.woff2',
  SERIF_FALLBACK_700: '@fontsource/dejavu-serif/files/dejavu-serif-latin-700-normal.woff2',
  MONO_400: '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2',
  MONO_700: '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2',
  MONO_FALLBACK_400: '@fontsource/dejavu-mono/files/dejavu-mono-latin-400-normal.woff2',
  MONO_FALLBACK_700: '@fontsource/dejavu-mono/files/dejavu-mono-latin-700-normal.woff2',
};
const MERMAID = join(ROOT, 'node_modules/mermaid/dist/mermaid.min.js');
const CI = Boolean(process.env.CI);

const SERIF_STACK =
  "'STIX Two Text', 'DejaVu Serif Fallback', 'DejaVu Serif', 'Times New Roman', Times, serif";
const MONO_STACK =
  "'KB Mono', 'DejaVu Sans Mono Fallback', 'DejaVu Sans Mono', Menlo, Consolas, monospace";
const TEXT_WIDTH_PX = Math.round(((210 - 50) * 96) / 25.4);
const PAPER = {
  background: '#ffffff',
  primaryColor: '#ffffff',
  primaryTextColor: '#1a1814',
  primaryBorderColor: '#dedad2',
  secondaryColor: '#f7f6f2',
  secondaryTextColor: '#1a1814',
  secondaryBorderColor: '#dedad2',
  tertiaryColor: '#f1efe9',
  tertiaryTextColor: '#1a1814',
  tertiaryBorderColor: '#dedad2',
  lineColor: '#7f7869',
  textColor: '#1a1814',
  titleColor: '#1a1814',
  clusterBkg: '#f7f6f2',
  clusterBorder: '#dedad2',
  edgeLabelBackground: '#ffffff',
  noteBkgColor: '#f1efe9',
  noteTextColor: '#1a1814',
  noteBorderColor: '#dedad2',
  actorBkg: '#ffffff',
  actorTextColor: '#1a1814',
  actorBorder: '#dedad2',
  actorLineColor: '#dedad2',
  signalColor: '#46413a',
  signalTextColor: '#1a1814',
  labelBoxBkgColor: '#f1efe9',
  labelBoxBorderColor: '#dedad2',
  labelTextColor: '#1a1814',
  loopTextColor: '#1a1814',
  activationBkgColor: '#f1efe9',
  activationBorderColor: '#dedad2',
  sequenceNumberColor: '#46413a',
};
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function serve() {
  const server = createServer(async (req, res) => {
    try {
      const pathname = normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
      const file = join(DIST, pathname);
      const served = join(file, 'index.html');
      const body = await readFile(file).catch(() => readFile(served));
      res.writeHead(200, {
        'content-type': types[extname(file.endsWith('/') ? served : file)] ?? 'application/octet-stream',
        'content-length': body.length,
      });
      res.end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () =>
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` }),
    );
  });
}

async function siteVersion() {
  try {
    const html = await readFile(join(DIST, 'index.html'), 'utf8');
    return html.match(/\bv(\d+\.\d+\.\d+)\b/)?.[1] ?? null;
  } catch {
    return null;
  }
}

async function printStylesheet() {
  const [css, ...fonts] = await Promise.all([
    readFile(PRINT_CSS, 'utf8'),
    ...Object.values(FONT_FILES).map((file) => readFile(join(ROOT, 'node_modules', file))),
  ]);
  let out = css.replaceAll('__SERIF_STACK__', SERIF_STACK).replaceAll('__MONO_STACK__', MONO_STACK);
  Object.keys(FONT_FILES).forEach((name, i) => {
    out = out.replaceAll(`__${name}__`, fonts[i].toString('base64'));
  });
  return out;
}

/* /engine/compaction/ becomes the anchor prefix engine-compaction. */
function anchorPrefix(href) {
  return href.replaceAll('/', '-').replace(/^-|-$/g, '');
}

try {
  await readFile(join(DIST, 'guide', 'index.html'));
} catch {
  console.error('dist/ has no built pages. Run `astro build` first (npm run build does both).');
  process.exit(1);
}

const t0 = Date.now();
const version = await siteVersion();
const today = new Date().toLocaleDateString('en-US', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const { server, url } = await serve();
const browser = await puppeteer.launch({
  headless: true,
  // The CDP call timeout also covers page.pdf() on a document of several
  // hundred pages, which runs well past the 180 s default.
  protocolTimeout: 900_000,
  args: CI ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] : [],
});
let failed = false;

try {
  const page = await browser.newPage();
  await page.setViewport({ width: TEXT_WIDTH_PX, height: 900, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await page.goto(`${url}/guide/`, { waitUntil: 'networkidle0' });

  // Reading order is the sidebar: groups in order, their pages beneath.
  const outline = await page.evaluate(() =>
    [...document.querySelectorAll('#starlight__sidebar ul.top-level > li')]
      .map((li) => {
        const group = li.querySelector(':scope > details');
        if (group) {
          const label = group.querySelector(':scope > summary .group-label')?.textContent.trim();
          const pages = [...group.querySelectorAll(':scope > ul > li > a[href]')].map((a) => ({
            href: a.getAttribute('href'),
            title: a.textContent.trim(),
          }));
          return { label, pages };
        }
        const link = li.querySelector(':scope > a[href]');
        return link
          ? { label: null, pages: [{ href: link.getAttribute('href'), title: link.textContent.trim() }] }
          : null;
      })
      .filter(Boolean),
  );
  if (outline.length < 2) {
    throw new Error(`could not read the sidebar from ${url}/guide/ (found ${outline.length} items)`);
  }

  const sections = outline.map((group) => ({
    label: group.label ?? group.pages[0]?.title ?? 'Section',
    pages: group.pages.map((p) => ({
      href: p.href.endsWith('/') ? p.href : `${p.href}/`,
      title: p.title,
      prefix: anchorPrefix(p.href),
    })),
  }));
  const manifest = sections.flatMap((section, si) =>
    section.pages.map((p, pi) => ({ ...p, si, pi })),
  );

  const stitched = await page.evaluate(
    async ({ manifest, sections, SITE }) => {
      const prefixOf = Object.fromEntries(manifest.map((m) => [m.href, m.prefix]));
      const head = document.head;
      const seenLinks = new Set(
        [...head.querySelectorAll('link[rel="stylesheet"][href]')].map((l) => l.getAttribute('href')),
      );
      const seenStyles = new Set([...head.querySelectorAll('style')].map((s) => s.textContent));
      const errors = [];
      const mermaid = [];
      const titles = sections.map((s) => ({ label: s.label, pages: [] }));

      const root = document.createDocumentFragment();
      let sectionEl = null;
      let currentSi = -1;

      for (const m of manifest) {
        if (m.si !== currentSi) {
          currentSi = m.si;
          const s = sections[m.si];
          sectionEl = document.createElement('section');
          sectionEl.className = 'kb-section';
          sectionEl.id = `kb-section-${m.si}`;
          const header = document.createElement('header');
          header.className = 'kb-section-head';
          const h1 = document.createElement('h1');
          const number = document.createElement('span');
          number.className = 'kb-num kb-num-section';
          number.textContent = String(m.si + 1);
          h1.append(number, s.label);
          header.appendChild(h1);
          sectionEl.appendChild(header);
          root.appendChild(sectionEl);
        }

        const response = await fetch(m.href);
        if (!response.ok) {
          errors.push(`${m.href}: HTTP ${response.status}`);
          continue;
        }
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        for (const link of doc.head.querySelectorAll('link[rel="stylesheet"][href]')) {
          const href = link.getAttribute('href');
          if (seenLinks.has(href)) continue;
          seenLinks.add(href);
          const copy = document.createElement('link');
          copy.rel = 'stylesheet';
          copy.href = href;
          head.appendChild(copy);
        }
        for (const style of doc.head.querySelectorAll('style')) {
          const text = style.textContent;
          if (!text || seenStyles.has(text)) continue;
          seenStyles.add(text);
          const copy = document.createElement('style');
          copy.textContent = text;
          head.appendChild(copy);
        }

        const main = doc.querySelector('main');
        const content = main?.querySelector('.sl-markdown-content');
        if (!content) {
          errors.push(`${m.href}: no .sl-markdown-content`);
          continue;
        }
        const title = main.querySelector('h1')?.textContent.trim() || m.title || m.prefix;
        titles[m.si].pages.push({ prefix: m.prefix, title });

        const body = content.cloneNode(true);
        body.classList.add('kb-page-body');
        body.querySelectorAll('script, button').forEach((el) => el.remove());

        // Page headings sit one level under the page title.
        for (let level = 5; level >= 2; level--) {
          body.querySelectorAll(`h${level}`).forEach((h) => {
            const next = document.createElement(`h${level + 1}`);
            for (const attr of h.attributes) next.setAttribute(attr.name, attr.value);
            next.append(...h.childNodes);
            h.replaceWith(next);
          });
        }
        // Headings inside a page are numbered N.M.K, then N.M.K.L.
        let sub = 0;
        let subsub = 0;
        body.querySelectorAll('h3, h4').forEach((h) => {
          const number = document.createElement('span');
          if (h.tagName === 'H3') {
            sub += 1;
            subsub = 0;
            number.className = 'kb-num kb-num-h3';
            number.textContent = `${m.si + 1}.${m.pi + 1}.${sub}`;
          } else if (sub > 0) {
            subsub += 1;
            number.className = 'kb-num kb-num-h4';
            number.textContent = `${m.si + 1}.${m.pi + 1}.${sub}.${subsub}`;
          } else {
            return;
          }
          h.prepend(number);
        });
        // Ids are prefixed per page so anchors stay unique across the document.
        body.querySelectorAll('[id]').forEach((el) => {
          el.id = `${m.prefix}--${el.id}`;
        });
        // Links: pages inside the PDF become anchors, everything else absolute.
        body.querySelectorAll('a[href]').forEach((a) => {
          const target = new URL(a.getAttribute('href'), SITE + m.href);
          if (target.origin !== SITE) {
            a.href = target.href;
            return;
          }
          const path = target.pathname.endsWith('/') ? target.pathname : `${target.pathname}/`;
          const prefix = prefixOf[path];
          if (!prefix) {
            a.href = SITE + target.pathname + target.search + target.hash;
            return;
          }
          const anchor = target.hash.slice(1);
          a.href =
            anchor && anchor !== '_top'
              ? `#${prefix}--${decodeURIComponent(anchor)}`
              : `#${prefix}`;
        });
        // Mermaid sources come out of their Expressive Code frames to render later.
        body
          .querySelectorAll('pre[data-language="mermaid"], pre > code.language-mermaid')
          .forEach((block) => {
            const pre = block.matches('pre') ? block : block.closest('pre');
            const lines = pre.querySelectorAll('.ec-line .code');
            const source = lines.length
              ? [...lines].map((line) => line.textContent).join('\n').trim()
              : (pre.textContent ?? '').trim();
            if (!source) return;
            const figure = document.createElement('figure');
            figure.className = 'mermaid-figure';
            const view = document.createElement('div');
            view.className = 'mermaid-view';
            figure.appendChild(view);
            (pre.closest('.expressive-code') ?? pre).replaceWith(figure);
            mermaid.push({ holder: view, source });
          });
        body.querySelectorAll('.expressive-code').forEach((block) => {
          if (block.querySelectorAll('.ec-line').length <= 18) block.classList.add('keep');
        });
        body.querySelectorAll('table').forEach((table) => {
          if (table.querySelectorAll('tr').length <= 14) table.classList.add('keep');
          // A first column of short labels (02 The engine) reads badly wrapped.
          const firsts = [...table.querySelectorAll('tr > :first-child')];
          if (firsts.length && firsts.every((cell) => (cell.textContent || '').trim().length <= 28)) {
            table.classList.add('kb-first-nowrap');
          }
        });

        const article = document.createElement('article');
        article.className = 'kb-page';
        if (sections[m.si].pages.length === 1) article.classList.add('kb-page-solo');
        article.id = m.prefix;
        const header = document.createElement('header');
        header.className = 'kb-page-head';
        const h2 = document.createElement('h2');
        const number = document.createElement('span');
        number.className = 'kb-num kb-num-page';
        number.textContent = `${m.si + 1}.${m.pi + 1}`;
        h2.append(number, title);
        const where = document.createElement('p');
        where.className = 'kb-page-url';
        const link = document.createElement('a');
        link.href = SITE + m.href;
        link.textContent = `loopctl.rs${m.href}`;
        where.appendChild(link);
        header.append(h2, where);
        article.append(header, body);
        sectionEl.appendChild(article);
      }

      document.documentElement.dataset.theme = 'light';
      delete document.documentElement.dataset.hideLeft;
      document.body.className = 'kb-print';
      document.body.replaceChildren(root);
      window.__kbMermaid = mermaid;
      return { titles, errors, mermaid: mermaid.length };
    },
    { manifest, sections, SITE },
  );
  if (stitched.errors.length) {
    failed = true;
    for (const error of stitched.errors) console.error(`  ! ${error}`);
  }
  console.log(
    `stitched ${manifest.length} pages in ${sections.length} sections (${stitched.mermaid} diagrams)`,
  );

  await page.addStyleTag({ content: await printStylesheet() });
  await page.evaluate(
    ({ titles, meta }) => {
      const make = (tag, className, text) => {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text != null) el.textContent = text;
        return el;
      };
      // Title, author, date, then the abstract.
      const title = make('section', 'kb-title');
      title.id = 'kb-title';
      const abstract = make('div', 'kb-abstract');
      abstract.append(make('p', 'kb-abstract-title', 'Abstract'), make('p', null, meta.abstract));
      title.append(
        make('p', 'kb-doc-title', 'The loopctl Knowledge Base'),
        make('p', 'kb-doc-author', 'dch-labs'),
        make('p', 'kb-doc-date', meta.date),
        abstract,
      );

      // Sections in bold, pages indented under their numbers.
      const toc = make('nav', 'kb-toc');
      toc.id = 'kb-toc';
      toc.setAttribute('aria-label', 'Contents');
      toc.appendChild(make('p', 'kb-toc-kicker', 'Contents'));
      const list = make('ol', 'kb-toc-list');
      titles.forEach((section, si) => {
        const item = make('li', 'kb-toc-section');
        const label = make('a');
        label.href = `#kb-section-${si}`;
        label.append(make('span', 'kb-toc-num kb-toc-num-section', String(si + 1)), section.label);
        const pages = make('ol');
        section.pages.forEach((p, pi) => {
          const li = make('li');
          const a = make('a');
          a.href = `#${p.prefix}`;
          a.append(make('span', 'kb-toc-num', `${si + 1}.${pi + 1}`), p.title);
          li.appendChild(a);
          pages.appendChild(li);
        });
        item.append(label, pages);
        list.appendChild(item);
      });
      toc.appendChild(list);
      document.body.prepend(title, toc);
      document.title = meta.title;
    },
    {
      titles: stitched.titles,
      meta: {
        date: today,
        title: version ? `loopctl knowledge base v${version}` : 'loopctl knowledge base',
        abstract: `This is the complete knowledge base of loopctl, the Rust framework for building agents, as published at loopctl.rs and bound into one document: ${manifest.length} pages in ${sections.length} sections${
          version ? `, version ${version}` : ''
        }. Every concept is explained at first use, and every claim is grounded in the source code of the crate. Links between pages resolve inside this document; links to the live site, to GitHub, or to other websites open in a browser.`,
      },
    },
  );
  await page.evaluate(() => document.fonts.ready);

  if (stitched.mermaid) {
    await page.addScriptTag({ path: MERMAID });
    const diagrams = await page.evaluate(
      async ({ theme, fontFamily }) => {
        const jobs = window.__kbMermaid ?? [];
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          suppressErrorRendering: true,
          fontFamily,
          flowchart: { curve: 'basis', diagramPadding: 14, nodeSpacing: 65, rankSpacing: 80 },
          theme: 'base',
          // The label font has to go in the theme variables too: mermaid sets
          // it inline on every label, which would otherwise beat the page's.
          themeVariables: { fontSize: '13px', fontFamily, ...theme },
        });
        let failed = 0;
        const failures = [];
        // Rendering measures text against the live layout, which is slow on a
        // document this size. Lift the pages out while the diagrams render.
        const pages = [...document.body.children];
        const lifted = document.createDocumentFragment();
        pages.forEach((el) => lifted.appendChild(el));
        for (let i = 0; i < jobs.length; i++) {
          const { holder, source } = jobs[i];
          try {
            const { svg } = await mermaid.render(`kb-mermaid-${i}`, source);
            holder.innerHTML = svg;
          } catch (error) {
            failed++;
            failures.push(`${error instanceof Error ? error.message : String(error)}: ${source.split('\n')[0].slice(0, 60)}`);
            const pre = document.createElement('pre');
            pre.className = 'kb-mermaid-source';
            pre.textContent = source;
            holder.appendChild(pre);
          }
        }
        pages.forEach((el) => document.body.appendChild(el));
        await document.fonts.ready;
        // Mermaid's frame (its viewBox) can be smaller than what it drew (edge
        // labels, notes), and the outer svg clips to it, so the frame is
        // recomputed from the content below. Record what exceeded it.
        const clipped = [];
        // Edge labels: mermaid sizes each label's box before the page's label
        // styles (their padding) apply, so the text is larger than its box and
        // gets clipped to the box's top-left. Give the box its text's exact
        // size and keep it centred on its edge (mermaid.ts does the same on
        // screen).
        let grown = 0;
        document.querySelectorAll('.mermaid-figure svg').forEach((svg) => {
          const frame = svg.viewBox.baseVal;
          const scale = (svg.getBoundingClientRect().width || 1) / (frame.width || 1);
          svg.querySelectorAll('.edgeLabel foreignObject').forEach((fo) => {
            const inner = fo.firstElementChild;
            if (!inner) return;
            const box = inner.getBoundingClientRect();
            if (!box.width && !box.height) return;
            const textW = box.width / scale;
            const textH = box.height / scale;
            // Two pixels of slack around the box keep its inset border off the
            // clip edge.
            const slack = 2;
            const wantW = textW + slack;
            const wantH = textH + slack;
            const haveW = fo.width.baseVal.value;
            const haveH = fo.height.baseVal.value;
            if (Math.abs(wantW - haveW) > 0.5 || Math.abs(wantH - haveH) > 0.5) {
              fo.setAttribute('width', String(wantW));
              fo.setAttribute('height', String(wantH));
              const label = fo.parentElement;
              const move = /translate\(([-\d.]+)[, ]+([-\d.]+)\)/.exec(label?.getAttribute('transform') ?? '');
              if (move) label.setAttribute('transform', `translate(${-wantW / 2}, ${-wantH / 2})`);
            }
            inner.style.boxSizing = 'border-box';
            inner.style.width = `${textW}px`;
            inner.style.height = `${textH}px`;
            inner.style.display = 'flex';
            inner.style.alignItems = 'center';
            inner.style.justifyContent = 'center';
            inner.style.margin = '1px auto';
            grown += 1;
          });
        });
        // Mermaid puts a label at the midpoint of the straight chord between
        // two nodes but draws the arrow as a curve, so the box floats beside
        // its line. Move each label to the nearest point on its own path.
        let farBefore = 0;
        let snapped = 0;
        document.querySelectorAll('.mermaid-figure svg').forEach((svg) => {
          svg.querySelectorAll('.edgeLabel').forEach((group) => {
            const fo = group.querySelector('foreignObject');
            const id = group.querySelector('.label')?.getAttribute('data-id');
            if (!fo || !id || !fo.firstElementChild) return;
            const path = svg.querySelector(`path[data-id="${id}"]`);
            const move = /translate\(([-\d.]+)[, ]+([-\d.]+)\)/.exec(group.getAttribute('transform') ?? '');
            if (!path || !move || typeof path.getTotalLength !== 'function') return;
            const cx = Number(move[1]);
            const cy = Number(move[2]);
            const length = path.getTotalLength();
            if (!length) return;
            const distance = (t) => {
              const point = path.getPointAtLength(t);
              return { d: Math.hypot(point.x - cx, point.y - cy), x: point.x, y: point.y };
            };
            let step = length / 400;
            let best = { d: Infinity, t: 0 };
            for (let t = 0; t <= length; t += step) {
              const d = distance(t).d;
              if (d < best.d) best = { d, t };
            }
            // Refine around the best sample.
            for (let i = 0; i < 12; i++) {
              step /= 2;
              for (const t of [best.t - step, best.t + step]) {
                if (t < 0 || t > length) continue;
                const d = distance(t).d;
                if (d < best.d) best = { d, t };
              }
            }
            if (best.d > 2) farBefore += 1;
            const point = path.getPointAtLength(best.t);
            group.setAttribute('transform', `translate(${point.x}, ${point.y})`);
            snapped += 1;
          });
        });
        const maxHeight = 800;
        document.querySelectorAll('.mermaid-figure svg').forEach((svg, index) => {
          const frame = svg.viewBox.baseVal;
          let x = frame.x;
          let y = frame.y;
          let w = frame.width;
          let h = frame.height;
          try {
            const bounds = svg.getBBox();
            if (bounds.width && bounds.height) {
              x = bounds.x;
              y = bounds.y;
              w = bounds.width;
              h = bounds.height;
            }
          } catch {
            /* not renderable: keep the frame */
          }
          if (!w || !h) return;
          const over = {
            right: Math.max(0, x + w - (frame.x + frame.width)),
            bottom: Math.max(0, y + h - (frame.y + frame.height)),
            left: Math.max(0, frame.x - x),
            top: Math.max(0, frame.y - y),
          };
          if (Object.values(over).some((px) => px > 1)) {
            const page = svg.closest('.kb-page')?.querySelector('h2')?.textContent ?? '';
            clipped.push({ index, page, ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, Math.round(v)])) });
          }
          const pad = Math.max(w, h) * 0.06;
          svg.setAttribute('viewBox', `${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}`);
          // Print size: the text width, or the natural size plus a quarter
          // for small diagrams, and never taller than a page.
          const available = svg.closest('.mermaid-view')?.clientWidth || 600;
          const natural = w + 2 * pad;
          let width = Math.min(available, natural * 1.25);
          let height = (width * (h + 2 * pad)) / natural;
          if (height > maxHeight) {
            height = maxHeight;
            width = (height * natural) / (h + 2 * pad);
          }
          svg.removeAttribute('width');
          svg.removeAttribute('height');
          svg.style.maxWidth = 'none';
          svg.style.width = `${width}px`;
          svg.style.height = `${height}px`;
          svg.style.display = 'inline-block';
          svg.style.margin = '0 auto';
        });
        const tall = [...document.querySelectorAll('.mermaid-figure')]
          .filter((f) => f.getBoundingClientRect().height > 900)
          .map((f) => f.closest('.kb-page')?.querySelector('h2')?.textContent?.trim());
        return { rendered: jobs.length - failed, failed, failures, clipped, tall, grown, snapped, farBefore };
      },
      { theme: PAPER, fontFamily: SERIF_STACK },
    );
    if (diagrams.failed) {
      for (const failure of diagrams.failures) console.warn(`  ! diagram failed: ${failure}`);
    }
    console.log(`rendered ${diagrams.rendered} diagrams (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    if (diagrams.clipped.length) console.log(`  ${diagrams.clipped.length} diagrams had content outside mermaid's frame; reframed`);
    for (const t of diagrams.tall) console.warn(`  ! figure on "${t}" is taller than a page`);
    console.log(`labels: ${diagrams.grown} boxes sized to their text, ${diagrams.snapped} moved onto their lines (${diagrams.farBefore} were more than 2px off)`);
    await page.evaluate(() => document.fonts.ready);
  }

  console.log(`fonts ready (${((Date.now() - t0) / 1000).toFixed(0)} s), printing`);
  // Only the page number, centred. The margin frames cannot load the page's
  // web fonts, so it falls back to a system serif.
  await page.pdf({
    path: OUT,
    format: 'a4',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: '<div></div>',
    footerTemplate:
      '<div style="width:100%;padding:0 0 13mm;text-align:center;font-family:\'STIX Two Text\',\'Times New Roman\',\'Liberation Serif\',\'DejaVu Serif\',serif;font-size:10pt;color:#000000"><span class="pageNumber"></span></div>',
    margin: { top: '24mm', bottom: '24mm', left: '25mm', right: '25mm' },
    // Bookmarks from the headings. No tag tree: for a document this long it
    // nearly doubles the file for the sake of screen readers, which read it
    // anyway. Chrome tags by default, so it has to be turned off explicitly.
    outline: true,
    tagged: false,
    timeout: 600_000,
  });

  const pdf = await readFile(OUT);
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page(?![\w])/g) ?? []).length;
  console.log(
    `wrote ${OUT.slice(ROOT.length)}: ${pages} pages, ${(pdf.length / 1e6).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)} s`,
  );
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);
