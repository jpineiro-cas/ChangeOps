# SysAid API Retrieval Plan

## Goal

Let ChangeOps retrieve change tickets from SysAid while keeping the SysAid credentials out of the browser. Preserve the existing read-only dashboard, CSV import/export, and browser-local ticket storage.

## Agreed approach

- Host the UI on Azure Static Web Apps and deploy an HTTP API function with the app.
- Store the SysAid client ID and client secret in Azure application settings. Do not put credentials in frontend environment variables, source control, browser storage, or chat.
- The API function obtains a short-lived SysAid access token and calls the service-record search endpoint with bearer authentication.
- Fetch change records, including open and closed/history records, while excluding records in SysAid's ignored/deleted status class.
- Refresh when the app opens if the last successful refresh is at least six hours old, and every six hours while the app remains open. Keep a manual refresh action.
- On a successful retrieval, replace the browser's local ticket snapshot so status changes and closures are reflected. On failure, retain the current tickets and show an error.

## SysAid request

Use the account-specific search endpoint:

```text
GET https://childrensaidnyc.sysaidit.com/connect/v1/service-records/search
```

Request change records with `srType=change`. Retrieve open and closed records, excluding ignored/deleted records. Request only the fields needed by ChangeOps, and page through the results using `limit` (up to 100) and `offset`.

The SysAid API uses client-credentials authentication. The server-side function should send the account ID and client credentials to the token endpoint, then use the returned bearer token for the search request. Never return credentials or access tokens to the browser.

## Field mapping

Map the SysAid response into the existing `ChangeTicket` model:

| ChangeOps property | SysAid mapping |
| --- | --- |
| Work start time | `sr_cust_fac_wt_start` |
| Work end time | `sr_cust_fac_wt_end` |
| Expected downtime | `sr_cust_downtime` |
| Other standard ticket properties | Corresponding standard SysAid fields |
| Active action-item assignees | Verify whether the search result includes this; if not, determine whether a follow-up action-items API request is needed |

Validate the response and date formats before using the data. Treat missing optional fields explicitly rather than silently presenting incorrect values.

## App behavior

- Add a “Fetch from SysAid”/manual refresh action alongside the existing import controls.
- Show loading state, the number of records retrieved, and clear errors for authentication, permissions, network, or API failures.
- Update the ticket list and last-sync time only after a successful complete fetch.
- Keep CSV workflows available and unchanged.
- Continue using browser local storage for the fetched snapshot and last-sync time.

## Scheduling limitation

Azure Static Web Apps managed Functions support HTTP triggers only. Therefore, the agreed six-hour refresh is browser-driven: it can run on app load or while the app is open, but not while all browsers are closed. Each browser retains its own local snapshot.

A guaranteed background refresh and shared dataset would require a timer-capable Azure Function and persistent shared storage. That is intentionally deferred.

## Relevant app files

- `src/App.tsx` — ticket state, local storage, last-sync time, and refresh behavior.
- `src/components/Header.tsx` and `src/components/SourceOfTruthBanner.tsx` — refresh entry points and sync status.
- `src/types/change.ts` — the existing `ChangeTicket` model.

## References

- [SysAid: Get a List of Service Records](https://developers.sysaid.com/reference/searchservicerecords)
- [SysAid: Authentication Guide](https://developers.sysaid.com/docs/authentication-guide.md)
- [Azure Static Web Apps API support](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-functions)
