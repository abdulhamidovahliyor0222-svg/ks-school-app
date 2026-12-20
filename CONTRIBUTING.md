# Contributing to Korean Universities (KS School)

Thanks for taking the time to improve this project! It is a small, focused Telegram Mini App for international students in Korea, so contributions that keep the codebase lean, fast and student-friendly are especially welcome.

## Getting started

```bash
git clone https://github.com/abdulhamidovahliyor0222-svg/ks-school-app.git
cd ks-school-app
npm install            # wrangler (dev only; the tests use Node built-ins)
npm test               # parser, security, lockout, invites, metrics, e-class flow…
npm run test:ui        # optional: headless Chrome UI test against ?demo=1
```

**Requirements:** Node.js **24+** (the tests use `node:sqlite` as a D1-compatible mock) and Chrome/Chromium only for the UI test.

### Useful commands

| Command | What it does |
|---|---|
| `npm test` | Runs the Node test scripts (syntax check + all `test-*.mjs` + i18n check) |
| `npm run test:ui` | Headless Chrome UI test of the demo app |
| `npm run check:i18n` | Verifies locale keys, placeholders, plurals and apostrophes |
| `npm run build:locales` | Rebuilds `public/locales.js` from `locales/*.json` and restamps asset hashes |
| `node devserver.mjs` | Serves `public/` locally for UI work |
| `npx wrangler dev` | Runs the Worker locally |
| `npx wrangler deploy` | Deploys (maintainers only) |

## Pull request checklist

1. **Create a branch** — please open a PR from a feature branch (`feat/...`, `fix/...`, `docs/...`) instead of pushing to `main`.
2. **Keep it focused** — one behaviour change per PR is easiest to review.
3. **Run the checks** — `npm test` must pass. If you touched `locales/*.json`, also run `npm run build:locales` (this rewrites `public/locales.js` and asset `?v=` hashes in `public/index.html`) and commit the generated files.
4. **Tests for logic changes** — parser, auth, lockout, invite or sync changes should come with a check in the matching `test*.mjs` file.
5. **All three languages** — the app ships in English, Uzbek and Russian. Any new user-facing string belongs in `locales/en.json`, `locales/uz.json` and `locales/ru.json`.
6. **Never commit secrets or personal data** — no bot tokens, API keys, passwords, real student IDs, phone numbers, emails or real student records in code, tests, fixtures, screenshots or README. Tests use fictional IDs like `a202300000` and the demo data in `public/demo.js`.
7. **API contract** — the backend notes in [docs/BACKEND.md](docs/BACKEND.md) describe the endpoints and item shapes; update them when a route changes.

## Commit style

Short, imperative summaries are appreciated, e.g.:

```
fix(worker): keep the sync pill above the dock on iPhone
feat(eclass): add weekly course materials
```

## Reporting issues

- Bugs and ideas: open a GitHub issue.
- Security problems: follow [SECURITY.md](SECURITY.md) — please do not file public issues for vulnerabilities.

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
