# Outreach Dashboard: gap to 100 stores per DMA

A web dashboard that syncs from the outreach tracker Google Sheet every 2 hours, using a
Google service account. Once it's set up there's no manual work: mark a lead "Positive" in the
sheet and the dashboard picks it up at the next sync.

The backend reads only the **Dashboard** tab (summary numbers). Lead names, phones and emails
never reach the browser.

```
api/dashboard.js   GET /api/dashboard: reads the sheet, returns JSON (cached 2 hours)
lib/sheet.js       Google Sheets API + service account auth
server.js          Runs the site on any Node host, with a background sync every 2 hours
public/index.html  The dashboard page (reloads its data every 2 hours while open)
```

---

## Step 1: Create the service account (one time, ~5 minutes)

1. Go to https://console.cloud.google.com and create a project (or pick one).
2. **APIs & Services > Library**: search **Google Sheets API** and click **Enable**.
3. **APIs & Services > Credentials > Create credentials > Service account**. Name it
   `outreach-dashboard` and click **Done** (no roles needed).
4. Open the service account and go to **Keys > Add key > Create new key > JSON**. A `.json` file downloads.
   **Keep it private. Never commit it to Git or put it in the page.**
5. Copy the service account email (`outreach-dashboard@<project>.iam.gserviceaccount.com`).
6. Open the tracker sheet, click **Share**, add that email as **Viewer**, untick "Notify", and click **Share**.

## Step 2: Deploy

### Option A: Vercel (easiest)
1. Push this folder to a GitHub repo (the `.gitignore` already keeps keys out).
2. In Vercel: **Add New > Project**, then import the repo (Framework preset: **Other**).
3. **Settings > Environment Variables**: add `GOOGLE_SERVICE_ACCOUNT_KEY` and paste the **entire
   contents** of the JSON key file as the value.
4. Deploy. Your dashboard is at `https://<your-project>.vercel.app`. Add your own domain under
   **Settings > Domains**.

On Vercel, the API response is cached for 2 hours, so the sheet is read at most once every 2 hours,
and each visitor gets data no older than that.

### Option B: Any Node host (Render, Railway, a VPS, etc.)
1. Set the environment variable `GOOGLE_SERVICE_ACCOUNT_KEY` to the JSON contents (or its base64).
2. Build command: `npm install`. Start command: `npm start`.
3. The server syncs from the sheet on start and then every 2 hours in the background.

### Run locally
```bash
npm install
export GOOGLE_SERVICE_ACCOUNT_KEY="$(cat path/to/key.json)"
npm start          # http://localhost:3000
```

## Map (Google Maps)
The Dashboard tab has a map of the 30 DMAs. It needs a Google Maps browser key:
1. In [Google Cloud Console](https://console.cloud.google.com/), in the same project, open **APIs & Services > Library**
   and enable **Maps JavaScript API** (billing must be on for the project; normal dashboard use stays in the free monthly credit).
2. **APIs & Services > Credentials > Create credentials > API key.**
3. Click the key and restrict it:
   - **Application restrictions: Websites**, and add your site, e.g. `https://your-project.vercel.app/*` and `https://yourdomain.com/*`.
   - **API restrictions: Restrict key > Maps JavaScript API.**
4. Add the environment variable `GOOGLE_MAPS_API_KEY` with the key as its value, then redeploy.

This key is sent to the browser (all Google Maps keys are), so the website restriction is what stops others using it.
It is not the service account key: never put the service account key here.

## Settings (optional environment variables)
| Variable | Default | Meaning |
|---|---|---|
| `GOOGLE_MAPS_API_KEY` | none | Browser key for the DMA map (see Map above) |
| `CACHE_MINUTES` | `120` | How often to re-read the sheet |
| `SPREADSHEET_ID` | the tracker's ID | Point at a different sheet |
| `SUMMARY_TAB` | `Dashboard` | Tab the gap numbers are read from |
| `REPORT_TAB` | `Campaign Report` | Tab the campaign report is read from |

## Keep in the sheet
The numbers are calculated on the **Dashboard** tab from **Leads** and **City Map**. The campaign report section reads
the **Campaign Report** tab. Don't rename those tabs or move the cells in Dashboard A6:J150.
New rows in the Campaign Report tables (a new team member, platform or ad) show up automatically as
long as they sit directly under their table's existing rows. To count a new city toward a DMA, add it on **City Map**.

## Troubleshooting
- **"Could not read the Google Sheet"**: check the env variable holds the full JSON, that the Sheets
  API is enabled, and that the sheet is shared with the service account email.
- **Numbers look stale**: they refresh every 2 hours. Lower `CACHE_MINUTES` for faster updates.

## What the dashboard shows
- **Dashboard:** KPI cards, DMA filters (search with suggestions, gap status, positive responses, sort), daily leads and
  positive responses trend, response mix (donut), gap closing over time per DMA, uncontacted backlog by age with a
  "call first" list, gap-to-100 chart and table for the 30 DMAs, campaign funnel, and positive responses outside the DMAs.
- **Leads / Leads by City:** every lead without names, phones or emails, with search and filters.
- **Campaign Report:** outreach and results cards, pipeline stages, responses, coverage, and team / platform / ad tables.
- **City Breakdown:** per-city leads, contacts and results with DMA and positive-response filters.

Charts use d3, loaded from cdn.jsdelivr.net, so the page needs internet access to draw them.

## Branding and theme
- `public/logo-light.png` (dark text) shows in the light theme and `public/logo-dark.png` (white text) in the dark theme.
- `public/favicon.png` and `public/apple-touch-icon.png` are the browser tab and phone home-screen icons.
- The Light/Dark button at the top switches theme. The choice is remembered on that device; the first visit follows the device's setting.
To change a logo, replace the file with one of the same name.

## IBC Coverage
- `public/ibc-stores.json` is IBC's store list (shared 12/16/2026), with each IBC DMA matched to the dashboard's DMA.
  Sales tax numbers and regional manager phone numbers and emails are left out.
- The IBC Coverage tab shows, per DMA, the current gap, IBC stores, how much of the gap IBC could cover
  (the smaller of the two), and the gap left after IBC. The Dashboard tab has an "IBC coverage" filter and IBC columns.
- To update the IBC list, replace `public/ibc-stores.json` with a new export in the same format and redeploy.
