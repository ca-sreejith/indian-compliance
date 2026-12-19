# GitHub Pages deployment

1. Review the draft PR, the evidence register, revision scopes and CI results before merging.
2. In repository **Settings → Pages**, choose **GitHub Actions**. Configure the `github-pages` environment to accept deployments from `main`, with required reviewers if desired.
3. Verify Actions may write repository contents and open issues. The monitor writes only generated feed metadata to `main`. If branch protection disallows the bot’s commit, keep the protection and arrange a reviewed feed-data PR or a dedicated publishing branch before activating the scheduled release.
4. Set repository Actions variable `ENABLE_PAGES` to `true` after approval. Use **Actions → Official source monitor and Pages → Run workflow** on `main`. Confirm the monitor, artifact and deployment jobs succeed.
5. Open the URL returned by the deployment job. The standard project URL is https://ca-sreejith.github.io/indian-compliance/. Check all screens, source timestamps and direct hash routes. The site needs no secrets or backend.

The monitor is scheduled at minute 23 of every second UTC hour. GitHub may delay or skip executions, and may disable schedules after inactivity. The Updates page marks a source stale six hours after its last success, or failed when the latest fetch/extraction fails. After repeated retrieval failures, the workflow opens a deduplicated source issue. On recovery, verify a fresh check and manually close resolved issues. Check Actions logs for deployment failures, which may occur independently of feed health.

For a legal amendment, review the publication date, commencement, rule, period, exact legal scope and whether the instrument changes the statutory due date or provides separate relief. Submit the evidence and revision in a PR and require maintainer review. The next monitor/build deploys the approved main branch once Pages is enabled. To roll back a code or rule change, revert it using a reviewed PR and manually dispatch the workflow after merge.

## Paused sources
The three CBDT endpoints are deliberately paused after HTTP 403. The monitor preserves last attempt/success/error and failure count; no network calls or failure increments occur. The active-only probe must still pass for RBI and SEBI. Alerts skip paused sources. The Updates page shows the Income Tax notification coverage gap. To resume, update `sourcePauseReason` in `site/engine.js` with maintainer approval and verified source access, run the read-only probe and review the release before resuming production polling.
