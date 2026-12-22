# Dashboard-first UX review — 22 December 2026

## Intent
Reduce navigation and discovery friction for a layperson without removing professional depth. Preserve hover flip cards (tap and keyboard alternatives), coloured regulatory labels, chronological order, existing common/specialised home categories and source evidence. No new statutory records, formula changes, source-adapter changes or automatic extension approvals.

## Verification
- Unit tests: 45 passed, including positive-fact discovery, unresolved records, GST-mode differences and tracking identity.
- Schema/check and static build passed.
- Chromium browser tests: 1440×900, 390×844 dark, and 320×700; seven screens, no horizontal page overflow and no detected WCAG A/AA axe violations in tested states.
- Desktop hover and keyboard flipping, reduced-motion touch flip, .ics download, search, filters, professional export, profile selection, event editing and tracker persistence exercised.

## Limits
Automated accessibility tests do not establish full accessibility or actual user satisfaction. Profile matches are not adjudicated legal obligations; unconfirmed predicates and missing records may matter. Coverage remains partial; state coverage and CBDT monitoring limits remain visible. Tracking is per browser and date/period, not cloud or filing automation. Deployment requires maintainer review.
