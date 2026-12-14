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

## Scorecard

Not yet scored. Detection: fail (#358). Ownership: fail (#361, #362). Command: fail (#360, #365). Evidence: pending #361 and #362. Ranking: fail (#363). Stability and performance: pending #359 and #364. The repository is not pinned; the scorecard is recorded here after the fixes, against the same commit.
