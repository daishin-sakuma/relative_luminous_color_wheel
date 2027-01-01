// Tell the IndexNow search engines (Bing, Yandex, Naver, Seznam and others — not Google) that
// pages changed, so they re-crawl them without waiting for their next visit.
//
// Run it AFTER the deploy is live:
//   npm run indexnow                           every page
//   npm run indexnow -- /guides/contrast-lock/  only the pages named
//
// The key is not a secret: it only proves the sender controls the site, because the same text
// is served at /<key>.txt (public/<key>.txt). Google does not take part in IndexNow; it reads
// sitemap.xml instead.

import { SITE, siteUrls } from './pages-plugin.mjs'

const KEY = '3eabf70e12c60078fb58f832a4a86ac1'
const keyLocation = `${SITE}/${KEY}.txt`

const picked = process.argv.slice(2)
const urlList = picked.length ? picked.map(p => new URL(p, SITE + '/').href) : siteUrls()
const foreign = urlList.filter(u => !u.startsWith(SITE + '/'))
if (foreign.length) {
  console.error('Not on this site:', foreign.join(', '))
  process.exit(1)
}

// Submitting before the key file is live is answered with 403.
const live = await fetch(keyLocation).then(r => (r.ok ? r.text() : ''), () => '')
if (live.trim() !== KEY) {
  console.error(`The key file is not live at ${keyLocation} yet. Deploy first, then run this again.`)
  process.exit(1)
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation, urlList }),
})
// 200 or 202: accepted. 403: key not valid. 422: a URL does not belong to the host.
console.log(`IndexNow answered ${res.status} for ${urlList.length} URL(s)`)
process.exit(res.ok ? 0 : 1)
