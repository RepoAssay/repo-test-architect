# Repo Test Architect 1.6.0

Status: **published December 15, 2026** on npm under `latest`, the Official MCP Registry, and [GitHub as a stable release](https://github.com/RepoAssay/repo-test-architect/releases/tag/v1.6.0). Release commit: `acf4af84f815d5c4bc011a3cd1f7d03fc5cbb83e` (PR #381). See the [publication ledger](distribution-metrics.md#minor-160-publication--2026-12-15) for verification details.

## Summary

A compatible minor release. It fixes the issues from the Python product-monorepo hunt on PostHog and pins PostHog as the Python adapter's product-monorepo corpus case.

A detected root that several adapters match is now audited by each adapter that owns it. Before, only the first match in registry order audited it, so a Django application with a root `package.json` was audited only as JavaScript.

The Python adapter changes in five ways:
- It prefers pytest when pytest-django runs a Django project.
- It treats a non-buildable application as the owner of all its top-level packages.
- It counts colocated pytest modules as tests.
- It skips database migrations and generated modules.
- It no longer suggests pytest for a project below an ancestor pytest configuration in which pytest would collect nothing.

The JavaScript adapter no longer crashes on an import scanner match that is not an identifier.

The 20 MCP tool names, the CLI commands and the artifact schemas are unchanged. The MCP tools that take a `repoRoot` and `projectRoot` gain one optional input, `adapterId`. Audit results change on affected repositories, as listed under [Compatibility Notes](#compatibility-notes).

## Why

The fourth product-monorepo hunt (#325) ran the 1.5.0 Python adapter on `PostHog/posthog`, a Django application at the root of a polyglot monorepo. The hunt filed #358–#365:
- a core issue (#358);
- a JavaScript crash (#359);
- five Python issues (#360–#363, #365);
- a JavaScript performance issue (#364), which stays open.

A re-run after the fixes filed #377 (generated modules, fixed) and #378 (Django REST Framework router routes give no test-client evidence), which stays open as an enhancement.

Without the core fix, the Python adapter never audited PostHog's application. With the 1.5.0 Python rules, the root would have been run with `manage.py test` and scoped to one of its four packages. Migrations would have crowded the top of its untested list.

## Core

- **Roots that several adapters match are audited by each adapter that owns it** (#358, PR #370). An adapter owns a root when the root holds at least one source file of the adapter's languages outside nested projects. JavaScript tooling configuration such as `eslint.config.mjs` does not count. If no matching adapter owns the root, the first match audits it, as before.
  - A root with several entries identifies each as `<projectRoot>#<adapterId>` in `projectAudits`, findings and plans. A root with one entry keeps its detected id.
  - `summary.auditedProjectCount` counts audit entries, so on such roots it can exceed `summary.projectCount`.
  - Single-project MCP tools that take `repoRoot` and `projectRoot` accept an optional `adapterId`. They require it on such a root, and without it reject the call with `invalid-arguments`, naming the adapters.

## JavaScript/TypeScript

- **No crash on non-identifier import names** (#359, PR #367). A regex literal that contains import syntax (for example `/^import (?:(\w+)|\{([^}]*)\}) from/`) produced a name that was compiled unescaped into a regular expression. The whole project audit then failed with `SyntaxError`. Names are now escaped.

## Python

- **pytest-django selects pytest** (#360, PR #368). A Django project gets `manage.py test` only when it shows no pytest-django evidence. That evidence is `DJANGO_SETTINGS_MODULE` in the pytest configuration (local or inherited), or an uncommented `pytest-django` dependency in the project's own dependency files.
- **Applications own every top-level package** (#361, PR #373). A project with `manage.py` or `uv.lock` and nothing buildable is an application. Nothing buildable means no `[build-system]`, no `setup.py` or `setup.cfg`, and no `[tool.uv] package = true`. An application owns all of its importable top-level packages instead of only the package named by the project. Test, fixture, vendored, script and documentation directories are excluded. Imports and routes across those packages count as evidence.
- **Colocated pytest modules are tests** (#362, PR #374). Under a pytest configuration without `testpaths` or `python_files`, modules named `test_*.py` or `*_test.py` that define a test are tests anywhere in the project. They are pytest evidence only, and do not add `unittest`.
- **Database migrations are skipped** (#363, PR #375). The adapter reads code with comments and strings masked. It skips files with kind `migration` when they are:
  - Django `Migration` classes in a `migrations/` directory;
  - module-level `operations` assignments in a `migrations/` directory (infi.clickhouse_orm and similar);
  - an Alembic `env.py` in a `migrations/` directory;
  - Alembic revisions below a `versions/` directory.
- **Inherited pytest configuration needs a test to collect** (#365, PR #376). An ancestor pytest configuration selects `pytest` only when pytest would collect a test in the project, or when the configuration reports a blocker of its own.
- **Generated modules are skipped** (#377, PR #379). The adapter skips files with kind `generated` when they are:
  - protocol buffer output (`*_pb2.py`, `*_pb2_grpc.py`);
  - modules whose leading header says "Generated by the protocol buffer compiler" or "@generated";
  - modules whose header has a line, starting a sentence, that states the file is generated, and that say anywhere in the header (that line included) that they must not be edited.

  "DO NOT EDIT" alone is not enough, and text after the header, such as a code generator's output template, does not count.

## Validation

- `PostHog/posthog` at `91bf421` is pinned as `python-posthog`, a repository-scan case (PR #380). It covers 11 Python projects, with 1,977 untested, 9,240 covered-but-risky and 9,254 skipped targets. Six scorecard areas pass. Performance is pending: the 335 s scan median is dominated by the JavaScript adapter (#364). The role is now required for the Python adapter.
- Re-measured observations: six cases were re-measured at their pinned commits. All six records dated from July 2026 and had drifted before 1.5.0. Measured with 1.5.0 on the same checkouts, the cases fall into two groups:
  - `python-django` (104 / 400 / 204 targets with 1.5.0, 101 / 400 / 207 with 1.6.0) and `python-fastapi-template-backend` (5 / 10 / 8, then 4 / 10 / 9) change in 1.6.0 only because migrations move to `skipped` (#375).
  - `javascript-playwright-mcp`, `javascript-cypress-terminal-report`, `javascript-hono-bun` and `python-asyncer` give the same output with 1.5.0 and 1.6.0.
- Recorded durations rose against the July records, while 1.5.0 and 1.6.0 time the same on the release machine:
  - `python-django` went from 2,129 to 3,388 ms. The July code takes 3,491 ms there with its original output, so this is the machine.
  - JavaScript cases slowed by about 2–2.5x between July and 1.5.0, as the July code shows on the same machine: `javascript-hono-bun` went from 400 to 743 ms (July code 380 ms), `javascript-playwright-mcp` from 5 to 14 ms (6 ms) and `javascript-cypress-terminal-report` from 21 to 56 ms (22 ms). This is tracked in #382.

## Dependencies

- `cross-spawn` 7.1.2 (PR #371), a transitive dependency of `@modelcontextprotocol/sdk`, for the advisories GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f.
- `@lezer/go` 1.0.3, `@lezer/javascript` 1.5.8 and `@lezer/python` 1.1.22 (PR #372).

## Compatibility Notes

- **Repository scans:** roots that markers of several adapters match, and that hold sources of more than one of those languages, gain an audit entry per owning adapter. Examples are a Django or Rails application with a root `package.json`, and a Rust crate with maturin Python bindings. Their ids change from `<projectRoot>` to `<projectRoot>#<adapterId>`. A root whose second marker only registers a package with a task runner keeps one entry and its id. Consumers that key on `projectId` should expect the suffixed form. Artifacts written by earlier versions remain valid.
- **Python:** the command, source scope, candidates and evidence change on the following projects:
  - Django projects tested with pytest-django: `pytest` instead of `manage.py test`.
  - Applications with several top-level packages: more sources and cross-package evidence.
  - Projects with colocated pytest modules: fewer candidates and more evidence.
  - Projects with migrations or generated code: those files move to `skipped`.
  - Projects below a repository pytest configuration that have no tests: the `pytest` command is withdrawn, with the usual missing-framework blocker.
- New skipped kinds for Python: `migration` and `generated`, with the signals `database-migration` and `generated-source`. No artifact field is removed or renamed. The MCP tool-definition golden snapshot gains the optional `adapterId` input. The other golden snapshots are unchanged.

## Installation And Upgrade

```sh
npx --yes repo-test-architect@1.6.0 doctor
npx --yes repo-test-architect@1.6.0 review .
```

Clients that pinned `1.5.0` must update their package argument to receive these changes.

## Verification

Every adapter and core fix has regression tests from its issue's fixture, plus the negatives found in review. Each pull request (#367, #368, #370, #371, #373, #374, #375, #376, #379, #380) passed the Linux `pr-gate`, the Windows portability check and an independent model review before merge; #370, #371 and #372 also passed the macOS Swift check. The reviews ran locally and are not recorded on GitHub. #372 is a Dependabot update merged on a green `pr-gate`. The release branch passed the full local release gate (1,861 tests) and strict distribution checks, and the release commit passed the [manually dispatched Linux, Windows and macOS release matrix](https://github.com/RepoAssay/repo-test-architect/actions/runs/49541137959). A clean install from the public npm registry passed on macOS.
