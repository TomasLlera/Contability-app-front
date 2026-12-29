# Contributing

Every merge to `main` is published to production, so all changes go through a pull request.

## Branches

Branch from an up-to-date `main` and name the branch after the kind of change:

| Prefix | For | Example |
| --- | --- | --- |
| `feat/` | New behavior | `feat/caja-turnos` |
| `fix/` | Bug fixes | `fix/caja-fecha-confirmacion` |
| `test/` | Tests only | `test/red-de-seguridad` |
| `refactor/` | Code changes that keep the behavior | `refactor/iva` |
| `chore/` | Tooling, formatting, dependencies, cleanup | `chore/formato` |
| `ci/` | GitHub Actions | `ci/cache-npm` |
| `docs/` | Documentation only | `docs/arquitectura` |

One topic per branch and per pull request.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/), short and with the subject in Spanish; add a body when the **why** is not obvious.

A commit that only reformats goes alone and its hash is added to `.git-blame-ignore-revs`. To make `git blame` skip it locally:

```bash
git config blame.ignoreRevsFile .git-blame-ignore-revs
```

## Before opening a pull request

```bash
npm run lint          # 0 errors, and no more warnings than today
npm run format:check  # Prettier
npm test              # the whole suite, with a simulated backend
npm run build
```

- A change in behavior comes with a test that fails before it and passes after it.
- Do not change a test's expectation to make it pass.
- Tests use made-up data and never call a real backend.
- Never commit `.env`; document new variables in `.env.example`.
- If you touch a layout, read [docs/MOBILE.md](docs/MOBILE.md) first.

## Pull requests

1. Push the branch and open the pull request against `main`.
2. Say what changes, why, and how it was checked (number of tests, manual steps).
3. The `verificar` job must be green.
4. Merge with a **merge commit** (not squash or rebase), so the hashes in `.git-blame-ignore-revs` stay valid.
