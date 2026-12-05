# Indian Compliance Engine

An independent, open-source reference for Indian statutory obligations. This review build contains partial coverage. Always check the linked official source and portal for relief or conditions that affect your filing.

## Run locally

Use Node.js 24 and npm. The lockfile covers the feed parser dependencies.

```sh
npm ci
npm run dev
npm test
npm run build
npm run monitor
```

Open http://127.0.0.1:3000/indian-compliance/. Use `npm run test:browser` after installing Chromium with `npx playwright-core install chromium`. To use an existing Chromium executable, set `BROWSER_EXECUTABLE`. The build copies the static frontend to `dist/`. `npm run check` validates both catalogs. The monitor updates only `site/data/feed.json`. Where an approved environment proxy is required, use Node 24 with `NODE_USE_ENV_PROXY=1 npm run monitor`.

## What is included

- IST dashboard covering today through seven days ahead, searchable directory, event calculator, official Updates and coverage register.
- A growing set of primary-source-linked records for monthly GST, QRMP, food manufacturing/import, registered office duties, first auditor appointment and establishment registration in Kerala, LLP annual returns and IEC confirmation.
- Five scoped historical revisions from two January 2025 Central Tax notifications. Wider extension history is incomplete.
- RBI and SEBI announcements are archived internally; the public feed filters for deadline-related notices. Source freshness appears on About. CBDT/GST/MCA adapters are pending.
- Local theme and event storage. There are no accounts, analytics, document uploads, credentials or paid services.

## Repository layout

| Location | Purpose |
| --- | --- |
| `site/engine.js` | Pure dates, applicability, recurrence, revision precedence and search |
| `site/data/rules.json` | Canonical rule catalog, approved revisions and coverage register |
| `site/data/feed.json` | Generated source health and announcement archive |
| `site/app.js` | Static frontend and browser-local events |
| `scripts/sources.js` | Official-source validators, RSS parsing and metadata deduplication |
| `scripts/check.js` | Catalog, provenance and link validation |
| `.github/workflows/` | Quality checks, scheduled monitor and gated Pages deployment |

See [coverage and evidence](docs/COVERAGE.md), [data contracts](docs/SCHEMA.md), [blockers](docs/BLOCKERS.md) and [deployment](docs/DEPLOYMENT.md). See [LICENSE](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
