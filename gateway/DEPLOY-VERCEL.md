# OQTHERA Gateway on Vercel

This directory is the deployment root for the FastAPI gateway.

## Runtime

- Entry point: `api/index.py` (exports the ASGI `app` from `main.py`).
- Dependencies: `requirements.txt`.
- `vercel.json` forwards incoming paths to the FastAPI ASGI function so the existing `/`, `/health`, and `/api/v1/...` routes remain available.

## Required environment variables

- `MINDAT_API_TOKEN`: configure this as a secret in the Vercel project's Production environment. Do not commit it to Git.
- `ALLOWED_ORIGINS`: optional comma-separated exact HTTPS origins. Defaults to `https://pnmonja.github.io`.
- `ENVIRONMENT`: set to `production` for production behavior (API documentation remains disabled).
- `MAX_REQUESTS_PER_WINDOW`: optional request limit; defaults to `30` per client per 60 seconds.

## Cutover checklist

1. Link the GitHub repository to Vercel with Root Directory set to `gateway`.
2. Add `MINDAT_API_TOKEN` as a Production environment variable in Vercel. The value is not copied from Railway automatically.
3. Deploy and verify `/`, `/health`, and a permitted Mindat read-only query.
4. Update any frontend gateway URL/configuration to the Vercel deployment URL and verify the site end-to-end.
5. Keep Railway running until all checks pass. Only then consider removing the old Railway service/account.

The gateway remains read-only. This migration does not change Mindat permissions or copy any database.
