# Mailgun dashboard prototype: Validate your email list

Clickable prototype of the "Validate your email list" onboarding step, inside a placeholder dashboard shell.
Static site (HTML/CSS/JS, no build step). All validation results are simulated in the browser; nothing is uploaded.

## Run locally
Served at `/prototypes/email-validation/` once deployed. Locally: `npm run dev` in `prototypes-app`, then open `/email-validation/index.html`.


## Try it
- Click "Use sample list (4,210 addresses)" or drop your own .csv/.gz with an `email` column (min 100 rows).
- Single address tab: try `info@example.com`, `a@exmaple.com`.
- Prototype panel (bottom right) switches plan state, or use `?usage=plenty|tight|short|full`.

## Open items
- Source and timeframe for the "customers who use email validation" stat
- Behaviour at the plan limit (block, partial run, or upgrade only)
- Max file size (25 MB is a placeholder)
- Side nav is placeholder IA, not the real Mailgun nav
