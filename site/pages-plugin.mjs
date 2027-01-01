// Static guide pages (English under /guides/, Japanese under /ja/), the sitemap and the 404 page.
//
// The app itself stays a single index.html. These pages are plain, script-free HTML written
// from the fragments in site/content/<lang>/<slug>.html: each fragment starts with an HTML
// comment holding a small JSON header (title, description, dates …) followed by the article
// body. This plugin wraps a fragment in the shared layout, and:
//   · `vite build`  — emits every page, guide.css, sitemap.xml and 404.html into dist/
//   · `vite` (dev)  — serves the same output on the fly, so edits show on reload
//
// Inside a fragment:  {{app}} → "/"   {{guide:slug}} → that guide in the page's own language
//                     {{hub}} → the guides index in the page's own language

import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const SITE = 'https://relative-luminous-color-wheel.vercel.app'
const BRAND = 'Relative Luminous Color Wheel'
const AUTHOR = { '@type': 'Person', name: 'Daishin Sakuma', url: 'https://github.com/daishin-sakuma' }
const REPO = 'https://github.com/daishin-sakuma/relative_luminous_color_wheel'
const HERE = new URL('./', import.meta.url)

// Order = the order guides are listed in the index pages and the "more guides" block.
const SLUGS = [
  'contrast-lock',
  'equal-luminance-color-wheel',
  'apca-color-picker',
  'contrast-checker-with-opacity',
  'accessible-theme-generator',
]
const LANGS = ['en', 'ja']

const UI = {
  en: {
    skip: 'Skip to content', open: 'Open the tool', guides: 'Guides', home: 'Home',
    more: 'More guides', other: '日本語', otherLabel: 'この記事を日本語で読む', updated: 'Last updated',
    foot: 'Free and open source (MIT). Runs entirely in your browser — no account, no upload.',
    source: 'Source on GitHub', licenses: 'Licenses', ogLocale: 'en_US',
  },
  ja: {
    skip: '本文へ移動', open: 'ツールを開く', guides: 'ガイド', home: 'ホーム',
    more: 'ほかのガイド', other: 'English', otherLabel: 'Read this page in English', updated: '最終更新',
    foot: '無料・オープンソース（MIT）。すべてブラウザー内で動作し、アカウント登録もアップロードも不要です。',
    source: 'GitHub のソースコード', licenses: 'ライセンス', ogLocale: 'ja_JP',
  },
}

export const route = (lang, slug) =>
  lang === 'en' ? (slug === 'index' ? '/guides/' : `/guides/${slug}/`)
                : (slug === 'index' ? '/ja/' : `/ja/guides/${slug}/`)

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// JSON-LD sits inside a <script> element: "<" must not be able to end it.
const ld = o => JSON.stringify(o).replace(/</g, '\\u003c')

function load(lang, slug) {
  const file = new URL(`content/${lang}/${slug}.html`, HERE)
  const raw = readFileSync(file, 'utf8')
  const m = raw.match(/^\s*<!--([\s\S]*?)-->/)
  if (!m) throw new Error(`${lang}/${slug}.html: missing the JSON header comment`)
  let meta
  try { meta = JSON.parse(m[1]) } catch (e) { throw new Error(`${lang}/${slug}.html: header is not valid JSON — ${e.message}`) }
  for (const k of ['title', 'description', 'nav', 'published', 'updated']) {
    if (!meta[k]) throw new Error(`${lang}/${slug}.html: header is missing "${k}"`)
  }
  return { lang, slug, meta, body: raw.slice(m[0].length).trim(), file: fileURLToPath(file) }
}

function allPages() {
  const pages = []
  for (const lang of LANGS) for (const slug of ['index', ...SLUGS]) pages.push(load(lang, slug))
  return pages
}

function render(page, pages, cssHref, { analytics }) {
  const { lang, slug, meta } = page
  const t = UI[lang]
  const url = SITE + route(lang, slug)
  const otherLang = lang === 'en' ? 'ja' : 'en'
  const image = SITE + (meta.image || '/og-image.png')   // the page's own figure (structured data)
  const ogImage = SITE + '/og-image.png'                 // 1200×630 PNG: the size and format link previews expect
  const inLang = l => pages.filter(p => p.lang === l)
  const link = s => route(lang, s)

  const body = page.body
    .replace(/\{\{app\}\}/g, '/')
    .replace(/\{\{hub\}\}/g, route(lang, 'index'))
    .replace(/\{\{guide:([a-z0-9-]+)\}\}/g, (_, s) => {
      if (!SLUGS.includes(s)) throw new Error(`${lang}/${slug}.html: unknown guide "${s}"`)
      return link(s)
    })

  const more = inLang(lang)
    .filter(p => p.slug !== 'index' && p.slug !== slug)
    .map(p => `<li><a href="${link(p.slug)}">${esc(p.meta.nav)}</a><span>${esc(p.meta.blurb || p.meta.description)}</span></li>`)
    .join('\n        ')

  const crumbs = [{ name: BRAND, item: SITE + '/' }]
  if (lang === 'ja' || slug !== 'index') crumbs.push({ name: lang === 'ja' ? '日本語ガイド' : t.guides, item: SITE + route(lang, 'index') })
  if (slug !== 'index') crumbs.push({ name: meta.nav, item: url })

  const graph = [
    {
      '@type': slug === 'index' ? 'CollectionPage' : 'TechArticle',
      '@id': url + '#page',
      url,
      [slug === 'index' ? 'name' : 'headline']: meta.title,
      description: meta.description,
      inLanguage: lang,
      datePublished: meta.published,
      dateModified: meta.updated,
      author: AUTHOR,
      publisher: AUTHOR,
      image,
      isPartOf: { '@type': 'WebSite', '@id': SITE + '/#website', name: BRAND, url: SITE + '/' },
      about: { '@type': 'WebApplication', '@id': SITE + '/#app', name: BRAND, url: SITE + '/' },
      ...(slug === 'index' ? {} : { mainEntityOfPage: url }),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item })),
    },
  ]

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(meta.title)} | ${BRAND}</title>
  <meta name="description" content="${esc(meta.description)}">
  <meta name="author" content="${AUTHOR.name}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="en" href="${SITE + route('en', slug)}">
  <link rel="alternate" hreflang="ja" href="${SITE + route('ja', slug)}">
  <link rel="alternate" hreflang="x-default" href="${SITE + route('en', slug)}">
  <meta name="theme-color" content="#121212" media="(prefers-color-scheme: dark)">
  <meta name="theme-color" content="#f7f7f7" media="(prefers-color-scheme: light)">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="${BRAND}">
  <meta property="og:locale" content="${t.ogLocale}">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${esc(meta.title)}">
  <meta property="og:description" content="${esc(meta.description)}">
  <meta property="og:image" content="${ogImage}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="${cssHref}">
  <script type="application/ld+json">${ld({ '@context': 'https://schema.org', '@graph': graph })}</script>${analytics ? `
  <script defer src="/_vercel/insights/script.js"></script>
  <script defer src="/_vercel/speed-insights/script.js"></script>` : ''}
</head>
<body>
<a class="skip" href="#main">${t.skip}</a>
<header class="site-head">
  <a class="wordmark" href="/">${BRAND}</a>
  <nav aria-label="${lang === 'ja' ? 'サイト' : 'Site'}">
    <a href="${route(lang, 'index')}"${slug === 'index' ? ' aria-current="page"' : ''}>${t.guides}</a>
    <a href="${route(otherLang, slug)}" lang="${otherLang}" hreflang="${otherLang}" aria-label="${t.otherLabel}">${t.other}</a>
    <a class="cta" href="/">${t.open}</a>
  </nav>
</header>
<main id="main">
  <article>
${body}
  </article>
  <aside class="more" aria-labelledby="more-h">
    <h2 id="more-h">${t.more}</h2>
    <ul>
        ${more}
    </ul>
    <p><a class="cta" href="/">${t.open}</a></p>
  </aside>
</main>
<footer class="site-foot">
  <p>${t.foot}</p>
  <p>
    <a href="/">${BRAND}</a> ·
    <a href="${route(lang, 'index')}">${t.guides}</a> ·
    <a href="${REPO}" rel="noopener">${t.source}</a> ·
    <a href="/#licenses">${t.licenses}</a> ·
    <span>${t.updated}: <time datetime="${meta.updated}">${meta.updated}</time></span>
  </p>
</footer>
</body>
</html>
`
}

function notFound(cssHref) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Page not found | ${BRAND}</title>
  <meta name="robots" content="noindex">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${cssHref}">
</head>
<body>
<header class="site-head">
  <a class="wordmark" href="/">${BRAND}</a>
  <nav aria-label="Site"><a href="/guides/">Guides</a><a href="/ja/" lang="ja" hreflang="ja">日本語</a><a class="cta" href="/">Open the tool</a></nav>
</header>
<main id="main">
  <article>
    <h1>Page not found</h1>
    <p>There is nothing at this address. <span lang="ja">このアドレスにページはありません。</span></p>
    <p><a class="cta" href="/">Open the color wheel</a></p>
    <p><a href="/guides/">Guides</a> · <a href="/ja/" lang="ja" hreflang="ja">日本語ガイド</a></p>
  </article>
</main>
</body>
</html>
`
}

// The day the app itself last changed: the newest commit touching it, or today when git
// history is not available (for example a shallow clone on the build machine).
function appUpdated() {
  try {
    const d = execFileSync('git', ['log', '-1', '--format=%cs', '--', 'index.html', 'src', 'public'],
      { cwd: fileURLToPath(new URL('../', HERE)), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d
  } catch { /* fall through */ }
  return new Date().toISOString().slice(0, 10)
}

function sitemap(pages) {
  const urls = [`  <url>\n    <loc>${SITE}/</loc>\n    <lastmod>${appUpdated()}</lastmod>\n  </url>`]
  for (const p of pages) {
    const alts = [...LANGS.map(l => [l, route(l, p.slug)]), ['x-default', route('en', p.slug)]]
      .map(([l, r]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE + r}"/>`).join('\n')
    urls.push(`  <url>\n    <loc>${SITE + route(p.lang, p.slug)}</loc>\n    <lastmod>${p.meta.updated}</lastmod>\n${alts}\n  </url>`)
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
}

/** Every indexable URL of the site (the app, then each guide in each language). */
export function siteUrls() {
  return [SITE + '/', ...allPages().map(p => SITE + route(p.lang, p.slug))]
}

const readCss = () => readFileSync(new URL('guide.css', HERE), 'utf8')

export function sitePages() {
  return {
    name: 'site-pages',

    // Build: write every page next to the app.
    generateBundle() {
      const css = readCss()
      const cssName = `assets/guide-${createHash('sha256').update(css).digest('hex').slice(0, 8)}.css`
      this.emitFile({ type: 'asset', fileName: cssName, source: css })
      const pages = allPages()
      for (const p of pages) {
        this.emitFile({
          type: 'asset',
          fileName: route(p.lang, p.slug).slice(1) + 'index.html',
          source: render(p, pages, '/' + cssName, { analytics: true }),
        })
      }
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(pages) })
      this.emitFile({ type: 'asset', fileName: '404.html', source: notFound('/' + cssName) })
    },

    // Dev: the same pages, rendered per request.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '').split('?')[0]
        try {
          if (path === '/__guide.css') {
            res.setHeader('Content-Type', 'text/css; charset=utf-8')
            return res.end(readCss())
          }
          if (path === '/sitemap.xml') {
            res.setHeader('Content-Type', 'application/xml; charset=utf-8')
            return res.end(sitemap(allPages()))
          }
          for (const lang of LANGS) for (const slug of ['index', ...SLUGS]) {
            const r = route(lang, slug)
            if (path === r || path === r.slice(0, -1)) {
              const pages = allPages()
              res.setHeader('Content-Type', 'text/html; charset=utf-8')
              return res.end(render(pages.find(p => p.lang === lang && p.slug === slug), pages, '/__guide.css', { analytics: false }))
            }
          }
        } catch (e) {
          res.statusCode = 500
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          return res.end(String(e && e.stack || e))
        }
        next()
      })
    },
  }
}
