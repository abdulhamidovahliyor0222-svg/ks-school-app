# Round 1 summary

Branch: `round1-onboarding`. Nothing deployed, nothing pushed.

## What changed
1. **First-run picker.** One large "Kyungsung University" card, one tap to continue. An "I'm at another school" link opens the other 80 schools with a search box. That view says plainly that those schools are not supported yet and gives each a one-tap "Join waitlist" button. Unsupported schools cannot be picked as the sign-in school. (The catalog has 81 schools, not 83, so there are 80 others, not 82.)
2. **Card motion.** One 280 ms pulse on first view. Tap shows a check and calls the existing `hap('ok')`, then the screen slides out and the next one slides in (160 ms + 240 ms). Only transform and opacity are animated, and every duration is under 300 ms. The existing global reduced-motion rule switches the CSS off, and the JS wait drops to 0 under it. Nothing is disabled or overlaid, and tapping "another school" mid-animation cancels the slide.
3. **Sync progress.** The pill now reads "Step 2 of 3 · Courses". A Home card (and the Sync sheet) shows logging in -> courses -> e-class with one line per step about what the app will show. Steps are mapped from the server's `requested`, `running` and `eclass_loading` statuses.
4. **Home.** Due soon is now above the GPA / attendance / stats row.
5. **Anonymous screen counter.** Table `screen_counts(day, screen, n)` (migration `0004_screen_counts.sql`), KST days, no user id of any kind. The client buffers counts and sends one batched POST per minute or when the app is hidden. The Worker does one D1 batch of upserts per flush and no reads. Screen names are allow-listed and counts clamped. `GET /admin/metrics?days=14` (Bearer `PUSH_TOKEN`) returns per-day counts, totals and picker views vs picks.
6. **Audit.** Two real bugs fixed (picker search lost focus on each keystroke; Sync sheet button enabled during `eclass_loading`). Bigger items are in `AUDIT-ROUND1.md`.

## Locales
New strings added to `en`, `ru` and `uz` (the only locales in the repo; there is no `ko`). `public/locales.js` regenerated, and the i18n check passes.

## Tests
`npm test` passes (exit 0), including two new files wired into the script:
- `test-metrics.mjs`: batching (one D1 batch and zero reads per flush), validation, aggregation, no ids in output or storage, PUSH_TOKEN-only reads, missing-table tolerance.
- `test-picker.mjs`: picker model and wiring, motion constraints (durations, transform/opacity only, reduced motion, no blocking), sync step mapping, Home order, client meter behaviour.
- One older assertion in `test-live-ui.mjs` was updated because it pinned the old Home order.
- Headless Chrome screenshots of the picker and Home looked right at 390x844. I did not tap through the card animation or the other-school view in a real browser.

## Before you deploy
Apply `migrations/0004_screen_counts.sql` to D1 (`npx wrangler d1 migrations apply ks-school-users --remote`). Until then the counter is a quiet no-op.

## Notes
- `npm test` passed on every run except one, which exited 1 and left no log. Five reruns after that were all clean, so it looks like a flake, but I could not identify which test it was.
- Commits are authored as `Claude <noreply@anthropic.com>` because git had no identity configured. Re-author them if you want your name on them.
- `claude-brainstorm-20261115.md` was already untracked and I left it alone.

## Round 1 review fixes (acceptance checklist)

Checked against the design and motion leads' criteria. Items marked FIXED failed on first check and were changed.

**Picker**
- PASS: Kyungsung is one large card (min-height 192px, whole card is the tap target). The inner CTA and the "another school" link are 48px tall; the link was 44px, FIXED.
- FIXED (was 280ms, now ~600ms): pulses once, `calc(var(--dur-base)*2)`, 1 iteration, first view only.
- PASS: tap calls `hap('ok')`.
- FIXED: the check now draws itself in ~260ms (a cover slides off with `transform`; before it was a scale-in pop). The slide to the next screen waits 280ms so the draw finishes.
- PASS: other schools sit behind one "I'm at another school" button that leads to the waitlist view. The default view has no "Coming soon" rows.
- Also fixed: the card icon overlapped the school name at 390px (the 3D icon ignored its 72px box).

**Sync progress**
- PASS: 3 named steps with one line each, en/ru/uz.
- FIXED (was missing): thin progress bar. Moves with `transform: scaleX` only and never goes backwards (`KSL.syncMeter`, unit-tested).
- FIXED (was missing): visible time estimate ("About 45s left", localized en/ru/uz), updated in place once a second.
- FIXED (was missing): past 60s the spinner dot stops, the text says it is taking longer, and a Retry button appears. Retry calls the existing `sync` action and restarts the local timer. If the server still reports a run in progress it answers "skipped" and the card restarts its estimate from 0.
- Also fixed: the step check icon was clipped, and the estimate line was cut off by the card edge.

**Home**
- PASS: Due soon is above the stats row. Nothing else moved.

**Everywhere**
- FIXED: the Round 1 CSS block used raw px and ms. It now uses tokens only (`--space-*`, `--text-*`, `--radius-*`, `--dur-*`, `--font-sans`). No new hex colors. `test-picker.mjs` now checks this. One exception: the old `animation:pulse 1.2s infinite` on the active step dot is unchanged.
- PASS: only transform/opacity animated (bar fill, check cover, card pulse, slide).
- PASS: taps are never blocked. No overlays, nothing disabled during animation, and Retry is a normal button.
- PASS: the global `prefers-reduced-motion` switch-off still covers every new rule, and the JS wait is 0 under reduced motion.
- PASS: no new libraries.

**Tests:** `npm test` passes. `test-picker.mjs` gained a sync meter section and a tokens-only check, and its motion assertions were updated for the new timings.

**Screenshots** (390x844 at 2x, demo data only) are in `shots/round1/`: `picker-light`, `picker-dark`, `other-school`, `sync-progress` (demo `?ps=running`, step 2 of 3), `home`.
- I did not use `shoot.sh` because it loads `fixtures/real.json` (`real=1`). I used headless Chrome driven over CDP from a script in /tmp. Playwright is not installed.
- The screenshots disable animations, so the pulse, the check draw and the slide were not seen in motion. They are checked only by the CSS and the tests.
- The Retry state (past 60s) was not screenshotted.
