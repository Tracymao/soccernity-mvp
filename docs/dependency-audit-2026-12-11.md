# Dependency audit before launch, 2026-12-11

Decision Log #900, register Section 441. Run on `main` at `15bdd38` (the audit that prompted this was on `24d5b7f2`; the counts matched). Tooling only: `package-lock.json` changed, no `package.json`, no source file.

## Counts

| | Packages | Critical | High | Moderate | Low | Distinct advisories |
|---|---|---|---|---|---|---|
| `npm audit`, before | 46 | 0 | 2 | 38 | 6 | 10 |
| `npm audit`, after | 45 | 0 | 1 | 38 | 6 | 9 |
| `npm audit --omit=dev`, before | 20 | 0 | 1 | 13 | 6 | 5 |
| `npm audit --omit=dev`, after | 20 | 0 | 1 | 13 | 6 | 5 |

`npm audit fix` (plain, no `--force`) fixed one package: `ws` 8.21.3 to 8.23.2, the copy under `jsdom` (tests only). It changed no `package.json` range and no major version. It also collapsed six nested copies of `ts-api-utils` 2.5.0 into one hoisted copy (same version).

## The production tree (`--omit=dev`)

20 packages, all under `apps/mobile` through `react-native@0.74.7`. None is under `services/api`, `apps/web`, `apps/admin` or `packages/shared` (checked with `npm ls --omit=dev --all` per workspace: 0 vulnerable packages in each). The 20: `react-native`, `@react-native/{babel-plugin-codegen,babel-preset,codegen,community-cli-plugin,dev-middleware,metro-babel-transformer}`, `@react-native-community/cli{,-doctor,-hermes,-platform-android,-platform-apple,-platform-ios}`, `@rnx-kit/chromium-edge-launcher`, `fast-xml-parser`, `glob`, `image-size` (high), `jscodeshift`, `rimraf`, `temp`.

## Remaining findings and why each is accepted

| Group | Packages | Severity | Why accepted |
|---|---|---|---|
| React Native toolchain | the 20 above | 1 high, 13 moderate, 6 low | Build-time and dev-server tooling (metro bundler, codegen, RN CLI) on a developer or CI machine. None runs inside the shipped app or in the API, web or admin runtime. `image-size` (high: DoS on JXL, HEIF and ICNS parsing) is reached only through `metro@0.80.12`, which pins `^1.0.2`; the fix needs 2.0.3 or later, so it cannot be taken without a React Native upgrade. The audit's "fix available" is a semver-major jump npm will not make. |
| Jest chain | `jest`, `@jest/*`, `babel-jest`, `jest-*`, `create-jest`, `babel-plugin-istanbul`, `test-exclude`, `ts-jest` | moderate | Test runner only (`services/api`, `apps/mobile`). Cause is `glob` and `minimatch` inside `test-exclude`. The audit's fix is `jest@25` and `ts-jest@25.5.1`, a downgrade from 29. |
| `@nestjs/cli`, `glob`, `minimatch` | `@nestjs/cli@11.0.24`, `glob` (dev copy), `minimatch` | moderate | Dev CLI for `nest build` and `nest start`, not in the API runtime. The audit's fix is `@nestjs/cli@12`, a major upgrade. |
| `@typescript-eslint` | `eslint-plugin`, `parser`, `type-utils`, `typescript-estree`, `utils` (8.72.1) | moderate | Linting only. Cause is a vulnerable `minimatch@10` under `typescript-estree`. **A fix exists inside our range** (`^8.72.0`; 8.75.0 depends on `minimatch@^11.0.1`), but plain `npm audit fix` did not apply it. Not taken here because it goes beyond plain `audit fix`. See the to-do. |

## The three suggested fixes we declined

- `jest@25.0.0`: a downgrade from `^29.0.0`. Out of scope and would break the suite.
- `ts-jest@25.5.1`: a downgrade from `^29.4.12`, tied to jest 25.
- `@nestjs/cli@12.0.15`: a major upgrade of the Nest build tooling. Needs its own change and a build check, which the testing rule forbids here.

## Checks run (no full suite)

`tsc --noEmit` passed in `services/api`, `apps/web` and `apps/admin` (the API one after `prisma generate`; without it the stub client gives 1,210 errors unrelated to this change). `eslint` passed in the same three. `apps/mobile` has no `tsconfig.json`, eslint config or lint script, so neither could run there. Targeted tests, one worker each: `services/api/src/clock/clock.spec.ts` (20 passed; loads the ts-jest and TypeScript toolchain), `apps/web/src/components/BackToTop/BackToTop.test.tsx` (29 passed; a real AppShell under jsdom with testing-library and react-router, so it exercises the jsdom and `ws` path), `apps/admin/src/components/search/AdminSearchBar.test.tsx` (9 passed; the same under admin's vitest config).

## Post-launch to-do

1. Upgrade `@nestjs/cli` to 12 (clears `glob` and `minimatch` in the API dev tree), with a `nest build` check.
2. Review `jest`, `glob` and `minimatch` when upstream moves (`test-exclude` is the root of the jest chain). Do not downgrade to jest 25.
3. Upgrade React Native (clears the 20 production-tree findings, including `image-size`).
4. Optional, small: lockfile-only bump of `@typescript-eslint/*` from 8.72.1 to 8.75.0 (in range) to clear the five linting findings, then re-run eslint.
