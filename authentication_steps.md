I’ll check Microsoft’s current Static Web Apps guidance so the steps distinguish the built-in Entra sign-in option from restricting access to your organization’s tenant.

Fetched [https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-author...](https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-authorization)
Completed with input: {"url":"https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-authorization"}

Fetched [https://learn.microsoft.com/en-us/azure/static-web-apps/application-settings](https://learn.microsoft.com/en-us/azure/static-web-apps/application-settings)
Completed with input: {
  "url": "https://learn.microsoft.com/en-us/azure/static-web-apps/application-settings",
  "max_length": 8000
}

Fetched [https://learn.microsoft.com/en-us/azure/static-web-apps/configuration](https://learn.microsoft.com/en-us/azure/static-web-apps/configuration)
Completed with input: {
  "url": "https://learn.microsoft.com/en-us/azure/static-web-apps/configuration",
  "max_length": 10000
}

Fetched [https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom](https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom)
Completed with input: {"url":"https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom"}

Fetched [https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom...](https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom?tabs=aad)
Completed with input: {
  "url": "https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom?tabs=aad",
  "max_length": 12000
}

Fetched [https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-author...](https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-authorization#manage-roles)
Completed with input: {
  "url": "https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-authorization#manage-roles",
  "max_length": 6000
}

Fetched [https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom](https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom)
Completed with input: {"url":"https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom"}

## 1. Add the SysAid settings in Azure

1. Sign in to the [Azure portal](https://portal.azure.com) and open the Static Web App used by this project.
2. Go to **Settings → Environment variables** and select the **Production** environment.
3. Add these settings:

   | Name | Value |
   | --- | --- |
   | `SYSAID_ACCOUNT_ID` | `childrensaidnyc` |
   | `SYSAID_CLIENT_ID` | Client ID from your SysAid application key |
   | `SYSAID_CLIENT_SECRET` | Client secret from that application key |

4. Select **Apply** to save. Add the same settings to a staging environment if you’ll test there.

These are backend settings; don’t add them as Vite variables or commit them to the repository. Azure makes application settings available to the API as environment variables. See Microsoft’s [application settings guide](https://learn.microsoft.com/en-us/azure/static-web-apps/application-settings).

## 2. Configure Microsoft Entra sign-in

The app’s `Static Web Apps configuration` already requires sign-in and redirects unauthenticated visitors to Entra.

**Important:** Static Web Apps’ built-in Entra provider allows *any* Microsoft account to sign in. If you want to limit access to your organization’s tenant, configure a custom, single-tenant Entra provider. Microsoft documents custom authentication as requiring the **Standard** Static Web Apps plan.

1. In the Azure portal, open **Microsoft Entra ID → App registrations → New registration**.
2. Choose **Accounts in this organizational directory only** (single tenant). Record the **Application (client) ID** and **Directory (tenant) ID**.
3. Add a **Web** redirect URI for your production site:
   `https://<your-static-web-app-hostname>/.auth/login/aad/callback`
   
   Add a logout callback too if needed:
   `https://<your-static-web-app-hostname>/.auth/logout/aad/callback`
4. Under **Certificates & secrets**, create a client secret and copy its **Value** when it’s shown. Don’t share or commit it.
5. In your Static Web App’s **Settings → Environment variables**, add:
   - `ENTRA_CLIENT_ID` — the app registration’s Application (client) ID
   - `ENTRA_CLIENT_SECRET` — the secret **Value**
6. The custom provider also needs to be configured in `staticwebapp.config.json` with your tenant ID and those setting names. For example, the `auth` section should include:

   ```json
   {
     "auth": {
       "identityProviders": {
         "azureActiveDirectory": {
           "registration": {
             "openIdIssuer": "https://login.microsoftonline.com/<TENANT_ID>/v2.0",
             "clientIdSettingName": "ENTRA_CLIENT_ID",
             "clientSecretSettingName": "ENTRA_CLIENT_SECRET"
           }
         }
       }
     }
   }
   ```

   Replace `<TENANT_ID>` with your Directory (tenant) ID, then deploy the updated config. The sign-in URL remains `/.auth/login/aad`.

Microsoft’s guides cover [Entra authentication](https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom?tabs=aad) and [authentication/authorization behavior](https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-authorization).

If your Static Web App is on the Free plan, custom Entra provider configuration isn’t available. An alternative is to use the built-in provider and restrict the app route to specifically invited users; the current `authenticated` rule alone does **not** limit access to your tenant.

## 3. Verify

After the Azure settings and authentication configuration are in place, open the **Azure Static Web Apps URL** in a private browser window. You should be prompted to sign in. While signed in, visit `/api/sysaid/service-records`; it should return JSON. GitHub Pages does not enforce this authentication policy, so use the Azure URL for SysAid data.