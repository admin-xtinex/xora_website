# xora_website

Landing page for **xora.xtinex.com** — the destination of "Explore XORA" on xtinex.com.

Vite + React 19 + TypeScript + Tailwind v4 + Motion. Static output, no backend.

```bash
npm install
npm run dev      # http://localhost:5180
npm run build    # typecheck + production build to dist/
```

## Structure

- `src/lib/content.ts` — all page copy and link targets (edit wording here)
- `src/components/` — one file per section: `Header`, `HeroSection`, `ValueSection`,
  `FuturesEdgeSection`, `JourneySection`, `IntelligenceShowcaseSection`, `DifferenceSection`,
  `TrustNoticeSection`, `FinalCTASection`, `Footer`; shared pieces in `components/ui/`
- `src/styles.css` — brand tokens (same palette/fonts as xtinex.com) and section styles
- `src/components/futures-edge/` — the Futures Edge course page (`/course`): title cards, locked lessons,
  lesson dialog. Routing: `src/lib/router.ts`; scroll reveals: `src/lib/seen.ts`. How to add videos and release lessons: `docs/futures-edge-course.md`
- `public/brand/` — reused XTINEX/XORA brand media; the hero plays `xora-flow.mp4` (market-flow brain video, reversed, crossfaded loop)

Charts and tickers on the page are illustrative (seeded data), not live market data.
Animations respect `prefers-reduced-motion`; the hero video stays paused for reduced motion and Save-Data.

### "Test the XORA app" (Google Play closed testing)

**Test the XORA app** (hero, final call to action, mobile menu, footer, and the shareable link `/test`) puts a
visitor's Google account into the Android closed test, the same way goti.xtinex.com does for Goti Striker:
"Continue with Google" → `POST /api/testers/join` (`api/lib/testers.mjs`) checks the sign-in and adds the email to
the testers Google Group with the Admin SDK Directory API → Google Play's opt-in page opens.

One-time setup:

1. **Play Console** → XORA (`com.xtinex.xora`) → Testing → Closed testing → Testers: choose **Google Groups**,
   add the testers group's email (the same group Goti Striker uses is fine), save, and roll a release out to that track.
2. **Google Cloud** → APIs & Services → Credentials → the OAuth web client used for sign-in (Goti's is fine):
   add `https://xora.xtinex.com` to **Authorized JavaScript origins**.
3. **Azure portal** → Static Web App `xora-website` → Settings → Environment variables (Application settings), add:

   | Name | Value |
   |---|---|
   | `TESTERS_GOOGLE_CLIENT_ID` | the OAuth web client ID from step 2 |
   | `TESTERS_GROUP_EMAIL` | the testers group, e.g. `testers@xtinex.com` |
   | `TESTERS_SA_KEY_JSON` | the key JSON (or its base64) of a service account allowed to add members to that group |
   | `TESTERS_ADMIN_SUBJECT` | only with domain-wide delegation: the Workspace admin to act as |

   **Or copy Goti Striker's settings unchanged**: its names are read too (`GOOGLE_CLIENT_ID`,
   `GOTI_TESTER_GROUP_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_CLIENT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`,
   `GOOGLE_WORKSPACE_ADMIN_EMAIL`). In the portal open `gotixtinex` → Environment variables → Advanced edit, copy
   those five entries, paste them into `xora-website`'s Advanced edit, and Apply. `/api/testers/config` lists any
   setting still missing (names only).
   The service account needs either a Workspace **Groups Admin** role, or domain-wide delegation for
   `https://www.googleapis.com/auth/admin.directory.group.member` plus `TESTERS_ADMIN_SUBJECT`.

The buttons appear by themselves once `/api/testers/config` reports the settings, with no rebuild. Fallback
without the endpoint: set `VITE_TESTERS_GROUP_URL` in `.env.production` to a public Google Group's join page and
the dialog shows three links instead (join the group → become a tester → install).

## Deploy

`Dockerfile` builds the site and serves `dist/` with nginx on port 80 (`/health` for probes),
the same contract as the xtinex.com website image.

### Accounts and admin

The landing page is public; the course needs an account (email + password or Google, via Firebase).
`/admin` shows learner activity to admins. Setup and details: [`firebase/README.md`](firebase/README.md).
Until the Firebase config is in `.env.production`, sign-in is off and the course stays open.

### Automatic deploy (GitHub Actions)

Every push to `main` builds, tests and deploys the site (`.github/workflows/deploy.yml`); it can also be
started from the Actions tab ("Deploy" → "Run workflow"). One-time setup, on a Windows computer signed in to
Azure: run `powershell -ExecutionPolicy Bypass -File .\scripts\setup-deploy-secret.ps1`. It reads the Static
Web App's deployment token with `az` and saves it as the repository secret `AZURE_STATIC_WEB_APPS_API_TOKEN`
(with `gh`, or via the clipboard and the GitHub settings page). Until the secret exists, runs build and test
but skip the deploy.

### Azure Static Web Apps (current preview)

Live on the **Free** plan: `xora-website` in resource group `rg-xora-web` (East Asia),
https://gentle-stone-0d854db00.2.azurestaticapps.net. `public/staticwebapp.config.json` sets SPA fallback,
cache headers and MIME types. `.env.production` turns on the interactive course (`/learn/futures-edge`).
Redeploy from this folder:

```bash
npm run build
npx @azure/static-web-apps-cli@2 deploy ./dist --env production \
  --deployment-token "$(az staticwebapp secrets list -n xora-website -g rg-xora-web --query properties.apiKey -o tsv)"
```
