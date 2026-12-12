# Finova Smart Finance Manager

A browser-based personal finance dashboard for tracking transactions, budgets,
savings goals, recurring payments, and financial calendar events.

## Run locally

Open `index.html` in a browser, or serve this folder with a local static server:

```powershell
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Tests

```powershell
node --test tests/finance-utils.test.cjs
```

## Data and privacy

Finova is a static client-side app. Transactions, budgets, goals, and settings
are stored in the browser's local storage and are not sent to a Finova backend.
Use the built-in backup feature to export your data.

## Deployment

The GitHub Actions workflow in `.github/workflows/pages.yml` deploys the static
site from the `main` branch to GitHub Pages.

Once enabled, the public site URL is:

https://danishaftab07863-ui.github.io/Finova/
