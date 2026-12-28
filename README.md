# Indian Compliance Engine

An independent, open-source statutory deadline reference for India, designed and developed by Sreejith. This is a source-checked, **partial-coverage** product, not a government portal or professional advice. Confirm dates, applicability and relief on the official portal.

## Features
- Home: upcoming common and other obligations, accessible flip cards, next due, IST today-plus-seven-day strip, local event deadlines and downloadable calendar reminders.
- Directory: search and industry, entity and state filters; removable chips; chronological results with frequency and urgency; compact record details with official sources.
- 60 source-linked rule records, existing scoped extensions, event-based calculator and a coverage register. No nationwide completeness or independent professional signoff is claimed.
- RBI and SEBI metadata adapters are active. All three CBDT adapters are paused after HTTP 403; Income Tax rules remain available as standard source-checked defaults but later relief may be missing. About → Coverage and source status displays actual source status; Updates lists identified deadline notices only. Absence of notices is not proof of absence of changes. The monitor cannot alter legal rules.
- No accounts, paid services, analytics, sensitive uploads or credentials. Theme, filter and event data are stored locally.

## Run and check
Use Node.js 24 and npm.
```sh
npm ci
npm run dev
npm test
npm run check
npm run build
npx playwright-core install chromium
npm run test:browser
```
Development: http://127.0.0.1:3000/indian-compliance/. Build output: `dist/`. Optional `npm run monitor` refreshes only `site/data/feed.json`. Production: [Indian Compliance Engine](https://ca-sreejith.github.io/indian-compliance/) (GitHub Pages).

## Maintainer references
- [Coverage and evidence](docs/COVERAGE.md) — statutory scope and gaps.
- [Schema](docs/SCHEMA.md) — legal data, rules and dates.
- [Release review](docs/RELEASE_REVIEW.md) — current interface acceptance and unresolved items.
- [Late-fee review worksheet](docs/LATE_FEE_REVIEW.md) — draft research, not published as law.
- [Deployment](docs/DEPLOYMENT.md), [blockers](docs/BLOCKERS.md), [license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).

### Usability refinement (review branch)
- Search from Home by plain-language term, form or statutory reference; use Find my compliances for preliminary discovery, and the library for compact professional research and CSV export.
- Track a specific period and scope on this browser, mark it pending/completed/not applicable, export a calendar snapshot or CSV, and review saved event deadlines. Check new periods separately; status is not automatically carried forward.
- Coverage is partial; a matching tag is not a legal applicability decision. The app manifest supports browser-dependent installation; live data requires connectivity and no offline deadline cache is provided.

### Dashboard-first interface

- Dashboard: search, coloured statutory categories and 7/30/90-day deadline windows; hover, tap or keyboard-flip deadline cards, with tracking accessible independently of the flip.
- Explore: all supported records, immediate search and category filtering, optional advanced filters and professional table/CSV.
- Profile: optional local answers prioritise records matching a supplied fact; additional records may still apply. No legal determination or completeness guarantee.
- Tracker: per-period status and local persistence, CSV export and calendar reminders; no account or synchronisation.

The dashboard count now follows the selected authority and date range (today through the end date inclusive, IST); it counts recurring filing-period/scope occurrences shown in the two deadline card sections, excludes separate saved events, and does not establish personal applicability. About explains this method and catalog coverage. The profile uses a two-step questionnaire with optional answers, a saved checklist, editing and clearing.

See [external benchmark review](docs/BENCHMARK_REVIEW.md) and [research queue](docs/research/BENCHMARK_QUEUE.md). The research inventory is not a live compliance list. Ten new scoped records and half-year scheduling are added; Tracker supports bulk .ics export for upcoming pending tracked periods with adjustable alarm.

The dashboard includes a direct Event calculator shortcut beside My deadlines. The About page links to the detailed coverage register and source availability; the profile retains the preliminary-applicability warning. The footer correction link opens an email draft.
