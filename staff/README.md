# Vortex07 Staff Application (Vercel)

Static form + `/api/submit` → Discord Application Logs.

## Deploy from this repo

1. Commit + push the `staff/` folder (it was gitignored before — fixed)
2. [vercel.com/new](https://vercel.com/new) → import **Vortex07-Extension**
3. **Root Directory** → Edit → select **`staff`**
4. Framework Preset → **Other**
5. Deploy
6. Project → **Settings → Environment Variables**
   - Name: `DISCORD_WEBHOOK`
   - Value: your Discord webhook URL (Application Logs)
   - Environments: Production + Preview
7. Redeploy once so the env var is live

Pin the URL (e.g. `https://your-project.vercel.app`) in `#staff-applications`.

## Why this is better than the popup

- Real HTTPS URL people recognize as a website
- Webhook stays in Vercel env (not in client JS / extension package)
- Anyone can apply without installing the extension

## Rotate the webhook

If the webhook was ever pasted in chat or committed, delete it in Discord and create a new one, then update `DISCORD_WEBHOOK` on Vercel.

## Local API test

```bash
cd staff
vercel env pull .env.local   # after project is linked
vercel dev
```
