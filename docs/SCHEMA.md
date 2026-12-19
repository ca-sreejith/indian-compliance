# Data contracts

Both JSON datasets use schema version 1. Stable rule IDs link the directory, calculator and revisions. Rule records describe the authority, legal reference, applicability, source, review dates, calculation, registration and discovery tags. `effectiveFrom` and `effectiveTo` delimit supported engine periods. `legalEffectiveFrom` and `legalEffectiveTo` describe verified statutory effectiveness when known. Null denotes a pending fact.

Supported formulas are monthly, quarterly, annual fixed dates and offsets from a closing month, event offsets in calendar days, and continuous duties. Monthly keys use YYYY-MM. Quarterly keys use calendar-quarter YYYY-Qn. The annual key represents the Indian financial year or a calendar-year window, according to the rule. Event keys use the actual trigger date. Dates are ISO calendar dates. The engine uses UTC for civil-date arithmetic and Asia/Kolkata semantics for the current day.

Applicability uses a conjunction of exact fact predicates. Unknown facts produce potential matches. Contradictory facts exclude a rule from the event results. Calendar listings show dates for legal subgroups without asserting that a visitor belongs to any subgroup. There is no assumed business-day shift.

A revision targets one rule ID, exact scope, period and original date. Only approved extensions already published and effective as of the evaluation date affect the result. Sequence controls precedence. Scoped exceptions that cannot be expressed by an existing scope require a separately reviewed rule scope before computing them. A historical revision can preserve an individually evidenced occurrence before the start of general engine coverage.

Announcement IDs use the official RBI or SEBI document identifier. Publication date is preserved as shown by the official feed. Retrieval and source-check timestamps are stored as UTC instants. Correction history preserves replaced metadata. Candidate labels identify possible timing changes, fee relief or proposals for review and do not alter the rule dataset.

For a new rule, record the exact Act section, rule, form and official evidence. Review commencement, transition periods, applicability, exceptions, extensions and date computation. Add a focused fixture, run checks, and submit the rule and evidence in a PR. Source monitor writes are isolated from legal rule changes.

## Final interface fields
Rule status is agent-checked (source research, not independent signoff), reviewed (requires reviewer and reviewedOn), or pending. verifiedOn is the historical agent check date; UI displays Checked on. appliesTo is a short summary, conditions retains full legal scope. related contains stable rule IDs. preparation and tip are non-statutory practical guidance; documents retains existing sourced fields. lateFee stays null until a source-checked figure and applicability are documented. No new legal deadlines are introduced by this UI release.


Source status may include `paused: true` and a nonempty `pauseReason`. Pause is a policy state, not success or failure: last attempt/success, last error and failure count remain historical. No retrieval is attempted. UI and monitor share the policy in the pure engine; active-source probes and alerts skip explicitly paused statuses only after the monitor runs.

## Phase 2 formula extensions
Quarterly `offsetMonths` defaults to 1 (month after quarter end); `marchOffsetMonths` overrides it for the March quarter. `day` clamps to the target month's last day. Event formulas use exactly one of `days` or `months`; month addition preserves the day if possible, otherwise clamps to month end. GSTR-10 uses the actual later of the cancellation date and cancellation order date, with confirmed standard-route applicability. Half-year MSME records use separate stable IDs and annual calendar-year keys; October–March denotes the period ending in the displayed year.
