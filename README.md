<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/6d6a81d6-6ae8-4d6e-aa3a-fc110c7dc874

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Publish shared change data

The site is statically hosted, so importing a CSV in the app only saves it in
that browser. To publish a dataset for everyone:

1. Import the CSV and choose **Export Shared Data**. This downloads a
   `sampleChanges.ts` file containing the current dashboard tickets.
2. Replace `src/data/sampleChanges.ts` in the repository with that downloaded
   file, then commit and push the change. The GitHub Pages deployment publishes
   the new shared dataset.
3. Visitors without a browser-local import will see the committed dataset.
   Browsers with an existing local import continue to use their local data;
   choose **Reset Sample Data** to discard that override and load the latest
   deployed dataset.

Only publish ticket data that is approved to be visible to everyone who can
access the repository and deployed site.

Completed and rejected tickets can be added from **History** using
**Import historical tickets**.
Choose **Append to current** to add historical tickets without replacing the
current dataset. The History view keeps completed and rejected tickets
searchable and shows counts for total historical tickets, major/emergency
tickets, and tickets with
expected downtime.

## SysAid API (Azure Static Web Apps)

The SysAid API is available only through the Azure Static Web Apps deployment.
The current Static Web App route allows anonymous access, so the dashboard and
retrieved ticket data are publicly reachable. The SysAid credentials remain
server-side, but enable authentication before using this deployment with
non-public ticket data.

Add these application settings to the Azure Static Web App. Do not commit the
client secret or place it in frontend/Vite environment variables:

- `SYSAID_ACCOUNT_ID`: `childrensaidnyc`
- `SYSAID_CLIENT_ID`: the SysAid application key client ID
- `SYSAID_CLIENT_SECRET`: the SysAid application key client secret

The `GET /api/sysaid/service-records` endpoint uses the server-side settings to
retrieve paginated change records. The dashboard fetches records on load when
the last successful fetch is at least six hours old and provides a manual
**Fetch SysAid** action. It keeps a browser-local snapshot if retrieval fails.
GitHub Pages does not provide this API; use the Azure Static Web Apps URL for
SysAid data.

For local Vite development, `/api` is proxied to the Azure Static Web App by
default. Set `SYSAID_API_TARGET` to use a different API host.
