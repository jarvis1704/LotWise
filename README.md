# Lotwise

An Indian mainboard retail IPO calculator and tracker. The frontend uses HTML, CSS and JavaScript. The data service uses one Cloudflare Worker and a KV namespace. The repository includes a GitHub Actions workflow for Pages. The Worker deploys separately.

## Preview

Run `python3 -m http.server 8080 --directory docs` and visit http://localhost:8080. The default feed uses the configured Worker. Set `feedURL` to an empty string to preview fictional examples. Manual entry works without a Worker. Run `node test.mjs` with Node 22.7+ for the model and mocked Worker tests.

## Connect live data

1. In the Cloudflare dashboard create a Workers KV namespace and a new Worker. Paste the full contents of [worker.mjs](worker.mjs) into the Worker editor as an ES module.
2. In the Worker's bindings add the KV namespace with the variable name **IPO_DATA**. Deploy the Worker.
3. In the Worker settings add a [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/) with the UTC expression `*/2 * * * *`. Run one scheduled instance for this feed. The first successful tick stores the list. Subsequent ticks populate individual retail figures. Allow time for trigger propagation and KV replication.
4. Open the Worker's public root URL. Expect JSON with `updated` and `ipos`. A 503 means no successful list fetch yet. Check Worker logs for upstream errors. Check a retail multiple against the provider before relying on the feed.
5. Set `feedURL` in [docs/config.js](docs/config.js) to that HTTPS root URL, for example `export const feedURL = 'https://lotwise.example.workers.dev/'`. Keep secrets out of the public files.
6. Push the files to GitHub. Under Settings / Pages select **Deploy from a branch**, choose the branch and **/docs**, then save. All static asset paths are relative and work under a repository subpath.

## Feed and limitations

The Worker reads the public [Groww IPO calendar](https://groww.in/ipo) every six minutes. Each two-minute tick also checks up to two issue pages for retail demand, lot size, issue size and listing dates. The frontend reloads the cached feed every two minutes while visible and when the tab becomes visible. The refresh button reads the same cache.

The tracker requires a dated mainboard bid window. It uses bid timestamps or, for date-only closed records, 10 am and 5 pm IST. It drops listed issues and closes older than seven days. Undated announcements stay hidden. Retail demand comes only from the RETAIL category. Missing figures stay blank. The retail timestamp uses the source update time when available, otherwise the fetch time.

The feed depends on Groww's embedded page data. Provider delays and page format changes can affect coverage. Failed list requests preserve the last cache and its original fetch time. The Worker still checks bid and listing dates when serving cached data. Use manual entry if the feed is unavailable.

The [retail allocation example in this SEBI filing](https://www.sebi.gov.in/sebi_data/attachdocs/may-2018/1525695018561.pdf#page=302) describes drawing lots when eligible applicants outnumber available minimum lots. For valid bids, per-applicant probability is approximated by average lots demanded per applicant divided by retail share subscription, capped at one. The default average of one is a conservative assumption. Enter applications per available lot directly when known. Multiple distinct applicants use the independent approximation `1 - (1 - p)^n`. This estimates at least one allotment, not the number of shares. No PAN identifiers are needed. All entered values stay in the browser.
