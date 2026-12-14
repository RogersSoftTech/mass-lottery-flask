# ADR 0001: Google Analytics 4 with cookie consent

- **Status:** Proposed
- **Date:** 2026-12-14

## Context

We want to know how many people use the Mass Lottery site and where they come
from, in particular LinkedIn and other social posts tagged with UTM campaign
parameters. Visitors must be able to refuse tracking as easily as they accept
it, and no Google code may run before they choose.

## Decision

- Use **Google Analytics 4** through a **separate GA4 web data stream** for the
  Mass Lottery site, loaded with `gtag.js`. Google Tag Manager (`GTM-` IDs) is
  not used; the app only accepts IDs that look like `G-XXXXXXXXXX`.
- The measurement ID is read on each request from the
  `ANALYTICS_MEASUREMENT_ID` environment variable and passed to
  `templates/base.html`. When it is empty or invalid (local development, tests),
  the page contains no banner, no `consent.js` and no Google script.
- `static/consent.js` shows a banner with equally styled **Accept** and
  **Decline** buttons. The choice is stored in `localStorage`
  (`mass-lottery-analytics-consent`). Nothing is requested from Google until
  Accept is clicked.
- Consent mode: on Accept, `gtag('consent', 'default', …)` sets every type to
  `denied`, then `gtag('consent', 'update', { analytics_storage: 'granted' })`
  grants analytics only. Ad storage, ad user data and ad personalization stay
  denied because the site shows no ads.
- `allow_google_signals` and `allow_ad_personalization_signals` are `false` in
  the tag config, as a second guard beside the GA admin setting.
- UTM attribution: GA4 reads `utm_*` tags from the page URL. The script also
  saves them in `sessionStorage` at landing, so a visitor who arrives with UTM
  tags and accepts on a later page (for example, the Privacy page) is still
  credited to the campaign.
- Withdrawing consent: **Cookie settings** in the footer (and on the Privacy
  page) reopens the banner. Decline stores `denied`, sets consent to denied,
  deletes the `_ga` cookies and reloads the page so `gtag.js` is gone.
- A Privacy page at `/privacy` explains what is collected, GA4, 2-month
  retention, Google signals off and how to withdraw consent. It is linked in
  the footer of every page.
- Paths under `/admin` never get analytics (`ANALYTICS_EXCLUDED_PREFIXES` in
  `app.py`). The app has no admin or signed-in pages today.
- The app sets no Content-Security-Policy, so none was added. If one is added
  later, allow only:
  - `script-src https://www.googletagmanager.com`
  - `connect-src https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com`
  - `img-src https://*.google-analytics.com https://www.googletagmanager.com`

## Consequences

- Visitors who decline or never answer are not counted, so GA numbers are lower
  than real traffic.
- Changing or removing the measurement ID is a host setting change, with no
  code change or deploy.
- The site is not a single-page app: it has one page that calls a JSON API and
  does not change the URL with the History API, so GA's history-based page
  views have nothing to fire on.

## Runbook

### 1. Set the measurement ID on the host (Azure App Service)

The app runs on Azure App Service `mass-lottery-flask` in resource group
`mass-lottery-rg` (names from `AZURE_DEPLOYMENT.md`; check them in the portal).

Azure CLI:

```bash
az webapp config appsettings set \
  --resource-group mass-lottery-rg \
  --name mass-lottery-flask \
  --settings ANALYTICS_MEASUREMENT_ID=G-XXXXXXXXXX
```

Or in the Azure portal: **App Services → mass-lottery-flask → Settings →
Environment variables → App settings → + Add**, name
`ANALYTICS_MEASUREMENT_ID`, value `G-XXXXXXXXXX`, then **Apply** and confirm.

Saving an app setting restarts the app. To turn analytics off, delete the
setting (or set it to an empty value).

### 2. GA4 admin settings

In [Google Analytics](https://analytics.google.com/), **Admin**:

| Setting | Where | Value |
| --- | --- | --- |
| Web data stream | Data collection and modification → Data streams | A separate web stream for the Mass Lottery site URL; copy its Measurement ID (`G-…`) |
| Page changes based on browser history events | Data streams → (stream) → Enhanced measurement → ⚙ → Page views → Show advanced settings | Off if the site ever becomes a single-page app. Today it is not one, so this has no effect either way; turning it off is harmless |
| Event data retention | Data collection and modification → Data retention | **2 months** |
| Google signals | Data collection and modification → Data collection → Google signals data collection | **Off** |
| Granular location and device data | Data collection and modification → Data collection | Optional: off for less data |

### 3. Check it works

1. Open the site in a private window with `?utm_source=linkedin&utm_medium=social&utm_campaign=test`.
2. In the browser's network tab, confirm nothing goes to `googletagmanager.com`
   or `google-analytics.com` before you click a button.
3. Click **Accept**; `gtag/js?id=G-…` loads and `collect` requests follow.
4. In GA, **Reports → Realtime** shows the visit with source `linkedin`.
5. Click **Cookie settings → Decline**; the page reloads with no Google requests
   and the `_ga` cookies are gone.
