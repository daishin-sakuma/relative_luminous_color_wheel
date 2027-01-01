import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { sitePages } from './site/pages-plugin.mjs'

// The production CSP (vercel.json) allows the page's two inline <script> blocks — the theme
// pre-paint and the analytics loader — by SHA-256 hash instead of 'unsafe-inline'. A hash only
// matches the exact text, so editing either block without updating vercel.json would make the
// browser silently drop it in production. This check fails the BUILD instead, and prints the
// value to paste. (JSON-LD blocks are data, not script, and need no hash.)
function cspInlineScriptCheck() {
  return {
    name: 'csp-inline-script-check',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="(?:module|application\/ld\+json)")[^>]*>([\s\S]*?)<\/script>/gi)]
          .map(m => `'sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}'`)
        let csp = ''
        try {
          const cfg = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'))
          csp = cfg.headers.flatMap(h => h.headers).find(h => h.key === 'Content-Security-Policy').value
        } catch (err) {
          // Without the header there is nothing to compare against — and a deploy built that way
          // would ship inline scripts the live CSP may block. Fail, unless the build says it is
          // not for the web host (RLCW_SKIP_CSP_CHECK=1, e.g. a local desktop build).
          if (process.env.RLCW_SKIP_CSP_CHECK === '1') return
          throw new Error('Cannot read the Content-Security-Policy from vercel.json (' + err.message + '). ' +
            'Restore it, or set RLCW_SKIP_CSP_CHECK=1 for a build that is not deployed to the web host.')
        }
        const missing = hashes.filter(h => !csp.includes(h))
        if (missing.length) {
          throw new Error(
            'An inline <script> in index.html changed, so its hash is no longer in the Content-Security-Policy ' +
            'in vercel.json. Set script-src to:\n  script-src \'self\' ' + hashes.join(' ') + '\n')
        }
      },
    },
  }
}

export default defineConfig({
  base: '/',
  // sitePages: the guide pages (/guides/, /ja/), sitemap.xml and 404.html — see site/pages-plugin.mjs
  plugins: [cspInlineScriptCheck(), sitePages()],
  build: {
    // Same browser floor as before the move to Vite 7 (this was Vite 5's default). Vite 7's own
    // default is newer (Safari 16+), which would stop lowering syntax for the older Safari /
    // Chrome versions the app has supported so far.
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
  },
})
