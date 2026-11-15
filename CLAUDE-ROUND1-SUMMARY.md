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
