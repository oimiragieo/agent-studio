---
name: seo
description: Use when a site should be found on Google or by AI assistants, a page is not indexed or lost traffic, or for titles, descriptions, sitemap, robots.txt, canonical, redirects, structured data, link previews and keyword planning. Covers checking what crawlers really receive, matching pages to searches, moving a site, and outdated advice to ignore.
from: ecc/seo, ecc/seo-specialist, agent-studio/seo-optimization, agent-studio/web-perf
---

# SEO

Most losses come from a page that crawlers cannot fetch, may not index, or see as empty. Rule those out before touching a word of content. Most SEO checklists also carry advice that stopped being true years ago.

## 1. See what the crawler sees

Look at the response, not at the source code and not at your browser's rendered page. This runs in any shell with Node 18 or later:

```bash
node -e "fetch(process.argv[1],{redirect:'manual'}).then(async r=>{const t=await r.text();console.log(r.status,r.headers.get('location'),r.headers.get('x-robots-tag'),t.length,t.match(/<title[^>]*>[^<]*|<link[^>]*canonical[^>]*>|<meta[^>]*robots[^>]*>|<h1[^>]*>/gi))})" https://example.com/page
```

- The text and links must be in this HTML. Google can run JavaScript, later and not always. Many AI crawlers and link previews do not run it at all. Render public pages on the server or at build time.
- A page that does not exist must answer 404 or 410. Single-page apps often answer 200 with "not found" on screen, and thousands of such URLs get crawled.
- `noindex` left over from staging hides in a meta tag, an `X-Robots-Tag` header, or a hosting setting. Check all three on the production domain.
- Do not use `robots.txt` to remove a page from results. A blocked page is never fetched, so its `noindex` is never seen, and it can still be listed by URL. Allow crawling and send `noindex`.
- Never block the CSS and JavaScript that pages need.
- A `robots.txt` that answers with a 5xx error can stop crawling of the whole site. A 404 there is harmless.

## 2. One address per page

- Choose one form of host, protocol, trailing slash and case. Send the others there in one 301 hop.
- Each page has a canonical that points to itself, absolute, on the production domain. A shared layout that prints the homepage canonical on every page takes the whole site out of the index.
- Canonical is a hint. If internal links, sitemap and canonical disagree, Google picks for itself. Make them agree.
- Do not combine `noindex` with a canonical to another page. They give opposite instructions.
- Filters and sorting create endless URLs. Decide which combinations people search for, and keep links to the rest out of the crawl.
- Languages: every version lists all versions, itself included, and the links go both ways. One-way `hreflang` is ignored. Do not redirect by IP address, because crawlers come mostly from one country.
- Sitemap: only canonical, indexable URLs that answer 200. Set `lastmod` only when the content changed. Google ignores `priority` and `changefreq`.

## 3. Pages for searches

- Take the words from Search Console, support mail and sales calls first. Tools come second. Volume estimates for small topics are guesses.
- Before writing, look at the results for the query. If they are all comparisons, a product page will not rank there. Build the type of page that ranks, or choose another query.
- One intent, one URL. If two of your pages alternate for a query, merge them and redirect.
- Title: unique, names the thing the searcher typed, distinctive part first, since long titles are cut. If Google rewrites yours, it usually judged the title vague or repeated. The description does not affect ranking, but it earns the click.
- Link to a new page from pages that already get visits, with words that say what it is. A page that only the sitemap knows does badly.
- Do not generate hundreds of near-identical pages for cities or keywords. Each needs something true only for that page, or it should not exist.
- Add what others cannot copy: own data, tests, photos, prices, a named author who did the thing.

## 4. Structured data and previews

- Mark up only what is visible on the page. Types that still pay: product with offer, article, breadcrumb, event, recipe, video, local business, organisation. Check Google's current gallery of rich results before promising one.
- Set Open Graph title, description and an absolute image URL of about 1200 x 630, in the server HTML. Previews are cached, so test with the platform's debugger or a new URL.

## 5. AI answers

- There is no separate trick. Indexable, server-rendered pages that state the answer in plain sentences near the question are what gets quoted.
- Crawlers for training and crawlers for search are different agents, for example `GPTBot` and `OAI-SearchBot`. Blocking one does not block the other. `Google-Extended` does not control AI Overviews, which use normal Google indexing. A Search Console setting does. Ask the owner what they want, then check each vendor's current page of agent names.

## Moving a site or changing URLs

1. Export all old URLs from Search Console, analytics, the sitemap and the server logs.
2. Map each to its closest new page. Sending everything to the homepage is treated as a missing page.
3. 301, one hop, kept for at least a year. Update internal links too.
4. Test the full list by script on the day, then watch indexing for some weeks. A dip is normal, a growing 404 count is not.

## Ignore this advice

- `rel="next"` and `rel="prev"` for Google: unused since 2019.
- `HowTo` rich results are gone. `FAQPage` results stopped appearing in May 2026.
- Stars from reviews you host about your own company are not eligible.
- Keyword density, fixed word counts, "LSI keywords", target ratios of anchor text, minimum link scores.
- Buying links, or trading them in bulk. If a link is paid, mark it `rel="sponsored"`.

## Prove it

- Run the command above on one page of each template, and on a URL that does not exist.
- Search Console, URL Inspection: "URL is on Google", and the canonical Google chose equals yours. Read the crawled HTML there. A `site:` search is not a count and not a proof.
- Rich Results Test on the live URL. Valid markup makes a page eligible. It promises nothing.
- Speed: the field data in Search Console decides (75th percentile over 28 days: LCP 2.5 s, INP 200 ms, CLS 0.1). A Lighthouse page-load run cannot measure INP. A common LCP fault is `loading="lazy"` on the main image.
- Judge by clicks and queries per page over weeks, against the same period last year.

False pass: a Lighthouse SEO score of 100. It checks a dozen tags on one page. Run on the homepage, it is happy with a site whose every canonical points there.
