# Python Product-Monorepo Validation Hunt: PostHog

This report records the product-monorepo hunt pass (#325) for the Python adapter. [`PostHog/posthog`](https://github.com/PostHog/posthog) was shallow-cloned at commit `91bf421c3992a75773e7b2a5194978f76b57fa22` (upstream commit of December 9, 2026) and audited with Repo Test Architect master `021e2d9` (1.5.0). `review --format json --limit 50` and `analyze --format json` were run from the repository root; no dependency installation, build, test or application code of PostHog was executed.

## Shape

PostHog is a Django application with a polyglot monorepo around it: 79,232 tracked files, about 32,300 Python files and 7,500 Python test files. The Python application lives at the repository root: `pyproject.toml` (`name = "posthog"`, no `[build-system]`, a uv workspace with members `tools/hogli`, `packages/owners-yaml` and `packages/personhog-proto`), `uv.lock`, `manage.py` and a root `pytest.ini` (`DJANGO_SETTINGS_MODULE = posthog.settings`, `pythonpath = . common …`, an `--ignore` list for separately run trees) that runs the tests of four importable top-level packages: `posthog/`, `ee/`, `common/` and `products/` (116 product directories, 15,823 Python sources and 5,726 test files). Tests sit in `test/` and `tests/` directories and also beside their modules (`posthog/llm/test_gateway_client.py`). The root also carries `package.json`, a pnpm workspace and turbo; most product directories have a `package.json` for their frontend; 86 Rust crates (83 under `rust/`) are separate projects; `services/stripe-mock`, `tools/change-prover`, `tools/hogli` and `rust/deltalite/python` are separate Python projects with their own `pyproject.toml`.

The candidate fits the role: an application rather than a library, many packages under one root, platform constraints (ClickHouse, Postgres, Kafka and Temporal for most tests), and team conventions.

## Results

| Measure | Value |
| --- | ---: |
| Detected project roots | 278 (JavaScript 177, Rust 86, Python 7, Go 5, Kotlin 3 by first matching adapter); 277 audited, 1 failed (the root) (`auditCoverage: partial`) |
| Python projects audited | 7 small projects; the repository root, two uv workspace members and `common/hogql_parser` are audited by the JavaScript adapter (#358) |
| Findings / candidates / plan items | 21,778 / 19,062 / 21,610 (whole scan, all adapters) |
| Verification commands | 85 distinct (72 `cargo test -p …` and one `cargo test`) |
| `review --format json --limit 50` | 211 s, 320 KB `repository-review/v1` |
| `analyze --format json` | 213 s, 197 MB `repository-analysis/v1` |
| Python adapter on the root, run directly | 36 s; `uv run python manage.py test` (high); 621 untested, 1,453 covered-but-risky, 18,812 skipped targets |

Timing is a single local observation, not a performance baseline; stability was not measured because the changes below are pending. Counts describe heuristic audit targets, not runtime coverage. Because the scan never runs the Python adapter on the root, the Python findings 3–6 below come from running the adapter on the root directly, with the scan's nested projects passed as `nestedProjects`.

## Findings

1. **Mixed-marker roots are audited by the first matching adapter only (#358, core).** `auditDetectedProjects` audits each root with `adapterIds[0]`, the first match in registry order. The repository root (`package.json` + `pyproject.toml`) goes to JavaScript, so the Django application is never audited by the Python adapter. `packages/owners-yaml` and `packages/personhog-proto`, pure Python uv members whose `package.json` only registers them with turbo, are audited as JavaScript and report no targets and `complete` coverage, with only a medium JavaScript `missing-test-framework` diagnostic ("add a test runner such as vitest") that misdescribes them; `common/hogql_parser` gets the same. `rust/hogql/parser` and `rust/deltalite/python` (`Cargo.toml` + maturin `pyproject.toml`) go to Python, so their Rust crates are never audited. The rule is undocumented, and the same shape is expected in the Rails, Laravel and Phoenix candidates.
2. **A regex literal that contains import syntax crashes the JavaScript audit (#359).** `.github/scripts/weekly-mcp-tool-health-report.mjs` contains `/^import (?:(\w+)|\{([^}]*)\}) from '\.\/([^']+)'/gm`; the import scanner takes `(?:(\w+)|\{([^` as an imported name and passes it unescaped to `new RegExp`, so the root fails with `SyntaxError`: it has no audit and is listed in `failedProjects`.
3. **`manage.py test` at high confidence where pytest-django runs the tests (#360, false command).** The adapter prefers Django's runner whenever `django.test` is imported and `manage.py` exists. PostHog runs `pytest` (pytest-django, `DJANGO_SETTINGS_MODULE` in `pytest.ini`, no `TEST_RUNNER` override); `manage.py test` would skip pytest-style tests, the 103 `conftest.py` files and the `pytest.ini` options.
4. **Application source scope stops at the package named by the project (#361).** `name = "posthog"` selects `posthog/` as the only source root; 16,889 files are skipped as outside the selected source roots, among them 16,147 in `products/` and 420 in `ee/`, although the project declares no `[build-system]` and runs their tests from the same configuration. The adapter also ignores `nestedProjects`, so a wider scope would count `common/hogql_parser` twice.
5. **Colocated `test_*.py` files are audited as sources (#362).** Without `python_files` in the pytest configuration, the adapter accepts `test_*.py` only inside a test directory, while pytest collects them anywhere. 134 colocated test files under `posthog/` are audited as sources (95 of them ranked untested) and never link to the module beside them (`posthog/personhog_client/test_converters.py` and `converters.py`).
6. **Django migrations crowd the untested list (#363, ranking).** 161 of the root's 621 untested candidates are `posthog/migrations/*.py` (223 counting other `migrations/` directories); the adapter ranks one, `0860_add_namedquery.py` (high-risk pure logic), first, tied on score with 18 non-migration candidates.
7. **An inherited ancestor `pytest.ini` yields `pytest` for a project with no tests (#365).** `rust/hogql/parser` has one helper script and no Python tests, inherits the root `pytest.ini`, and gets `testCommand: "pytest"` (medium); pytest would collect nothing and exit 5.
8. **JavaScript adapter performance (#364).** The JavaScript adapter takes 205 of the scan's 215 s (`frontend` 70 s, `services/mcp` 30 s, `nodejs` 18 s), and the full `analyze` artifact is 197 MB. This is outside the Python pass, but it makes repeated repository-scan timing samples of this repository impractical.

## What Held

All 278 roots were detected (0.4 s in a separate per-project timing run) and every adapter except the root's JavaScript audit completed. The seven small Python projects were profiled plausibly: `services/stripe-mock`, `tools/change-prover` and `tools/hogli` report `uv run pytest` at high confidence (their own `pyproject.toml` with pytest), and `common/ingestion/acceptance_tests` and `tools/infra-scripts/clitools` report `pytest` from their requirements. On the root, run directly, the adapter recognised pytest, pytest-asyncio, Hypothesis and unittest, the uv project, Django, FastAPI and Flask boundaries and package-local `test/` and `tests/` layouts, and linked tests across top-level packages (`posthog/personhog_client/converters.py` is credited from 48 test files in `posthog/`, `ee/` and `products/`). The bounded review stayed at 320 KB for 278 projects.

## Re-run After the Fixes

The re-run was done twice against the same PostHog commit. The first run, on master `26541c3` after #367 (#359), #368 (#360), #370 (#358), #373 (#361), #374 (#362), #375 (#363) and #376 (#365), produced the two follow-up findings below. The counts here come from the second run, on master `4e85069` after #379 (#377). `review --format json --limit 50` audited all 278 roots with `auditCoverage: complete`. A root that several adapters match is now audited by each adapter whose language has source files there, so the repository root appears as `.#javascript` and `.#python`, and the Rust roots with maturin bindings as `…#python` and `…#rust`.

The repository scan contains 11 Python projects. The root is audited with `uv run pytest` at high confidence (pytest-django evidence) across `posthog/`, `ee/`, `common/` and `products/`. It reports 1,957 untested, 9,204 covered-but-risky and 9,234 skipped targets. Among the skipped are 4,302 migrations, 1,462 generated modules, 3,102 low-value modules, 265 source-scope exclusions, 60 DTOs and 43 app-wiring modules. Colocated pytest modules are tests, and `rust/hogql/parser` and `common/hogql_parser` no longer get a test command. The follow-up findings of the first run were:

- **Generated modules ranked as untested (#377, fixed in #379).** Protobuf output (`*_pb2.py`, `*_pb2_grpc.py`) in the uv workspace member `packages/personhog-proto` reported 14 untested candidates, and the root reported four more. Generated modules are now skipped by name, or by a header that says the file is generated and must not be edited.
- **Django REST Framework router routes give no test-client evidence (#378, open enhancement).** About 46 of the 99 untested `posthog/api/` modules have a same-named API test that exercises them through `APIClient` against router-registered URLs. The bounded client evidence does not resolve those URLs, and some of these modules rank near the top. Client evidence is documented as limited to "direct static router/blueprint/URLconf wiring", so under the adapter's stated rules these candidates are not false claims of missing tests. They are a visible ranking cost. Sampled top-ranked candidates outside `posthog/api/` have no test that imports them.

#369 also stays open as an enhancement: it asks to withhold a command when proven runners conflict, a follow-up to #360 that PostHog does not exercise. Its `pytest.ini` sets `DJANGO_SETTINGS_MODULE`, `posthog/` and `ee/` set no `TEST_RUNNER`, and CI invokes `pytest`.

The whole scan, with all adapters, takes about five and a half minutes. Run directly on the root with the scan's nested projects, the Python adapter takes 86, 91 and 95 s (median 91 s). Most of the remainder is the JavaScript adapter (#364; `frontend` alone takes about 70 s), with the Rust and Go adapters taking seconds.

## Scorecard

Pinned as `python-posthog`, the Python adapter's `product-monorepo` corpus case, with a repository-scan measurement. The scan covers 11 Python projects, with 1,977 untested, 9,240 covered-but-risky and 9,254 skipped targets and 93,419 evidence relationships. There is no single test command, because the projects use `uv run pytest` and `pytest`. Three scans took 313,846, 340,927 and 334,928 ms (median 334,928 ms) and gave one canonical digest.

- Detection: pass (#358 fixed).
- Ownership: pass (#361 and #362 fixed).
- Command: pass (#360 and #365 fixed). `uv run pytest` runs the root's pytest-django configuration in the uv project, and the repository's CI invokes `pytest` directly. #369, which covers conflicting proven runners, stays open as an enhancement that PostHog does not exercise.
- Evidence: pass within the documented client-evidence boundary. The router-registered API modules are not false claims under the adapter's stated rules, and #378 stays open as an enhancement.
- Ranking: pass (#363 and #377 fixed).
- Stability: pass (three identical digests).
- Performance: pending. The scan median of 335 s is dominated by the JavaScript adapter (#364) and is recorded as a baseline, not as a pass.

From this pin on, the role is enforced for the Python adapter.
