<h1 align="center">Lotwise</h1>

<p align="center">
  Track Indian mainboard IPOs and estimate the chance of at least one retail allotment.
</p>

<p align="center">
  <strong><a href="https://jarvis1704.github.io/LotWise/">Open calculator</a></strong>
  &nbsp; · &nbsp; <a href="https://jarvis1704.github.io/LotWise/#ipos">Browse IPOs</a>
  &nbsp; · &nbsp; <a href="#how-the-estimate-works">Understand the odds</a>
  &nbsp; · &nbsp; <a href="#run-locally">Run locally</a>
  &nbsp; · &nbsp; <a href="#deployment">Deploy</a>
</p>

[![Lotwise in dark mode showing a 37.33% chance of at least one allotment for two applicants using fictional Helio Energy data](.github/assets/lotwise.png)](https://jarvis1704.github.io/LotWise/)

## Try the calculator

1. Pick a company from **Select IPO** or click a row in the **IPO tracker**. Filter by **Open**, **Upcoming**, or **Closed**.
2. Check the retail subscription and its timestamp. If figures are missing, use **Manual entry** to supply the upper price, shares per lot and retail demand.
3. Set **Lots per PAN** to the same lot count for each applicant. Under **Number of PANs**, count each eligible person once.
4. Select **Calculate probability** to see the chance per applicant, the chance of at least one allotment and the chance of none.

**Privacy** · Lotwise only needs the number of applicants. It never asks for PAN numbers. Calculations and manual entries stay in your browser.

## How the estimate works

The fictional **Helio Energy** example above uses 4.8× retail subscription and assumes one lot per retail applicant on average. Two people each apply for one lot of 46 shares at ₹320 per share.

| Result | Calculation | Estimate |
| --- | --- | ---: |
| Total investment | ₹320 × 46 shares × 1 lot × 2 applicants | ₹29,440 |
| Chance per PAN | 1 ÷ 4.8 | 20.83% |
| No allotment | (1 − 1/4.8)² | 62.67% |
| **At least one allotment** | **1 − (1 − 1/4.8)²** | **37.33%** |

**Lots per PAN** changes the investment amount. Extra lots on one PAN add no lottery entries in this model. Lotwise uses the upper price and caps each applicant’s bid at ₹2,00,000.

**Average lots per retail applicant** describes the whole retail pool. Share subscription alone cannot tell you how many people applied. Choose the demand measure that matches your data.

| Demand measure | Estimated chance per applicant (`p`) |
| --- | --- |
| Retail share subscription | Average lots per retail applicant ÷ retail subscription, capped at 100%. The default average is 1. |
| Retail applications per available lot | 1 ÷ applications per available lot, capped at 100%. Use this when you know the applicant ratio. |

For `n` distinct applicants, Lotwise estimates the chance of at least one allotment as `1 − (1 − p)ⁿ`. It treats outcomes as independent. A draw without replacement can produce different odds. See the [retail allocation example in this SEBI filing](https://www.sebi.gov.in/sebi_data/attachdocs/may-2018/1525695018561.pdf#page=302).

> [!NOTE]
> Estimates assume the issue completes and bids are valid at the final price. Demand can change before closing. Even 100% is conditional. Lotwise estimates the chance of receiving at least one lot, without predicting the number of shares or investment returns.

## Run locally

The frontend uses plain HTML, CSS and JavaScript. No package installation or build step is required. With Python 3 installed, run these commands from a terminal.

```sh
git clone https://github.com/jarvis1704/LotWise.git
cd LotWise
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [127.0.0.1:8080](http://127.0.0.1:8080/). The checked-in [configuration](docs/config.js) points to the hosted Cloudflare Worker.

To reproduce the screenshot without a network feed, set this line in [docs/config.js](docs/config.js) and reload the page.

```js
export const feedURL = ''
```

The **Sample data** label confirms that the app is reading fictional IPOs from [docs/data.json](docs/data.json). Manual entry works in either mode.

### Tests

From the repository root, use Node.js 22.7+ to run the tests without contacting Groww or Cloudflare.

```sh
node test.mjs
```

The [test suite](test.mjs) covers the [probability model and bid limit](docs/model.js), issue filtering, status transitions, refresh rotation and cache retention during outages.

## Data and freshness

The [Cloudflare Worker](worker.mjs) reads the [Groww IPO calendar](https://groww.in/ipo) and individual issue pages. It stores a snapshot in Workers KV. The [browser app](docs/app.js) reads that snapshot through the Worker's public `GET /` endpoint.

| What updates | When |
| --- | --- |
| IPO calendar | Every six minutes on the configured schedule |
| Issue details | Up to two issues per two-minute run. Open issues become eligible again after six minutes. |
| Browser | Every two minutes while visible, when the tab becomes visible and when you press refresh |

**Refresh** reads the latest stored snapshot. Check **Retail demand as of** separately from the calendar fetch time. The Worker uses the provider’s retail timestamp when available and the fetch time otherwise. The app marks the calendar and open-issue retail figures **Stale** independently after one hour.

The tracker includes mainboard issues with a dated bid window. It uses bid timestamps when available and defaults to 10 am and 5 pm IST for date-only records. It excludes SMEs, undated announcements and listed issues. Closed issues disappear at listing or seven days after close, whichever comes first.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| A dash appears for retail demand | Only the `RETAIL` category feeds the calculator. Check the issue page or use **Manual entry**. Total subscription includes other categories. |
| **Refresh failed** or **Feed offline** | The browser keeps previous data when available. Check the Worker URL and use manual entry while offline. |
| The Worker returns `503` | The cache is empty. Check the `IPO_DATA` binding, scheduled trigger and Worker logs for the first successful refresh. |
| Timestamps stop advancing | Groww delays or changes to its embedded page data can interrupt updates. A failed calendar fetch preserves the previous snapshot and timestamp. Compare figures with the source. |

## Deployment

The frontend and feed deploy separately. You can publish the frontend using the configured feed or connect your own Worker first.

### Cloudflare Worker

1. Create a Workers KV namespace and a Worker. Paste [worker.mjs](worker.mjs) into the editor as an ES module.
2. Bind the namespace to the Worker as **IPO_DATA** and deploy.
3. Add one [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/) with the UTC expression `*/2 * * * *`. Allow time for trigger propagation and KV replication.
4. Open the Worker’s root URL. After a successful run, expect JSON with `source`, `updated` and `ipos`. Additional runs fill in issue details.
5. Set `feedURL` in [docs/config.js](docs/config.js) to your public HTTPS root URL. Keep secrets out of the published files.

### GitHub Pages

1. In the repository’s **Settings → Pages**, select **GitHub Actions** as the deployment source.
2. Push to `main` or run **Deploy Lotwise** manually from the **Actions** tab.
3. Open the deployment URL and check the feed status. The [workflow](.github/workflows/deploy.yml) publishes only `docs/`. Deploy Worker changes separately.

> [!IMPORTANT]
> The workflow replaces an empty `feedURL` with the hosted Worker URL during deployment and checks for HTTPS. To publish fictional data, remove the **Connect the published site to Cloudflare** step and leave `feedURL` empty.
