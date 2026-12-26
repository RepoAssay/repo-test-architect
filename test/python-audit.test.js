import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { auditPythonRepo } from "../src/adapters/python/audit.js";
import { classifyLegacyBlocker } from "../src/core/audit-diagnostics.js";
import { copyTrustFixture } from "./support/non-code-evidence.js";
import { testSymlinkOwnership, assertUniqueProjectOwnership } from "./support/ownership-evidence.js";

testSymlinkOwnership("python-pytest-service", auditPythonRepo, "pyproject.toml");

it("does not inherit pytest configuration through a symbolic link", { skip: process.platform === "win32" }, (t) => {
  const repositoryRoot = copyTrustFixture(t, "python-pytest-service");
  const external = copyTrustFixture(t, "python-pytest-service");
  const root = path.join(repositoryRoot, "child");
  fs.mkdirSync(root);
  fs.cpSync(path.join(external, "app"), path.join(root, "app"), { recursive: true });
  fs.writeFileSync(path.join(root, "pyproject.toml"), '[project]\nname = "child"\nversion = "1.0.0"\n');
  fs.writeFileSync(path.join(external, "pytest.ini"), "[pytest]\ntestpaths = child/checks\npython_files = check_*.py\n");
  fs.symlinkSync(path.join(external, "pytest.ini"), path.join(repositoryRoot, "pytest.ini"));
  // Remove the fixture's real parent pytest configuration so only the link could supply it.
  fs.unlinkSync(path.join(repositoryRoot, "pyproject.toml"));
  const audit = auditPythonRepo(root, { repositoryRoot });
  assert.ok(!audit.profile.setupSignals.includes("inherited pytest config"));
  assert.ok(!audit.profile.existingTestLocations.includes("configured pytest location"));
});
for (const marker of ["pyproject.toml", "requirements.txt"]) {
  it(`assigns nested Python ${marker} projects only to their own audit`, (t) => {
    const root = copyTrustFixture(t, "python-pytest-service");
    fs.mkdirSync(path.join(root, "app/child/app"), { recursive: true });
    fs.writeFileSync(path.join(root, "app/child", marker), marker === "pyproject.toml" ? '[project]\nname = "nested"\nversion = "1.0.0"\n' : "pytest\n");
    fs.writeFileSync(path.join(root, "app/child/app/foreign.py"), "def foreign(value):\n    if value < 0:\n        return 0\n    return value\n");
    assert.ok(!auditPythonRepo(root).recommended.some(target => target.path.includes("child/")));
    assertUniqueProjectOwnership(root, "app/child/app/foreign.py", "app/child", "app/foreign.py");
  });
}

const exampleRoot = path.resolve("examples/python-pytest-service");
const unittestRoot = path.resolve("examples/python-unittest-service");
const requirementsRoot = path.resolve("examples/python-requirements-pytest");
const packageLocalTestsRoot = path.resolve("examples/python-package-local-tests");
const setuptoolsRoot = path.resolve("examples/python-setuptools-pytest");
const uvRoot = path.resolve("examples/python-uv-pytest");
const poetryRoot = path.resolve("examples/python-poetry-pytest");
const noTestsRoot = path.resolve("examples/python-no-tests-yet");

describe("Python audit adapter", () => {
  it("reports five development-only phases without changing the audit artifact", () => {
    const timings = [];
    const baseline = auditPythonRepo(exampleRoot);
    const profiled = auditPythonRepo(exampleRoot, {
      onPhaseTiming: (timing) => timings.push(timing)
    });

    assert.deepEqual(profiled, baseline);
    assert.deepEqual(timings.map(({ adapterId, phase }) => `${adapterId}:${phase}`), [
      "python:traversal-and-text-read",
      "python:project-and-build-ownership",
      "python:source-discovery-and-index",
      "python:test-parsing-and-index",
      "python:evidence-classification-and-artifact"
    ]);
    assert.ok(timings.every(({ durationMs }) => Number.isFinite(durationMs) && durationMs >= 0));
    assert.equal(Object.hasOwn(profiled, "auditPhaseTimings"), false);
  });

  it("detects pyproject, pytest, FastAPI, and existing test conventions", () => {
    const audit = auditPythonRepo(exampleRoot);

    assert.equal(audit.schemaVersion, "audit/v1");
    assert.deepEqual(audit.profile.languages, ["python"]);
    assert.deepEqual(audit.profile.packageManagers, ["pyproject"]);
    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.deepEqual(audit.profile.architectures, ["fastapi", "service-layer"]);
    assert.equal(audit.profile.testCommand, "pytest");
    assert.equal(audit.profile.confidence, "high");
    assert.deepEqual(audit.profile.blockers, []);
    assert.ok(audit.profile.existingTestLocations.includes("tests"));
    assert.ok(audit.profile.detectedConventions.includes("tests/test_*.py"));
    assert.ok(audit.profile.setupSignals.includes("pyproject"));
    assert.ok(audit.profile.setupSignals.includes("pytest dependency"));
    assert.ok(audit.profile.setupSignals.includes("fastapi dependency"));
  });

  it("separates routes, services, covered parsers, DTOs, and app wiring", () => {
    const audit = auditPythonRepo(exampleRoot);

    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["user_service:service:unit", "users:http-route:integration"]
    );
    assert.deepEqual(
      audit.coveredButRisky.map((target) => target.name),
      ["parsers"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => `${target.name}:${target.kind}`),
      ["main:app-wiring", "models:dto"]
    );

    const route = audit.untestedCandidates.find((target) => target.name === "users");
    assert.deepEqual(route.signals, ["http-route", "status-handling"]);

    const service = audit.untestedCandidates.find((target) => target.name === "user_service");
    assert.ok(service.signals.includes("service-boundary"));
    assert.ok(service.signals.includes("async-or-concurrency"));
    assert.ok(service.signals.includes("external-boundary"));

    const parser = audit.coveredButRisky[0];
    assert.equal(parser.kind, "pure-logic");
    assert.deepEqual(parser.existingTestPaths, ["tests/test_parsers.py"]);
    assert.deepEqual(parser.existingTestEvidence, [{
      testPath: "tests/test_parsers.py",
      kind: "python-module-import",
      strength: "direct",
      usage: "asserted"
    }]);
    assert.ok(parser.signals.includes("matching-test"));
  });

  it("uses package-qualified imports without borrowing duplicate-basename coverage", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-import-owner-"));
    fs.mkdirSync(path.join(root, "src", "alpha"), { recursive: true });
    fs.mkdirSync(path.join(root, "src", "beta"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "src", "alpha", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "src", "beta", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_parser.py"),
      `from alpha.parser import parse

"""
from beta.parser import parse
"""

def test_alpha_parser():
    assert parse("2") == 2
`
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["src/alpha/parser.py"]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["src/beta/parser.py"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [{
      testPath: "tests/test_parser.py",
      kind: "python-module-import",
      strength: "direct",
      usage: "asserted"
    }]);
  });

  it("matches exact module imports when test and source filenames differ", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-import-name-"));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "price_parser.py"), "def parse_price(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_checkout_behavior.py"),
      `import checkout.price_parser as parser

def test_checkout_behavior():
    result = parser.parse_price("2")
    return result
`
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/price_parser.py"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [{
      testPath: "tests/test_checkout_behavior.py",
      kind: "python-module-import",
      strength: "direct",
      usage: "called"
    }]);
  });

  it("resolves exact relative imports inside the owning package", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-relative-import-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "src", "checkout", "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "src", "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "src", "checkout", "tests", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "src", "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "src", "checkout", "tax_parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "src", "checkout", "tests", "test_checkout_behavior.py"),
      `from ..parser import parse
from .. import tax_parser as taxes

def test_checkout_behavior():
    assert parse("2") == taxes.parse("2")
`
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(
      audit.coveredButRisky.map((target) => target.path),
      ["src/checkout/parser.py", "src/checkout/tax_parser.py"]
    );
    assert.deepEqual(
      audit.coveredButRisky.map((target) => target.existingTestEvidence),
      [
        [{
          testPath: "src/checkout/tests/test_checkout_behavior.py",
          kind: "python-module-import",
          strength: "direct",
          usage: "asserted"
        }],
        [{
          testPath: "src/checkout/tests/test_checkout_behavior.py",
          kind: "python-module-import",
          strength: "direct",
          usage: "asserted"
        }]
      ]
    );
  });

  it("resolves relative imports used by consumed pytest fixtures", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-relative-fixture-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "checkout", "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "tests", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "price_parser.py"), "def parse_price(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "checkout", "tests", "conftest.py"),
      `import pytest
from ..price_parser import parse_price

@pytest.fixture
def parsed_price():
    return parse_price("2")
`
    );
    fs.writeFileSync(
      path.join(root, "checkout", "tests", "test_checkout_behavior.py"),
      `def test_checkout_behavior(parsed_price):
    assert parsed_price == 2
`
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/price_parser.py"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [{
      testPath: "checkout/tests/test_checkout_behavior.py",
      kind: "python-pytest-fixture",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
  });

  it("keeps relative imports inside their exact source-layout owner", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-relative-owner-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "src", "alpha", "tests"), { recursive: true });
    fs.mkdirSync(path.join(root, "vendor", "alpha"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[tool.poetry]
name = "duplicate-layout"
packages = [
  { include = "alpha", from = "src" },
  { include = "alpha", from = "vendor" },
]

[tool.poetry.group.dev.dependencies]
pytest = "^8.0"
`
    );
    fs.writeFileSync(path.join(root, "src", "alpha", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "src", "alpha", "tests", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "src", "alpha", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "src", "alpha", "escape_parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "vendor", "alpha", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "vendor", "alpha", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "src", "alpha", "tests", "test_behavior.py"),
      "from ..parser import parse\n\ndef test_behavior():\n    assert parse('2') == 2\n"
    );
    fs.writeFileSync(
      path.join(root, "src", "alpha", "tests", "test_escape.py"),
      "from ...alpha.escape_parser import parse\n\ndef test_escape():\n    assert parse('2') == 2\n"
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["src/alpha/parser.py"]);
    assert.deepEqual(
      audit.untestedCandidates.map((target) => target.path),
      ["src/alpha/escape_parser.py", "vendor/alpha/parser.py"]
    );
  });

  it("credits one statically used same-owner source dependency", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-source-dependency-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "from .public import public as public\n");
    fs.writeFileSync(
      path.join(root, "checkout", "public.py"),
      `from __future__ import annotations
from typing import TYPE_CHECKING
from .service import calculate as calculate_service
from .unused import unused

if TYPE_CHECKING:
    from .typed import Typed

def public(value: Typed):
    if value:
        return calculate_service(value)
    return 0
`
    );
    fs.writeFileSync(
      path.join(root, "checkout", "service.py"),
      `from .deep import deep

def calculate(value):
    if value:
        return deep(value)
    return 0
`
    );
    fs.writeFileSync(path.join(root, "checkout", "deep.py"), "def deep(value):\n    if value:\n        return int(value)\n    return 0\n");
    fs.writeFileSync(path.join(root, "checkout", "unused.py"), "def unused(value):\n    if value:\n        return int(value)\n    return 0\n");
    fs.writeFileSync(path.join(root, "checkout", "typed.py"), "class Typed:\n    def valid(self, value):\n        return bool(value) if value else False\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_public_behavior.py"),
      "from checkout import public\n\ndef test_public_behavior():\n    assert public('2') == 2\n"
    );

    const audit = auditPythonRepo(root);
    const service = audit.coveredButRisky.find((target) => target.path === "checkout/service.py");

    assert.deepEqual(
      audit.coveredButRisky.map((target) => target.path),
      ["checkout/public.py", "checkout/service.py"]
    );
    assert.deepEqual(service.existingTestEvidence, [{
      testPath: "tests/test_public_behavior.py",
      kind: "bounded-dependency",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
    assert.deepEqual(
      audit.untestedCandidates.map((target) => target.path),
      ["checkout/deep.py", "checkout/typed.py", "checkout/unused.py"]
    );
  });

  it("propagates one source edge from a consumed pytest fixture", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-fixture-dependency-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(
      path.join(root, "checkout", "service.py"),
      "from .parser import parse\n\ndef calculate(value):\n    return parse(value)\n"
    );
    fs.writeFileSync(path.join(root, "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "tests", "conftest.py"),
      `import pytest
from checkout.service import calculate

@pytest.fixture
def calculated():
    return calculate("2")
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "test_checkout.py"),
      "def test_checkout(calculated):\n    assert calculated == 2\n"
    );

    const audit = auditPythonRepo(root);
    const parser = audit.coveredButRisky.find((target) => target.path === "checkout/parser.py");

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/parser.py", "checkout/service.py"]);
    assert.deepEqual(parser.existingTestEvidence, [{
      testPath: "tests/test_checkout.py",
      kind: "bounded-dependency",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
  });

  it("keeps source dependencies cycle-safe and inside the exact layout entry", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-source-owner-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "src", "alpha"), { recursive: true });
    fs.mkdirSync(path.join(root, "vendor", "alpha"), { recursive: true });
    fs.mkdirSync(path.join(root, "beta"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[tool.poetry]
name = "source-owners"
packages = [
  { include = "alpha", from = "src" },
  { include = "alpha", from = "vendor" },
  { include = "beta" },
]

[tool.poetry.group.dev.dependencies]
pytest = "^8.0"
`
    );
    fs.writeFileSync(path.join(root, "src", "alpha", "__init__.py"), "");
    fs.writeFileSync(
      path.join(root, "src", "alpha", "entry.py"),
      `import alpha.helper as helper
from beta.parser import parse as beta_parse

def run(value):
    if value:
        return helper.handle(value) + beta_parse(value)
    return 0
`
    );
    fs.writeFileSync(
      path.join(root, "src", "alpha", "helper.py"),
      "import alpha.entry as entry\n\ndef handle(value):\n    return int(value) if entry else 0\n"
    );
    fs.writeFileSync(path.join(root, "vendor", "alpha", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "vendor", "alpha", "helper.py"), "def handle(value):\n    if value:\n        return int(value)\n    return 0\n");
    fs.writeFileSync(path.join(root, "beta", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "beta", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_entry_behavior.py"),
      "from alpha.entry import run\n\ndef test_entry_behavior():\n    assert run('2') == 4\n"
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(
      audit.coveredButRisky.map((target) => target.path),
      ["src/alpha/entry.py", "src/alpha/helper.py"]
    );
    assert.deepEqual(
      audit.untestedCandidates.map((target) => target.path),
      ["beta/parser.py", "vendor/alpha/helper.py"]
    );
  });

  it("does not propagate from an imported but unused test entrypoint", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-unused-entrypoint-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(
      path.join(root, "checkout", "entry.py"),
      "from .helper import handle\n\ndef run(value):\n    if value:\n        return handle(value)\n    return 0\n"
    );
    fs.writeFileSync(path.join(root, "checkout", "helper.py"), "def handle(value):\n    if value:\n        return int(value)\n    return 0\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_behavior.py"),
      "from checkout.entry import run\n\ndef test_behavior():\n    assert True\n"
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/entry.py"]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["checkout/helper.py"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [{
      testPath: "tests/test_behavior.py",
      kind: "python-module-import",
      strength: "direct"
    }]);
  });

  it("matches a FastAPI TestClient request through exact app and router wiring", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-fastapi-client-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "app", "routes"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "fastapi\npytest\n");
    fs.writeFileSync(path.join(root, "app", "__init__.py"), "");
    fs.writeFileSync(
      path.join(root, "app", "main.py"),
      `from fastapi import FastAPI
from app.routes.users import router as users_router

app = FastAPI()
app.include_router(users_router, prefix="/v1")
`
    );
    fs.writeFileSync(
      path.join(root, "app", "routes", "users.py"),
      `from fastapi import APIRouter

router = APIRouter(prefix="/users")

@router.get("/{user_id}")
def get_user(user_id):
    if not user_id:
        return None
    return {"id": user_id}

@router.post("/{user_id}")
def update_user(user_id):
    if not user_id:
        return None
    return {"id": user_id}
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "test_users.py"),
      `from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_get_user():
    response = client.get("/v1/users/user-1?expanded=true")
    assert response.status_code == 200
`
    );

    const audit = auditPythonRepo(root);
    const route = audit.coveredButRisky.find((target) => target.path === "app/routes/users.py");

    assert.deepEqual(audit.untestedCandidates, []);
    assert.deepEqual(route.existingTestEvidence, [{
      testPath: "tests/test_users.py",
      kind: "python-test-client-route",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
  });

  it("preserves physical lines when masking continued strings in route functions", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-continued-string-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "app", "routes"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "fastapi\npytest\n");
    fs.writeFileSync(path.join(root, "app", "__init__.py"), "");
    fs.writeFileSync(
      path.join(root, "app", "main.py"),
      `from fastapi import FastAPI
from app.routes.status import router

app = FastAPI()
app.include_router(router)
`
    );
    fs.writeFileSync(
      path.join(root, "app", "routes", "status.py"),
      `from fastapi import APIRouter

router = APIRouter()

@router.get("/status")
def status():
    label = "ready\\
now"
    return {"label": label}
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "test_status.py"),
      `from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_status():
    response = client.get("/status")
    assert response.status_code == 200
`
    );

    const audit = auditPythonRepo(root);
    const route = audit.coveredButRisky.find((target) => target.path === "app/routes/status.py");

    assert.deepEqual(route.existingTestEvidence, [{
      testPath: "tests/test_status.py",
      kind: "python-test-client-route",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
  });

  it("matches a consumed Flask client fixture through a literal application factory", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-flask-client-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "webapp"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "flask\npytest\n");
    fs.writeFileSync(
      path.join(root, "webapp", "__init__.py"),
      `from flask import Flask
from .routes import bp

def create_app():
    app = Flask(__name__)
    app.register_blueprint(bp, url_prefix="/api")
    return app
`
    );
    fs.writeFileSync(
      path.join(root, "webapp", "routes.py"),
      `from flask import Blueprint, jsonify

bp = Blueprint("orders", __name__, url_prefix="/v1/orders")

@bp.route("/<int:order_id>", methods=["POST"])
def update_order(order_id):
    if not order_id:
        return jsonify(error="missing"), 400
    return jsonify(id=order_id)
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "conftest.py"),
      `import pytest
from webapp import create_app

@pytest.fixture
def client():
    return create_app().test_client()
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "test_orders.py"),
      `def test_update_order(client):
    response = client.post("/api/v1/orders/7")
    assert response.status_code == 200
`
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["webapp/routes.py"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [{
      testPath: "tests/test_orders.py",
      kind: "python-test-client-route",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
  });

  it("reuses lexical test-support facts across fixture and framework-client evidence", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-parsed-facts-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "app", "routes"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "fastapi\npytest\n");
    fs.writeFileSync(path.join(root, "app", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "app", "routes", "__init__.py"), "");
    fs.writeFileSync(
      path.join(root, "app", "main.py"),
      "from fastapi import FastAPI\nfrom .routes.items import router\n\napp = FastAPI()\napp.include_router(router)\n"
    );
    fs.writeFileSync(
      path.join(root, "app", "routes", "items.py"),
      "from fastapi import APIRouter\n\nrouter = APIRouter()\n\n@router.get('/items')\ndef list_items(limit=10):\n    if limit < 1:\n        return {'items': []}\n    return {'items': ['item']}\n"
    );
    fs.writeFileSync(path.join(root, "app", "service.py"), "def load_items():\n    return ['item']\n");
    fs.writeFileSync(path.join(root, "app", "decoy.py"), "def decoy(value):\n    if value:\n        return 'untested'\n    return 'still untested'\n");
    fs.writeFileSync(
      path.join(root, "tests", "conftest.py"),
      `import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.service import load_items

IGNORED_EXAMPLE = """
from app.decoy import decoy

@pytest.fixture
def phantom_client():
    return TestClient(app)
"""

@pytest.fixture
def client():
    return TestClient(app)

@pytest.fixture
def items():
    return load_items()
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "test_cached_consumers.py"),
      `def test_items(client, items):
    response = client.get("/items")
    assert response.status_code == 200
    assert items == ["item"]
`
    );

    const audit = auditPythonRepo(root);
    const route = audit.coveredButRisky.find((target) => target.path === "app/routes/items.py");
    const service = audit.coveredButRisky.find((target) => target.path === "app/service.py");

    assert.ok(route, JSON.stringify(audit, null, 2));
    assert.ok(service, JSON.stringify(audit, null, 2));
    assert.deepEqual(route.existingTestEvidence, [{
      testPath: "tests/test_cached_consumers.py",
      kind: "python-test-client-route",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
    assert.deepEqual(service.existingTestEvidence, [{
      testPath: "tests/test_cached_consumers.py",
      kind: "python-pytest-fixture",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
    assert.ok(audit.untestedCandidates.some((target) => target.path === "app/decoy.py"));
  });

  it("matches Django TestCase client requests through the configured root URLconf", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-django-client-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "shop"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "django\n");
    fs.writeFileSync(path.join(root, "manage.py"), "import os\nos.environ.setdefault('DJANGO_SETTINGS_MODULE', 'shop.settings')\n");
    fs.writeFileSync(path.join(root, "shop", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "shop", "settings.py"), "ROOT_URLCONF = \"shop.urls\"\n");
    fs.writeFileSync(
      path.join(root, "shop", "urls.py"),
      `from django.urls import path
from .views import order_status

urlpatterns = [
    path("orders/<int:order_id>/", order_status),
]
`
    );
    fs.writeFileSync(
      path.join(root, "shop", "views.py"),
      `from django.http import JsonResponse

def order_status(request, order_id):
    if not order_id:
        return JsonResponse({"error": "missing"}, status=400)
    return JsonResponse({"id": order_id})
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "test_orders.py"),
      `from django.test import TestCase

class OrderTests(TestCase):
    def test_order_status(self):
        response = self.client.get("/orders/7/")
        self.assertEqual(response.status_code, 200)
`
    );

    const audit = auditPythonRepo(root);
    const view = audit.coveredButRisky.find((target) => target.path === "shop/views.py");

    assert.deepEqual(view.existingTestEvidence, [{
      testPath: "tests/test_orders.py",
      kind: "python-test-client-route",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
  });

  it("does not turn app boot, wrong methods, dynamic requests, or duplicate roots into route evidence", (t) => {
    const roots = [];
    t.after(() => roots.forEach((root) => fs.rmSync(root, { recursive: true, force: true })));

    const wrongMethodRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-client-near-miss-"));
    roots.push(wrongMethodRoot);
    fs.mkdirSync(path.join(wrongMethodRoot, "app", "routes"), { recursive: true });
    fs.mkdirSync(path.join(wrongMethodRoot, "tests"), { recursive: true });
    fs.writeFileSync(path.join(wrongMethodRoot, "requirements.txt"), "fastapi\npytest\n");
    fs.writeFileSync(path.join(wrongMethodRoot, "app", "__init__.py"), "");
    fs.writeFileSync(
      path.join(wrongMethodRoot, "app", "main.py"),
      "from fastapi import FastAPI\nfrom .routes.orders import router\n\napp = FastAPI()\napp.include_router(router)\n"
    );
    fs.writeFileSync(
      path.join(wrongMethodRoot, "app", "routes", "orders.py"),
      "from fastapi import APIRouter\n\nrouter = APIRouter()\n\n@router.post('/orders')\ndef create_order():\n    return {'ok': True}\n"
    );
    fs.writeFileSync(
      path.join(wrongMethodRoot, "tests", "conftest.py"),
      "import pytest\nfrom fastapi.testclient import TestClient\nfrom app.main import app\n\n@pytest.fixture\ndef client():\n    return TestClient(app)\n"
    );
    fs.writeFileSync(
      path.join(wrongMethodRoot, "tests", "test_client_mismatch.py"),
      `def test_orders(client):
    path = "/orders"
    response = client.get("/orders")
    client.post(path)
    assert response.status_code == 405
`
    );

    const wrongMethodAudit = auditPythonRepo(wrongMethodRoot);
    assert.deepEqual(wrongMethodAudit.coveredButRisky, []);
    assert.deepEqual(wrongMethodAudit.untestedCandidates.map((target) => target.path), ["app/routes/orders.py"]);

    const duplicateRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-client-duplicate-root-"));
    roots.push(duplicateRoot);
    for (const owner of ["src", "vendor"]) {
      fs.mkdirSync(path.join(duplicateRoot, owner, "alpha", "routes"), { recursive: true });
      fs.writeFileSync(path.join(duplicateRoot, owner, "alpha", "__init__.py"), "");
      fs.writeFileSync(
        path.join(duplicateRoot, owner, "alpha", "app.py"),
        "from fastapi import FastAPI\nfrom .routes.status import router\n\napp = FastAPI()\napp.include_router(router)\n"
      );
      fs.writeFileSync(
        path.join(duplicateRoot, owner, "alpha", "routes", "status.py"),
        "from fastapi import APIRouter\n\nrouter = APIRouter()\n\n@router.get('/status')\ndef status():\n    return {'ok': True}\n"
      );
    }
    fs.mkdirSync(path.join(duplicateRoot, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(duplicateRoot, "pyproject.toml"),
      `[tool.poetry]
name = "duplicate-client-roots"
packages = [
  { include = "alpha", from = "src" },
  { include = "alpha", from = "vendor" },
]

[tool.poetry.group.dev.dependencies]
pytest = "^8.0"
fastapi = "^0.100"
`
    );
    fs.writeFileSync(
      path.join(duplicateRoot, "tests", "test_status.py"),
      "from fastapi.testclient import TestClient\nfrom alpha.app import app\n\nclient = TestClient(app)\n\ndef test_status():\n    assert client.get('/status').status_code == 200\n"
    );

    const duplicateAudit = auditPythonRepo(duplicateRoot);
    assert.deepEqual(duplicateAudit.coveredButRisky, []);
    assert.deepEqual(
      duplicateAudit.untestedCandidates.map((target) => target.path),
      ["src/alpha/routes/status.py", "vendor/alpha/routes/status.py"]
    );
  });

  it("tracks one-hop package re-exports without claiming a direct module import", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-reexport-"));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "from ._pricing import calculate as calculate\n");
    fs.writeFileSync(path.join(root, "checkout", "_pricing.py"), "def calculate(value):\n    return value if value > 0 else 0\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_checkout_behavior.py"),
      `from checkout import calculate as checkout_total

def test_checkout_behavior():
    assert checkout_total(2) == 2
`
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/_pricing.py"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [{
      testPath: "tests/test_checkout_behavior.py",
      kind: "python-package-reexport",
      strength: "referenced",
      usage: "asserted"
    }]);
  });

  it("tracks source reachability through consumed pytest fixture dependencies", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-fixtures-"));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "price_parser.py"), "def parse_price(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "tests", "conftest.py"),
      `import pytest
from checkout.price_parser import parse_price

@pytest.fixture
def parsed_price():
    return parse_price("2")

@pytest.fixture
def checkout_client(parsed_price):
    return {"price": parsed_price}
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "test_checkout.py"),
      `def test_checkout(checkout_client):
    assert checkout_client["price"] == 2
`
    );

    const audit = auditPythonRepo(root);

    assert.ok(audit.profile.detectedConventions.includes("pytest fixtures"));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/price_parser.py"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [{
      testPath: "tests/test_checkout.py",
      kind: "python-pytest-fixture",
      strength: "indirect",
      viaUsage: "asserted"
    }]);
  });

  it("detects async, parametrized, and Hypothesis pytest conventions", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-advanced-pytest-"));
    fs.mkdirSync(path.join(root, "rules"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[project]
name = "rules"
dependencies = ["pytest", "pytest-asyncio", "anyio", "hypothesis"]
`
    );
    fs.writeFileSync(path.join(root, "rules", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "rules", "validator.py"), "def validate(value):\n    return value > 0\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_validator.py"),
      `import pytest
from hypothesis import given, strategies as st
from rules.validator import validate

@pytest.mark.asyncio
@pytest.mark.parametrize("value", [1, 2])
async def test_valid_values(value):
    assert validate(value)

@pytest.mark.anyio
async def test_anyio_value():
    assert validate(1)

@given(st.integers(min_value=1))
def test_property(value):
    assert validate(value)
`
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.profile.testFrameworks, ["anyio", "hypothesis", "pytest", "pytest-asyncio"]);
    assert.ok(audit.profile.detectedConventions.includes("async tests"));
    assert.ok(audit.profile.detectedConventions.includes("pytest parametrization"));
    assert.ok(audit.profile.detectedConventions.includes("property-based tests"));
    assert.ok(audit.profile.setupSignals.includes("pytest async support"));
    assert.ok(audit.profile.setupSignals.includes("anyio test support"));
    assert.ok(audit.profile.setupSignals.includes("hypothesis dependency"));
  });

  it("detects Django view boundaries and tox test environments", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-django-tox-"));
    fs.mkdirSync(path.join(root, "shop"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "django\npytest\n");
    fs.writeFileSync(path.join(root, "tox.ini"), "[tox]\nenvlist = py\n[testenv]\ncommands = pytest\n");
    fs.writeFileSync(path.join(root, "shop", "__init__.py"), "");
    fs.writeFileSync(
      path.join(root, "shop", "views.py"),
      "from django.http import JsonResponse\n\ndef status(request):\n    return JsonResponse({'ok': True})\n"
    );
    fs.writeFileSync(path.join(root, "tests", "test_views.py"), "def test_placeholder():\n    assert True\n");

    const audit = auditPythonRepo(root);

    assert.ok(audit.profile.architectures.includes("django"));
    assert.equal(audit.profile.testCommand, "tox");
    assert.ok(audit.profile.setupSignals.includes("tox test environment"));
    const view = audit.coveredButRisky.find((target) => target.path === "shop/views.py");
    assert.equal(view.kind, "http-route");
    assert.ok(view.signals.includes("django-view"));
  });

  it("detects Django tests.py modules and manage.py test commands", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-django-manage-"));
    fs.mkdirSync(path.join(root, "shop"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "django\n");
    fs.writeFileSync(path.join(root, "manage.py"), "import os\nos.environ.setdefault('DJANGO_SETTINGS_MODULE', 'shop.settings')\n");
    fs.writeFileSync(path.join(root, "shop", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "shop", "views.py"), "from django.http import JsonResponse\n\ndef status(request):\n    return JsonResponse({'ok': True})\n");
    fs.writeFileSync(
      path.join(root, "shop", "tests.py"),
      "from django.test import SimpleTestCase\nfrom shop.views import status\n\nclass StatusTests(SimpleTestCase):\n    def test_status(self):\n        response = status(None)\n        self.assertEqual(response.status_code, 200)\n"
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.profile.testFrameworks, ["unittest"]);
    assert.equal(audit.profile.testCommand, "python manage.py test");
    assert.ok(audit.profile.detectedConventions.includes("tests.py"));
    assert.ok(audit.profile.existingTestLocations.includes("package tests.py"));
    assert.deepEqual(audit.coveredButRisky[0].existingTestPaths, ["shop/tests.py"]);
  });

  describe("Django projects run by pytest-django (#360)", () => {
    function writeDjangoProject(root, files) {
      fs.mkdirSync(path.join(root, "shop", "test"), { recursive: true });
      fs.writeFileSync(path.join(root, "manage.py"), "import os\nos.environ.setdefault('DJANGO_SETTINGS_MODULE', 'shop.settings')\n");
      fs.writeFileSync(path.join(root, "shop", "__init__.py"), "");
      fs.writeFileSync(path.join(root, "shop", "pricing.py"), "def total(items):\n    if not items:\n        raise ValueError('empty')\n    return sum(items)\n");
      fs.writeFileSync(
        path.join(root, "shop", "test", "test_pricing.py"),
        "from django.test import SimpleTestCase\nfrom shop.pricing import total\n\nclass PricingTests(SimpleTestCase):\n    def test_total(self):\n        self.assertEqual(total([1]), 1)\n"
      );
      for (const [name, content] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
        fs.writeFileSync(path.join(root, name), content);
      }
    }

    for (const [label, files, expected] of [
      ["DJANGO_SETTINGS_MODULE in pytest.ini", {
        "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"django\", \"pytest\"]\n",
        "pytest.ini": "[pytest]\nDJANGO_SETTINGS_MODULE = shop.settings\n",
        "uv.lock": ""
      }, "uv run pytest"],
      ["DJANGO_SETTINGS_MODULE in [tool.pytest.ini_options]", {
        "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"django\"]\n\n[tool.pytest.ini_options]\nDJANGO_SETTINGS_MODULE = \"shop.settings\"\n"
      }, "pytest"],
      ["a pytest-django dependency", { "requirements.txt": "django\npytest\npytest-django\n" }, "pytest"],
      ["plain pytest without pytest-django", { "requirements.txt": "django\npytest\n" }, "python manage.py test"],
      ["a commented-out pytest-django requirement", { "requirements.txt": "django\npytest\n# pytest-django (removed)\n" }, "python manage.py test"],
      ["pytest-django installed only by a nox session", {
        "requirements.txt": "django\npytest\n",
        "noxfile.py": "import nox\n\n@nox.session\ndef typecheck(session):\n    session.install('mypy', 'django-stubs', 'pytest-django')\n    session.run('mypy', 'shop')\n"
      }, "python manage.py test"],
      ["DJANGO_SETTINGS_MODULE outside the pytest section", {
        "requirements.txt": "django\npytest\n",
        "setup.cfg": "[tool:pytest]\naddopts = -q\n\n[django]\nDJANGO_SETTINGS_MODULE = shop.settings\n"
      }, "python manage.py test"],
      ["DJANGO_SETTINGS_MODULE in setup.cfg [tool:pytest] with Poetry", {
        "pyproject.toml": "[tool.poetry]\nname = \"shop\"\n\n[tool.poetry.dependencies]\ndjango = \"*\"\npytest = \"*\"\n",
        "poetry.lock": "",
        "setup.cfg": "[tool:pytest]\nDJANGO_SETTINGS_MODULE = shop.settings\n"
      }, "poetry run pytest"],
      // #369: pytest-django settings given through addopts.
      ["--ds=<module> in pytest.ini addopts", {
        "requirements.txt": "django\npytest\n",
        "pytest.ini": "[pytest]\naddopts = -q --ds=shop.settings\n"
      }, "pytest"],
      ["--ds <module> in a [tool.pytest.ini_options] addopts string", {
        "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"django\", \"pytest\"]\n\n[tool.pytest.ini_options]\naddopts = \"-q --ds shop.settings\"\n"
      }, "pytest"],
      ["--ds and its module as addopts list items", {
        "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"django\", \"pytest\"]\n\n[tool.pytest.ini_options]\naddopts = [\"--ds\", \"shop.settings\"]\n"
      }, "pytest"],
      ["--ds on an indented ini addopts continuation line", {
        "requirements.txt": "django\npytest\n",
        "pytest.ini": "[pytest]\naddopts = -q\n    --ds=shop.settings\n"
      }, "pytest"],
      ["--ds next to a quoted ini addopts argument", {
        "requirements.txt": "django\npytest\n",
        "pytest.ini": "[pytest]\naddopts = -m \"not slow\" --ds=shop.settings\n"
      }, "pytest"],
      ["a quoted --ds module in ini addopts", {
        "requirements.txt": "django\npytest\n",
        "setup.cfg": "[tool:pytest]\naddopts = --ds=\"shop.settings\"\n"
      }, "pytest"],
      ["--ds look-alike options in addopts", {
        "requirements.txt": "django\npytest\n",
        "pytest.ini": "[pytest]\naddopts = --dsn=shop.settings --ds-foo=shop.settings --dc=Dev\n"
      }, "python manage.py test"],
      ["a commented-out --ds in addopts", {
        "requirements.txt": "django\npytest\n",
        "pytest.ini": "[pytest]\naddopts = -q  # --ds=shop.settings\n"
      }, "python manage.py test"],
      ["--ds without a module", {
        "requirements.txt": "django\npytest\n",
        "pytest.ini": "[pytest]\naddopts = -q --ds\n"
      }, "python manage.py test"],
      ["--ds in addopts outside the pytest section", {
        "requirements.txt": "django\npytest\n",
        "setup.cfg": "[tool:pytest]\naddopts = -q\n\n[flake8]\naddopts = --ds=shop.settings\n"
      }, "python manage.py test"],
      // #369: a TEST_RUNNER that agrees with pytest-django, or is not a literal in a settings module.
      ["pytest-django with a pytest TEST_RUNNER", {
        "requirements.txt": "django\npytest\npytest-django\n",
        "shop/settings.py": "TEST_RUNNER = \"shop.runner.PytestTestRunner\"\n"
      }, "pytest"],
      ["pytest-django with a commented-out TEST_RUNNER", {
        "requirements.txt": "django\npytest\npytest-django\n",
        "shop/settings.py": "# TEST_RUNNER = \"shop.runner.CustomRunner\"\n"
      }, "pytest"],
      ["pytest-django with a computed TEST_RUNNER", {
        "requirements.txt": "django\npytest\npytest-django\n",
        "shop/settings.py": "import os\nTEST_RUNNER = os.environ.get(\"TEST_RUNNER\", \"shop.runner.CustomRunner\")\n"
      }, "pytest"],
      ["pytest-django with TEST_RUNNER outside a settings module", {
        "requirements.txt": "django\npytest\npytest-django\n",
        "shop/conf.py": "TEST_RUNNER = \"shop.runner.CustomRunner\"\n"
      }, "pytest"],
      ["pytest-django with TEST_RUNNER only in fixture, vendored and virtualenv settings", {
        "requirements.txt": "django\npytest\npytest-django\n",
        "tests/fixtures/proj/settings.py": "TEST_RUNNER = \"proj.runner.CustomRunner\"\n",
        "vendor/lib/settings.py": "TEST_RUNNER = \"lib.runner.CustomRunner\"\n",
        "venv/lib/python3.12/site-packages/pkg/settings.py": "TEST_RUNNER = \"pkg.runner.CustomRunner\"\n"
      }, "pytest"],
      ["a custom TEST_RUNNER without pytest-django", {
        "requirements.txt": "django\npytest\n",
        "shop/settings.py": "TEST_RUNNER = \"shop.runner.CustomRunner\"\n"
      }, "python manage.py test"]
    ]) {
      it(`selects ${expected} for ${label}`, (t) => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-pytest-django-"));
        t.after(() => fs.rmSync(root, { recursive: true, force: true }));
        writeDjangoProject(root, files);

        const audit = auditPythonRepo(root);

        assert.ok(audit.profile.testFrameworks.includes("unittest"));
        assert.equal(audit.profile.testCommand, expected);
      });
    }

    for (const [label, files, runners] of [
      ["a pytest-django dependency and a custom TEST_RUNNER in settings.py", {
        "requirements.txt": "django\npytest\npytest-django\n",
        "shop/settings.py": "TEST_RUNNER = 'shop.runner.CustomRunner'  # parallel runner\n"
      }, "pytest (pytest-django), python manage.py test (TEST_RUNNER = shop.runner.CustomRunner)"],
      ["--ds in addopts and Django's DiscoverRunner in a settings package", {
        "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"django\", \"pytest\"]\n\n[tool.pytest.ini_options]\naddopts = \"--ds=shop.settings.base\"\n",
        "uv.lock": "",
        "shop/settings/__init__.py": "",
        "shop/settings/base.py": "TEST_RUNNER = \"django.test.runner.DiscoverRunner\"\n"
      }, "uv run pytest (pytest-django), uv run python manage.py test (TEST_RUNNER = django.test.runner.DiscoverRunner)"],
      ["an annotated TEST_RUNNER and --ds on an ini continuation line", {
        "requirements.txt": "django\npytest\n",
        "pytest.ini": "[pytest]\naddopts = -q\n    --ds=shop.settings\n",
        "shop/settings.py": "TEST_RUNNER: str = \"shop.runner.CustomRunner\"\n"
      }, "pytest (pytest-django), python manage.py test (TEST_RUNNER = shop.runner.CustomRunner)"]
    ]) {
      it(`withholds the command for ${label} (#369)`, (t) => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-django-runner-conflict-"));
        t.after(() => fs.rmSync(root, { recursive: true, force: true }));
        writeDjangoProject(root, files);

        const audit = auditPythonRepo(root);

        assert.equal(audit.profile.testCommand, undefined);
        const blocker = `Multiple runnable Python test commands detected from project markers: ${runners}.`;
        assert.ok(audit.profile.blockers.includes(blocker), JSON.stringify(audit.profile.blockers));
        assert.deepEqual(classifyLegacyBlocker(blocker), { code: "competing-test-commands", scope: "command", severity: "medium" });
      });
    }

    it("withholds the command when Django test cases come from a django.test submodule (#369)", (t) => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-django-testcases-"));
      t.after(() => fs.rmSync(root, { recursive: true, force: true }));
      writeDjangoProject(root, {
        "requirements.txt": "django\npytest\npytest-django\n",
        "shop/settings.py": "TEST_RUNNER = \"shop.runner.CustomRunner\"\n",
        "shop/test/test_pricing.py": "from django.test.testcases import TestCase\nfrom shop.pricing import total\n\nclass PricingTests(TestCase):\n    def test_total(self):\n        self.assertEqual(total([1]), 1)\n"
      });

      const audit = auditPythonRepo(root);

      assert.ok(audit.profile.testFrameworks.includes("unittest"));
      assert.equal(audit.profile.testCommand, undefined);
    });

    it("counts SeleniumTestCase from django.test.selenium as Django test cases (#369)", (t) => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-django-selenium-"));
      t.after(() => fs.rmSync(root, { recursive: true, force: true }));
      writeDjangoProject(root, {
        "requirements.txt": "django\npytest\npytest-django\n",
        "shop/settings.py": "TEST_RUNNER = \"shop.runner.CustomRunner\"\n",
        "shop/test/test_pricing.py": "from django.test.selenium import SeleniumTestCase\nfrom shop.pricing import total\n\nclass PricingTests(SeleniumTestCase):\n    def test_total(self):\n        self.assertEqual(total([1]), 1)\n"
      });

      const audit = auditPythonRepo(root);

      assert.ok(audit.profile.testFrameworks.includes("unittest"));
      assert.equal(audit.profile.testCommand, undefined);
    });

    it("does not treat django.test helper or look-alike modules as unittest evidence (#369)", (t) => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-django-test-lookalike-"));
      t.after(() => fs.rmSync(root, { recursive: true, force: true }));
      writeDjangoProject(root, {
        "requirements.txt": "django\npytest\npytest-django\n",
        "shop/settings.py": "TEST_RUNNER = \"shop.runner.CustomRunner\"\n",
        "shop/test/test_pricing.py": "from django.test_utils_extra import helper\nfrom django.test.utils import override_settings\nfrom shop.pricing import total\n\n@override_settings(DEBUG=True)\ndef test_total():\n    assert total([1]) == helper(1)\n"
      });

      const audit = auditPythonRepo(root);

      assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
      assert.equal(audit.profile.testCommand, "pytest");
    });

    it("does not read an equally indented sibling setting into addopts (#369)", (t) => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-addopts-sibling-"));
      t.after(() => fs.rmSync(root, { recursive: true, force: true }));
      writeDjangoProject(root, {
        "requirements.txt": "django\npytest\n",
        "setup.cfg": "[tool:pytest]\n  addopts = -q\n  markers = settings: run with --ds=shop.settings\n",
        "pytest.ini": "[pytest]\n  addopts =\n  markers = settings: run with --ds=shop.settings\n"
      });

      assert.equal(auditPythonRepo(root).profile.testCommand, "python manage.py test");
    });

    it("keeps pytest when a custom TEST_RUNNER has no unittest-style tests to run (#369)", (t) => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-django-pytest-only-"));
      t.after(() => fs.rmSync(root, { recursive: true, force: true }));
      writeDjangoProject(root, {
        "requirements.txt": "django\npytest\npytest-django\n",
        "shop/settings.py": "TEST_RUNNER = \"shop.runner.CustomRunner\"\n",
        "shop/test/test_pricing.py": "import pytest\nfrom shop.pricing import total\n\ndef test_total():\n    assert total([1]) == 1\n"
      });

      const audit = auditPythonRepo(root);

      assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
      assert.equal(audit.profile.testCommand, "pytest");
      assert.ok(!audit.profile.blockers.some((blocker) => blocker.startsWith("Multiple runnable Python test commands")));
    });
  });

  it("detects Flask route boundaries, nox sessions, and branch coverage configuration", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-flask-nox-"));
    fs.mkdirSync(path.join(root, "webapp"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "pyproject.toml"), "[project]\nname = \"webapp\"\ndependencies = [\"flask\", \"pytest\"]\n");
    fs.writeFileSync(path.join(root, ".coveragerc"), "[run]\nbranch = true\n[report]\nfail_under = 85\n");
    fs.writeFileSync(
      path.join(root, "noxfile.py"),
      `import nox

@nox.session
def build(session):
    session.run("python", "scripts/build.py")

@nox.session(name="tests")
def verification(session):
    session.run("pytest", "tests")
`
    );
    fs.writeFileSync(path.join(root, "webapp", "__init__.py"), "");
    fs.writeFileSync(
      path.join(root, "webapp", "routes.py"),
      "from flask import Blueprint, jsonify\n\nbp = Blueprint('api', __name__)\n\n@bp.get('/status')\ndef status():\n    return jsonify(ok=True)\n"
    );
    fs.writeFileSync(path.join(root, "tests", "test_routes.py"), "def test_placeholder():\n    assert True\n");

    const audit = auditPythonRepo(root);

    assert.ok(audit.profile.architectures.includes("flask"));
    assert.equal(audit.profile.testCommand, "nox -s tests");
    assert.ok(audit.profile.setupSignals.includes("nox test session"));
    assert.ok(audit.profile.setupSignals.includes("coverage config"));
    assert.ok(audit.profile.setupSignals.includes("branch coverage"));
    assert.ok(audit.profile.detectedConventions.includes("coverage configured"));
    assert.ok(audit.profile.detectedConventions.includes("branch coverage"));
    const route = audit.coveredButRisky.find((target) => target.path === "webapp/routes.py");
    assert.equal(route.kind, "http-route");
    assert.ok(route.signals.includes("flask-route"));
  });

  it("does not select tox or nox from dependencies and unrelated Python sessions alone", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-environment-guard-"));
    fs.mkdirSync(path.join(root, "rules"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "tox.ini"), "[tox]\nenvlist = py\n[testenv]\ndeps = pytest\ncommands = python -m compileall rules\n");
    fs.writeFileSync(
      path.join(root, "noxfile.py"),
      "import nox\n\n@nox.session\ndef build(session):\n    \"\"\"session.run(\"pytest\") is only an example.\"\"\"\n    # session.run(\"pytest\")\n    session.run(\"python\", \"scripts/build.py\")\n\ndef helper(session):\n    session.run(\"pytest\")\n"
    );
    fs.writeFileSync(path.join(root, "rules", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "rules", "validator.py"), "def validate(value):\n    return value > 0\n");
    fs.writeFileSync(path.join(root, "tests", "test_validator.py"), "from rules.validator import validate\n\ndef test_value():\n    assert validate(1)\n");

    const audit = auditPythonRepo(root);

    assert.equal(audit.profile.testCommand, "pytest");
    assert.ok(!audit.profile.setupSignals.includes("tox test environment"));
    assert.ok(!audit.profile.setupSignals.includes("nox test session"));
  });

  it("blocks competing tox and nox test commands", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-runner-ambiguity-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "tox.ini"), "[tox]\nenvlist = py\n[testenv]\ncommands = pytest\n");
    fs.writeFileSync(
      path.join(root, "noxfile.py"),
      "import nox\n\n@nox.session\ndef tests(session):\n    session.run(\"pytest\", \"tests\")\n"
    );
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_parser.py"),
      "from checkout.parser import parse\n\ndef test_parse():\n    assert parse('2') == 2\n"
    );

    const audit = auditPythonRepo(root);

    assert.equal(audit.profile.testCommand, undefined);
    assert.equal(audit.profile.confidence, "medium");
    assert.deepEqual(audit.profile.blockers, [
      "Multiple runnable Python test commands detected from project markers: tox, nox -s tests."
    ]);
    assert.ok(audit.profile.setupSignals.includes("tox test environment"));
    assert.ok(audit.profile.setupSignals.includes("nox test session"));
    assert.ok(!audit.profile.blockers.includes("No runnable Python test command detected from project markers."));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/parser.py"]);
  });

  it("blocks multiple proven nox test sessions", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-nox-ambiguity-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(
      path.join(root, "noxfile.py"),
      `import nox
from nox import session

@session
def ignored_alias(current):
    current.run("pytest")

@nox.session
def unit(session):
    session.run("pytest", "tests/unit")

@nox.session
async def integration(session):
    session.run("python", "-m", "unittest", "tests.integration")
`
    );
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "tests", "test_parser.py"), "def test_placeholder():\n    assert True\n");

    const audit = auditPythonRepo(root);

    assert.equal(audit.profile.testCommand, undefined);
    assert.deepEqual(audit.profile.blockers, [
      "Multiple runnable Python test commands detected from project markers: nox -s unit, nox -s integration."
    ]);
    assert.ok(audit.profile.setupSignals.includes("nox test session"));
  });

  it("can limit candidates to changed source files while keeping repo profile", () => {
    const audit = auditPythonRepo(exampleRoot, {
      changedPaths: ["app/services/user_service.py"]
    });

    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.deepEqual(
      audit.untestedCandidates.map((target) => target.name),
      ["user_service"]
    );
    assert.deepEqual(audit.coveredButRisky, []);
    assert.deepEqual(audit.skipped, []);
  });

  it("normalizes Windows-style changed source paths", () => {
    const audit = auditPythonRepo(exampleRoot, {
      changedPaths: ["app\\services\\user_service.py"]
    });

    assert.deepEqual(
      audit.untestedCandidates.map((target) => target.name),
      ["user_service"]
    );
  });

  it("ignores changed test files for source target selection", () => {
    const audit = auditPythonRepo(exampleRoot, {
      changedPaths: ["tests/test_parsers.py"]
    });

    assert.deepEqual(audit.untestedCandidates, []);
    assert.deepEqual(audit.coveredButRisky, []);
    assert.deepEqual(audit.skipped, []);
    assert.deepEqual(audit.recommended, []);
  });

  it("reports blockers while still finding candidates when no Python tests exist yet", () => {
    const audit = auditPythonRepo(noTestsRoot);

    assert.deepEqual(audit.profile.languages, ["python"]);
    assert.deepEqual(audit.profile.packageManagers, ["pyproject"]);
    assert.deepEqual(audit.profile.testFrameworks, []);
    assert.equal(audit.profile.testCommand, undefined);
    assert.equal(audit.profile.confidence, "low");
    assert.ok(audit.profile.blockers.includes("No supported Python test framework detected."));
    assert.ok(audit.profile.blockers.includes("No runnable Python test command detected from project markers."));
    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["billing_parser:pure-logic:unit", "payment_service:service:unit"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => `${target.name}:${target.kind}`),
      ["payment_response:dto"]
    );
  });

  it("detects unittest conventions and keeps covered parser evidence", () => {
    const audit = auditPythonRepo(unittestRoot);

    assert.deepEqual(audit.profile.packageManagers, ["pyproject"]);
    assert.deepEqual(audit.profile.testFrameworks, ["unittest"]);
    assert.equal(audit.profile.testCommand, 'python -m unittest discover -s tests -p "*_test.py"');
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.detectedConventions.includes("*_test.py"));
    assert.deepEqual(
      audit.coveredButRisky.map((target) => `${target.name}:${target.kind}:${target.existingTestPaths.join(",")}`),
      ["inventory_parser:pure-logic:tests/inventory_parser_test.py"]
    );
    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["inventory_service:service:unit"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => `${target.name}:${target.kind}`),
      ["inventory_response:dto"]
    );
  });

  it("detects requirements-based pytest projects", () => {
    const audit = auditPythonRepo(requirementsRoot);

    assert.deepEqual(audit.profile.packageManagers, ["pip"]);
    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.equal(audit.profile.testCommand, "pytest");
    assert.equal(audit.profile.confidence, "medium");
    assert.ok(audit.profile.setupSignals.includes("requirements"));
    assert.ok(audit.profile.setupSignals.includes("pytest dependency"));
    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["shipping_client:service:unit", "shipping_mapper:pure-logic:unit"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => `${target.name}:${target.kind}`),
      ["shipping_response:dto"]
    );
  });

  it("detects package-local pytest conventions and matching tests", () => {
    const audit = auditPythonRepo(packageLocalTestsRoot);

    assert.deepEqual(audit.profile.packageManagers, ["pyproject"]);
    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.equal(audit.profile.testCommand, "pytest");
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.existingTestLocations.includes("package-local tests"));
    assert.ok(audit.profile.detectedConventions.includes("package-local tests/test_*.py"));
    assert.deepEqual(
      audit.coveredButRisky.map((target) => `${target.name}:${target.kind}:${target.existingTestPaths.join(",")}`),
      ["calculator:pure-logic:src/checkout/tests/test_calculator.py"]
    );
    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["discount_service:service:unit"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => `${target.name}:${target.kind}`),
      ["checkout_response:dto"]
    );
  });

  it("detects setuptools pytest projects", () => {
    const audit = auditPythonRepo(setuptoolsRoot);

    assert.deepEqual(audit.profile.packageManagers, ["setuptools"]);
    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.equal(audit.profile.testCommand, "pytest");
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.existingTestLocations.includes("tests"));
    assert.ok(audit.profile.detectedConventions.includes("tests/test_*.py"));
    assert.ok(audit.profile.setupSignals.includes("pytest dependency"));
    assert.deepEqual(
      audit.coveredButRisky.map((target) => `${target.name}:${target.kind}:${target.existingTestPaths.join(",")}`),
      ["order_validator:pure-logic:tests/test_order_validator.py"]
    );
    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["order_repository:service:unit"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => `${target.name}:${target.kind}`),
      ["order_response:dto"]
    );
  });

  it("prefers uv pytest commands when uv project markers exist", () => {
    const audit = auditPythonRepo(uvRoot);

    assert.deepEqual(audit.profile.packageManagers, ["pyproject", "uv"]);
    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.equal(audit.profile.testCommand, "uv run pytest");
    assert.ok(audit.profile.setupSignals.includes("uv project"));
    assert.ok(audit.profile.setupSignals.includes("pytest dependency"));
    assert.deepEqual(
      audit.coveredButRisky.map((target) => `${target.name}:${target.kind}:${target.existingTestPaths.join(",")}`),
      ["calculator:pure-logic:tests/test_calculator.py"]
    );
    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["payment_service:service:unit"]
    );
  });

  it("prefers Poetry pytest commands when Poetry project markers exist", () => {
    const audit = auditPythonRepo(poetryRoot);

    assert.deepEqual(audit.profile.packageManagers, ["poetry", "pyproject"]);
    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.equal(audit.profile.testCommand, "poetry run pytest");
    assert.ok(audit.profile.setupSignals.includes("poetry project"));
    assert.deepEqual(
      audit.coveredButRisky.map((target) => `${target.name}:${target.kind}:${target.existingTestPaths.join(",")}`),
      ["discounts:pure-logic:tests/test_discounts.py"]
    );
    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["order_service:service:unit"]
    );
  });

  it("prefers Hatch test commands when Hatch project markers exist", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-hatch-"));
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[project]
name = "python-hatch-pytest"
dependencies = ["pytest"]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[tool.hatch.envs.default]
dependencies = ["pytest"]
`
    );
    fs.writeFileSync(
      path.join(root, "src", "rules.py"),
      `def is_valid(value):
    return value > 0
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "test_rules.py"),
      `from src.rules import is_valid


def test_is_valid():
    assert is_valid(1)
`
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.profile.packageManagers, ["hatch", "pyproject"]);
    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.equal(audit.profile.testCommand, "hatch test");
    assert.ok(audit.profile.setupSignals.includes("hatch project"));
  });

  it("does not mistake a Hatchling build backend for a Hatch test environment", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-hatchling-"));
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[project]
name = "python-hatchling-pytest"
dependencies = ["pytest"]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"
`
    );
    fs.writeFileSync(
      path.join(root, "src", "rules.py"),
      `def is_valid(value):
    return value > 0
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "conftest.py"),
      `def pytest_configure(config):
    if config:
        return None
`
    );
    fs.writeFileSync(
      path.join(root, "tests", "helpers.py"),
      `def build_value(value):
    if value:
        return value
`
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.profile.packageManagers, ["pyproject"]);
    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.equal(audit.profile.testCommand, "pytest");
    assert.ok(!audit.profile.setupSignals.includes("hatch project"));
    assert.ok(![...audit.recommended, ...audit.skipped].some((target) => target.path.startsWith("tests/")));
  });

  it("keeps documentation and scripts outside an inferred declared package root", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-package-root-"));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "support"), { recursive: true });
    fs.mkdirSync(path.join(root, "docs_src"), { recursive: true });
    fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[project]
name = "checkout"
dependencies = ["pytest"]
`
    );
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "price_parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "support", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "support", "branching.py"), "def choose(value):\n    return value if value else None\n");
    fs.writeFileSync(path.join(root, "docs_src", "tutorial.py"), "def render(value):\n    return value if value else None\n");
    fs.writeFileSync(path.join(root, "scripts", "release.py"), "def release(value):\n    return value if value else None\n");

    const audit = auditPythonRepo(root);
    const auditedPaths = [...audit.recommended, ...audit.skipped].map((target) => target.path);

    assert.ok(auditedPaths.includes("checkout/price_parser.py"));
    assert.ok(!audit.recommended.some((target) => target.path === "support/branching.py"));
    assert.equal(audit.skipped.find((target) => target.path === "support/branching.py")?.kind, "source-scope-exclusion");
    assert.ok(!audit.recommended.some((target) => target.path === "docs_src/tutorial.py"));
    assert.equal(audit.skipped.find((target) => target.path === "docs_src/tutorial.py")?.kind, "source-scope-exclusion");
    assert.ok(!audit.recommended.some((target) => target.path === "scripts/release.py"));
    assert.equal(audit.skipped.find((target) => target.path === "scripts/release.py")?.kind, "source-scope-exclusion");
  });

  it("prefers a conventional src root over repository tooling", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-src-root-"));
    fs.mkdirSync(path.join(root, "src", "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "meta"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, "src", "checkout", "price_parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "meta", "build.py"), "def build(value):\n    return value if value else None\n");

    const audit = auditPythonRepo(root);
    const auditedPaths = [...audit.recommended, ...audit.skipped].map((target) => target.path);

    assert.ok(auditedPaths.includes("src/checkout/price_parser.py"));
    assert.ok(!audit.recommended.some((target) => target.path === "meta/build.py"));
    assert.equal(audit.skipped.find((target) => target.path === "meta/build.py")?.kind, "source-scope-exclusion");
  });

  it("keeps explicit multi-package ownership aligned with custom pytest discovery", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-multi-package-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "alpha"), { recursive: true });
    fs.mkdirSync(path.join(root, "beta"), { recursive: true });
    fs.mkdirSync(path.join(root, "quality"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.mkdirSync(path.join(root, "tools"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[project]
name = "multi-package"
dependencies = ["pytest"]

[tool.setuptools]
packages = ["alpha", "beta"]

[tool.pytest.ini_options]
testpaths = ["quality"]
python_files = ["check_*.py"]
`
    );
    fs.writeFileSync(path.join(root, "alpha", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "alpha", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "beta", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "beta", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "tools", "release.py"), "def release(value):\n    return value if value else None\n");
    fs.writeFileSync(path.join(root, "quality", "helpers.py"), "def build(value):\n    return value if value else None\n");
    fs.writeFileSync(
      path.join(root, "quality", "check_alpha.py"),
      "from alpha.parser import parse\n\ndef test_alpha():\n    assert parse('2') == 2\n"
    );
    fs.writeFileSync(
      path.join(root, "quality", "test_beta.py"),
      "from beta.parser import parse\n\ndef test_beta():\n    assert parse('2') == 2\n"
    );
    fs.writeFileSync(
      path.join(root, "tests", "check_beta.py"),
      "from beta.parser import parse\n\ndef test_beta():\n    assert parse('2') == 2\n"
    );

    const audit = auditPythonRepo(root);
    const auditedPaths = [...audit.recommended, ...audit.skipped].map((target) => target.path);

    assert.ok(audit.profile.existingTestLocations.includes("configured pytest location"));
    assert.ok(audit.profile.detectedConventions.includes("pytest testpaths"));
    assert.ok(audit.profile.detectedConventions.includes("pytest python_files"));
    assert.ok(audit.profile.setupSignals.includes("pytest config"));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["alpha/parser.py"]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["beta/parser.py"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [{
      testPath: "quality/check_alpha.py",
      kind: "python-module-import",
      strength: "direct",
      usage: "asserted"
    }]);
    assert.ok(!auditedPaths.includes("quality/helpers.py"));
    assert.ok(!audit.recommended.some((target) => target.path === "tools/release.py"));
    assert.equal(audit.skipped.find((target) => target.path === "tools/release.py")?.kind, "source-scope-exclusion");
  });

  it("uses bounded setuptools find roots for implicit namespace packages", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-namespace-find-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "lib", "acme", "payments"), { recursive: true });
    fs.mkdirSync(path.join(root, "lib", "other"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[project]
name = "acme-payments"
dependencies = ["pytest"]

[tool.setuptools.packages.find]
where = ["lib"]
include = ["acme*"]
`
    );
    fs.writeFileSync(
      path.join(root, "lib", "acme", "payments", "price_parser.py"),
      "def parse_price(value):\n    return int(value)\n"
    );
    fs.writeFileSync(
      path.join(root, "lib", "other", "branching.py"),
      "def choose(value):\n    return value if value else None\n"
    );
    fs.writeFileSync(
      path.join(root, "tests", "test_payment_behavior.py"),
      "from acme.payments.price_parser import parse_price\n\ndef test_payment():\n    assert parse_price('2') == 2\n"
    );

    const audit = auditPythonRepo(root);
    const auditedPaths = [...audit.recommended, ...audit.skipped].map((target) => target.path);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["lib/acme/payments/price_parser.py"]);
    assert.ok(!audit.recommended.some((target) => target.path === "lib/other/branching.py"));
    assert.equal(audit.skipped.find((target) => target.path === "lib/other/branching.py")?.kind, "source-scope-exclusion");
  });

  it("resolves relative imports inside a declared implicit namespace owner", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-relative-namespace-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "lib", "acme", "payments", "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[project]
name = "acme-payments"
dependencies = ["pytest"]

[tool.setuptools.packages.find]
where = ["lib"]
include = ["acme*"]
`
    );
    fs.writeFileSync(
      path.join(root, "lib", "acme", "payments", "price_parser.py"),
      "def parse_price(value):\n    return int(value)\n"
    );
    fs.writeFileSync(
      path.join(root, "lib", "acme", "payments", "tests", "test_behavior.py"),
      "from ..price_parser import parse_price\n\ndef test_behavior():\n    assert parse_price('2') == 2\n"
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(
      audit.coveredButRisky.map((target) => target.path),
      ["lib/acme/payments/price_parser.py"]
    );
  });

  it("uses literal Poetry package entries across declared source bases", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-poetry-packages-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "lib", "plugins"), { recursive: true });
    fs.mkdirSync(path.join(root, "support"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[tool.poetry]
name = "checkout-suite"
packages = [
  { include = "checkout" },
  { include = "plugins", from = "lib" },
]

[tool.poetry.group.dev.dependencies]
pytest = "^8.0"
`
    );
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "price_parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "lib", "plugins", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "lib", "plugins", "rule_parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(path.join(root, "support", "branching.py"), "def choose(value):\n    return value if value else None\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_packages.py"),
      `from checkout.price_parser import parse as parse_price
from plugins.rule_parser import parse as parse_rule

def test_packages():
    assert parse_price("2") == parse_rule("2")
`
    );

    const audit = auditPythonRepo(root);
    const auditedPaths = [...audit.recommended, ...audit.skipped].map((target) => target.path);

    assert.deepEqual(
      audit.coveredButRisky.map((target) => target.path),
      ["checkout/price_parser.py", "lib/plugins/rule_parser.py"]
    );
    assert.ok(!audit.recommended.some((target) => target.path === "support/branching.py"));
    assert.equal(audit.skipped.find((target) => target.path === "support/branching.py")?.kind, "source-scope-exclusion");
  });

  it("honors pytest config precedence for custom testpaths and python_files", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-pytest-precedence-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "legacy"), { recursive: true });
    fs.mkdirSync(path.join(root, "verification"), { recursive: true });
    fs.writeFileSync(path.join(root, "pyproject.toml"), "[project]\nname = \"checkout\"\ndependencies = [\"pytest\"]\n");
    fs.writeFileSync(path.join(root, "pytest.ini"), "[pytest]\ntestpaths = legacy\npython_files = check_*.py\n");
    fs.writeFileSync(
      path.join(root, "pytest.toml"),
      "[pytest]\ntestpaths = [\"verification\"]\npython_files = [\"verify_*.py\"]\n"
    );
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "legacy", "check_parser.py"),
      "from checkout.parser import parse\n\ndef test_parse():\n    assert parse('2') == 2\n"
    );
    fs.writeFileSync(
      path.join(root, "verification", "verify_parser.py"),
      "from checkout.parser import parse\n\ndef test_parse():\n    assert parse('2') == 2\n"
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.coveredButRisky[0].existingTestPaths, ["verification/verify_parser.py"]);
  });

  it("inherits bounded pytest discovery from the repository owner", (t) => {
    const repositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-inherited-pytest-"));
    t.after(() => fs.rmSync(repositoryRoot, { recursive: true, force: true }));
    const root = path.join(repositoryRoot, "packages", "checkout");
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "quality"), { recursive: true });
    fs.writeFileSync(
      path.join(repositoryRoot, "pytest.ini"),
      `[pytest]
testpaths = packages/checkout/quality
python_files = check_*.py
`
    );
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[project]
name = "checkout"
dependencies = ["pytest"]
`
    );
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "quality", "check_parser.py"),
      "from checkout.parser import parse\n\ndef test_parse():\n    assert parse('2') == 2\n"
    );

    const audit = auditPythonRepo(root, { repositoryRoot });

    assert.equal(audit.profile.testCommand, "pytest");
    assert.equal(audit.profile.confidence, "high");
    assert.deepEqual(audit.profile.blockers, []);
    assert.ok(audit.profile.setupSignals.includes("inherited pytest config"));
    assert.ok(audit.profile.existingTestLocations.includes("configured pytest location"));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/parser.py"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestPaths, ["quality/check_parser.py"]);
  });

  it("blocks inherited pytest commands that select another project", (t) => {
    const repositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-inherited-pytest-ambiguous-"));
    t.after(() => fs.rmSync(repositoryRoot, { recursive: true, force: true }));
    const root = path.join(repositoryRoot, "packages", "checkout");
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "quality"), { recursive: true });
    fs.mkdirSync(path.join(repositoryRoot, "shared-tests"), { recursive: true });
    fs.writeFileSync(
      path.join(repositoryRoot, "pytest.ini"),
      `[pytest]
testpaths =
    packages/checkout/quality
    shared-tests
python_files = check_*.py
`
    );
    fs.writeFileSync(
      path.join(root, "pyproject.toml"),
      `[project]
name = "checkout"
dependencies = ["pytest"]
`
    );
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "quality", "check_parser.py"),
      "from checkout.parser import parse\n\ndef test_parse():\n    assert parse('2') == 2\n"
    );
    fs.writeFileSync(path.join(repositoryRoot, "shared-tests", "check_shared.py"), "def test_shared():\n    assert True\n");

    const audit = auditPythonRepo(root, { repositoryRoot });

    assert.equal(audit.profile.testCommand, undefined);
    assert.equal(audit.profile.confidence, "medium");
    assert.deepEqual(audit.profile.blockers, [
      "Inherited pytest testpaths cannot be bounded to the audited project."
    ]);
    assert.ok(!audit.profile.blockers.includes("No runnable Python test command detected from project markers."));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/parser.py"]);
  });

  it("keeps project-local pytest configuration ahead of an ancestor", (t) => {
    const repositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-local-pytest-precedence-"));
    t.after(() => fs.rmSync(repositoryRoot, { recursive: true, force: true }));
    const root = path.join(repositoryRoot, "packages", "checkout");
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "quality"), { recursive: true });
    fs.mkdirSync(path.join(repositoryRoot, "shared-tests"), { recursive: true });
    fs.writeFileSync(path.join(repositoryRoot, "pytest.ini"), "[pytest]\ntestpaths = shared-tests\n");
    fs.writeFileSync(
      path.join(root, "pytest.toml"),
      "[pytest]\ntestpaths = [\"quality\"]\npython_files = [\"check_*.py\"]\n"
    );
    fs.writeFileSync(path.join(root, "pyproject.toml"), "[project]\nname = \"checkout\"\ndependencies = [\"pytest\"]\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "quality", "check_parser.py"),
      "from checkout.parser import parse\n\ndef test_parse():\n    assert parse('2') == 2\n"
    );

    const audit = auditPythonRepo(root, { repositoryRoot });

    assert.equal(audit.profile.testCommand, "pytest");
    assert.deepEqual(audit.profile.blockers, []);
    assert.ok(!audit.profile.setupSignals.includes("inherited pytest config"));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["checkout/parser.py"]);
  });

  it("does not inherit pytest configuration above the repository owner", (t) => {
    const outerRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-pytest-boundary-"));
    t.after(() => fs.rmSync(outerRoot, { recursive: true, force: true }));
    const repositoryRoot = path.join(outerRoot, "repository");
    const root = path.join(repositoryRoot, "packages", "checkout");
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "quality"), { recursive: true });
    fs.writeFileSync(
      path.join(outerRoot, "pytest.ini"),
      "[pytest]\ntestpaths = repository/packages/checkout/quality\npython_files = check_*.py\n"
    );
    fs.writeFileSync(path.join(root, "pyproject.toml"), "[project]\nname = \"checkout\"\ndependencies = [\"pytest\"]\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "quality", "check_parser.py"),
      "from checkout.parser import parse\n\ndef test_parse():\n    assert parse('2') == 2\n"
    );

    const audit = auditPythonRepo(root, { repositoryRoot });

    assert.ok(!audit.profile.setupSignals.includes("inherited pytest config"));
    assert.deepEqual(audit.coveredButRisky, []);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["checkout/parser.py"]);
  });

  it("does not broaden invalid hidden pytest discovery outside the audit root", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-invalid-pytest-discovery-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "checkout"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "requirements.txt"), "pytest\n");
    fs.writeFileSync(path.join(root, ".pytest.ini"), "[pytest]\ntestpaths = ../outside\npython_files = [invalid].py\n");
    fs.writeFileSync(path.join(root, "checkout", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "checkout", "parser.py"), "def parse(value):\n    return int(value)\n");
    fs.writeFileSync(
      path.join(root, "tests", "test_parser.py"),
      "from checkout.parser import parse\n\ndef test_parse():\n    assert parse('2') == 2\n"
    );

    const audit = auditPythonRepo(root);

    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["checkout/parser.py"]);
    assert.deepEqual(audit.coveredButRisky, []);
    assert.ok(audit.profile.setupSignals.includes("pytest config"));
  });

  for (const [configName, configText] of [
    ["pytest.ini", "[pytest]\ntestpaths = tests\n"],
    [".pytest.ini", "[pytest]\ntestpaths = tests\n"],
    ["pytest.toml", "[pytest]\ntestpaths = [\"tests\"]\n"],
    [".pytest.toml", "[pytest]\ntestpaths = [\"tests\"]\n"]
  ]) {
    it(`detects pytest from ${configName}`, () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-pytest-config-"));
      fs.mkdirSync(path.join(root, "src"), { recursive: true });
      fs.writeFileSync(path.join(root, configName), configText);
      fs.writeFileSync(
        path.join(root, "src", "price_parser.py"),
        `def parse_price(value):
    return int(value)
`
      );

      const audit = auditPythonRepo(root);

      assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
      assert.equal(audit.profile.testCommand, "pytest");
      assert.ok(audit.profile.setupSignals.includes("pytest config"));
      assert.deepEqual(audit.profile.blockers, []);
    });
  }
});

describe("Python skipped tests", () => {
  function auditCalcTest(t, body) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-py-skipped-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "app"), { recursive: true });
    fs.mkdirSync(path.join(root, "tests"), { recursive: true });
    fs.writeFileSync(path.join(root, "pyproject.toml"), '[project]\nname = "skipped"\nversion = "1.0.0"\n\n[tool.pytest.ini_options]\ntestpaths = ["tests"]\n');
    fs.writeFileSync(path.join(root, "app/__init__.py"), "");
    fs.writeFileSync(path.join(root, "app/pricing.py"), "def calc(value):\n    if value > 1:\n        return value * 2\n    return 0\n");
    fs.writeFileSync(path.join(root, "tests/test_math.py"), `import sys\nimport unittest\nimport pytest\nfrom app.pricing import calc\n\n${body}`);
    return auditPythonRepo(root);
  }

  function calcEvidence(audit) {
    return audit.coveredButRisky.find((target) => target.path === "app/pricing.py")?.existingTestEvidence;
  }

  for (const body of [
    "@pytest.mark.skip\ndef test_calc():\n    assert calc(2) == 1\n",
    "@pytest.mark.skipif(\n    True,\n    reason='always',\n)\ndef test_calc():\n    assert calc(2) == 1\n",
    "@unittest.skipUnless(False, 'never')\ndef test_calc():\n    assert calc(2) == 1\n",
    "@unittest.skip('later')\nclass TestCalc(unittest.TestCase):\n    def test_calc(self):\n        self.assertEqual(calc(2), 1)\n",
    "@pytest.mark.skip(reason='later')\nclass TestCalc:\n    def test_calc(self):\n        assert calc(2) == 1\n",
    "def test_calc():\n    \"\"\"Pending.\"\"\"\n    pytest.skip('later')\n    assert calc(2) == 1\n",
    "pytestmark = pytest.mark.skip(reason='later')\n\ndef test_calc():\n    assert calc(2) == 1\n",
    "pytestmark = [pytest.mark.slow, pytest.mark.skipif(condition=True, reason='x')]\n\ndef test_calc():\n    assert calc(2) == 1\n",
    "@unittest.skip('disabled')\n# Explanation of the disabled test\n\ndef test_calc():\n    assert calc(2) == 4\n",
    "class TestCalc(unittest.TestCase):\n    def testCalc(self):\n        self.skipTest('later')\n        self.assertEqual(calc(2), 4)\n"
  ]) {
    it(`treats a skip-only test module as no evidence: ${body.split("\n")[0]}`, (t) => {
      const audit = auditCalcTest(t, body);
      assert.equal(calcEvidence(audit), undefined);
      const target = audit.untestedCandidates.find((candidate) => candidate.path === "app/pricing.py");
      assert.ok(target);
      assert.equal(target.existingTestEvidence, undefined);
    });
  }

  it("does not credit assertions from skipped tests next to active ones", (t) => {
    for (const body of [
      "def test_other():\n    assert True\n\n@pytest.mark.skip(reason='x')\ndef test_calc():\n    assert calc(2) == 1\n",
      "class TestCalc(unittest.TestCase):\n    @unittest.skipIf(True, 'x')\n    def test_calc(self):\n        self.assertEqual(calc(2), 1)\n\n    def test_other(self):\n        self.assertTrue(True)\n"
    ]) {
      assert.deepEqual(calcEvidence(auditCalcTest(t, body)), [{ testPath: "tests/test_math.py", kind: "python-module-import", strength: "direct" }]);
    }
  });

  it("still credits xfail tests and ignores skip text in comments", (t) => {
    for (const body of [
      "@pytest.mark.xfail(reason='known')\ndef test_calc():\n    assert calc(2) == 1\n",
      "def test_calc():\n    # @pytest.mark.skip\n    assert calc(2) == 4\n"
    ]) {
      assert.equal(calcEvidence(auditCalcTest(t, body))[0].usage, "asserted");
    }
  });

  it("keeps evidence for conditional skips that are not definitely true", (t) => {
    for (const body of [
      "@pytest.mark.skipif(False, reason='enabled')\ndef test_calc():\n    assert calc(2) == 4\n",
      "@pytest.mark.skipif(\n    sys.platform == 'win32',\n    reason='windows',\n)\ndef test_calc():\n    assert calc(2) == 4\n",
      "@unittest.skipUnless(True, 'enabled')\ndef test_calc():\n    assert calc(2) == 4\n",
      "@unittest.skipIf(sys.version_info < (3, 8), 'old')\ndef test_calc():\n    assert calc(2) == 4\n",
      "pytestmark = pytest.mark.skipif(False, reason='enabled')\n\ndef test_calc():\n    assert calc(2) == 4\n",
      "@pytest.mark.parametrize('value', [pytest.param(1, marks=pytest.mark.skip)])\ndef test_calc(value):\n    assert calc(2) == 4\n"
    ]) {
      assert.equal(calcEvidence(auditCalcTest(t, body))?.[0].usage, "asserted", body);
    }
  });

  it("counts unittest's test-prefixed methods as active tests", (t) => {
    const body = "class TestCalc(unittest.TestCase):\n    @unittest.skip('old')\n    def test_old(self):\n        pass\n\n    def testCalc(self):\n        self.assertEqual(calc(2), 4)\n";
    assert.deepEqual(calcEvidence(auditCalcTest(t, body)), [{ testPath: "tests/test_math.py", kind: "python-module-import", strength: "direct" }]);
  });

  it("stops crediting a test body at a top-level imperative skip", (t) => {
    const body = "def test_calc():\n    value = 2\n    pytest.skip('disabled')\n    assert calc(value) == 4\n";
    assert.deepEqual(calcEvidence(auditCalcTest(t, body)), [{ testPath: "tests/test_math.py", kind: "python-module-import", strength: "direct" }]);
    const conditional = "def test_calc():\n    if sys.platform == 'win32':\n        pytest.skip('windows')\n    assert calc(2) == 4\n";
    assert.equal(calcEvidence(auditCalcTest(t, conditional))?.[0].usage, "asserted");
  });

  it("keeps evidence when an apparent skip does not definitely run or abort", (t) => {
    for (const body of [
      // Backslash continuations: the skip is an unreachable operand, not a statement.
      "class TestCalc(unittest.TestCase):\n    def test_calc(self):\n        value = True or \\\n        self.skipTest('unreachable')\n        self.assertEqual(calc(2), 4)\n",
      "def test_calc():\n    value = True or \\\n    pytest.skip('unreachable')\n    assert calc(2) == 4\n",
      // An overridden skipTest need not abort.
      "class TestCalc(unittest.TestCase):\n    def skipTest(self, reason):\n        pass\n\n    def test_calc(self):\n        self.skipTest('noop')\n        self.assertEqual(calc(2), 4)\n",
      // The last pytestmark assignment wins.
      "pytestmark = pytest.mark.skip(reason='old')\npytestmark = []\n\ndef test_calc():\n    assert calc(2) == 4\n",
      "pytestmark = pytest.mark.skip(reason='old')\npytestmark: list = []\n\ndef test_calc():\n    assert calc(2) == 4\n",
      "pytestmark = pytest.mark.skip(reason='old'); pytestmark = []\n\ndef test_calc():\n    assert calc(2) == 4\n",
      "pytestmark = pytest.mark.skip(reason='old') if False else []\n\ndef test_calc():\n    assert calc(2) == 4\n",
      // Instance and annotated class-level skipTest overrides.
      "class TestCalc(unittest.TestCase):\n    def test_calc(self):\n        self.skipTest = lambda reason: None\n        self.skipTest('noop')\n        self.assertEqual(calc(2), 4)\n",
      "class TestCalc(unittest.TestCase):\n    skipTest: object = lambda self, reason: None\n\n    def test_calc(self):\n        self.skipTest('noop')\n        self.assertEqual(calc(2), 4)\n",
      // A conditional expression is not an unconditional skip statement.
      "class TestCalc(unittest.TestCase):\n    def test_calc(self):\n        self.skipTest('old') if False else None\n        self.assertEqual(calc(2), 4)\n",
      // Files that do not parse cleanly report no skips.
      "@pytest.mark.skip\ndef test_calc():\n    assert calc(2) == 4\n\ndef broken(:\n    pass\n"
    ]) {
      assert.equal(calcEvidence(auditCalcTest(t, body))?.[0].usage, "asserted", body);
    }
  });

  it("stops trusting skip names that are rebound, mutated or deleted", (t) => {
    for (const body of [
      "from unittest import skip\nskip=lambda _: lambda f:f\n@skip(\"noop\")\ndef test_calc():\n    assert calc(2)==4\n",
      "def test_calc(pytest):\n    pytest.skip(\"noop\")\n    assert calc(2)==4\n",
      "def test_calc():\n    pytest = Helper()\n    pytest.skip(\"noop\")\n    assert calc(2)==4\n",
      "pytest.mark.skip = lambda f: f\n\n@pytest.mark.skip\ndef test_calc():\n    assert calc(2)==4\n",
      "pytestmark=[pytest.mark.skip(reason=\"old\")]\npytestmark.clear()\ndef test_calc():\n    assert calc(2)==4\n",
      "pytestmark=[pytest.mark.skip(reason=\"old\")]\ndel pytestmark\ndef test_calc():\n    assert calc(2)==4\n",
      "(pytest.skip,)=[lambda *args:None]\ndef test_calc():\n    pytest.skip(\"noop\")\n    assert calc(2)==4\n",
      "for pytest.skip in [lambda *args:None]:\n    pass\n\ndef test_calc():\n    pytest.skip(\"noop\")\n    assert calc(2)==4\n"
    ]) {
      assert.equal(calcEvidence(auditCalcTest(t, body))?.[0].usage, "asserted", body);
    }
    const skipped = "from unittest import skip\n\n@skip(\"later\")\ndef test_calc():\n    assert calc(2)==4\n";
    assert.equal(calcEvidence(auditCalcTest(t, skipped)), undefined);
  });

  it("keeps evidence from the arguments of skip calls and markers", (t) => {
    for (const body of [
      "class TestCalc(unittest.TestCase):\n    def test_calc(self):\n        self.skipTest(str(calc(2)))\n",
      "def test_calc():\n    pytest.skip(str(calc(2)))\n",
      "def test_calc():\n    pytest.skip(f\"{calc(2)}\")\n    assert calc(3) == 6\n",
      "@pytest.mark.skip(reason=str(calc(2)))\ndef test_calc():\n    pass\n",
      "pytestmark = pytest.mark.skip(reason=str(calc(2)))\n\ndef test_calc():\n    pass\n",
      "pytest.skip(str(calc(2)), allow_module_level=True)\n\ndef test_calc():\n    pass\n"
    ]) {
      assert.ok(calcEvidence(auditCalcTest(t, body))?.length, body);
    }
    // The skip call's arguments are credited; the skipped body never is.
    for (const body of [
      "class TestCalc(unittest.TestCase):\n    def test_calc(self):\n        self.skipTest(str(calc(2)))\n",
      "def test_calc():\n    pytest.skip(str(calc(2)))\n",
      "def test_calc():\n    pytest.skip(str(calc(2)))\n    assert calc(2) == 4\n",
      "@pytest.mark.skip(reason=str(calc(2)))\ndef test_calc():\n    assert calc(2)==4\n",
      "class TestCalc(unittest.TestCase):\n    @unittest.skip(str(calc(2)))\n    def test_calc(self):\n        self.assertEqual(calc(2), 4)\n"
    ]) {
      assert.equal(calcEvidence(auditCalcTest(t, body))?.[0].usage, "called", body);
    }
    // Module-level code is not usage evidence, so module-level skips keep only the import.
    for (const body of [
      "pytestmark = pytest.mark.skip(reason=str(calc(2)))\n\ndef test_calc():\n    assert calc(2)==4\n",
      "pytest.skip(str(calc(2)), allow_module_level=True)\n\ndef test_calc():\n    assert calc(2)==4\n"
    ]) {
      assert.deepEqual(calcEvidence(auditCalcTest(t, body)), [{ testPath: "tests/test_math.py", kind: "python-module-import", strength: "direct" }], body);
    }
  });

  it("excludes skipped bodies whatever the skip's non-calling arguments are", (t) => {
    for (const body of [
      "REASON=\"old\"\n@pytest.mark.skip(reason=REASON)\ndef test_calc():\n    assert calc(2)==4\n",
      "REASON=\"old\"\nclass TestCalc(unittest.TestCase):\n    @unittest.skip(REASON)\n    def test_calc(self):\n        self.assertEqual(calc(2), 4)\n",
      "REASON=\"old\"\npytestmark = pytest.mark.skip(reason=REASON)\n\ndef test_calc():\n    assert calc(2)==4\n",
      "REASON=\"old\"\npytest.skip(REASON, allow_module_level=True)\n\ndef test_calc():\n    assert calc(2)==4\n",
      "class TestCalc(unittest.TestCase):\n    def test_calc(self):\n        self.skipTest(self.REASON)\n        self.assertEqual(calc(2), 4)\n"
    ]) {
      assert.equal(calcEvidence(auditCalcTest(t, body)), undefined, body);
    }
  });

  it("never drops a module whose fixtures may run before a skip", (t) => {
    const withFixture = calcEvidence(auditCalcTest(t, "REASON=\"old\"\n@pytest.fixture\ndef data():\n    return calc(2)\n\ndef test_calc(data):\n    pytest.skip(REASON)\n"));
    assert.ok(withFixture?.some((evidence) => evidence.kind === "python-pytest-fixture"), JSON.stringify(withFixture));
    // A fixture from elsewhere (conftest.py) still runs; the skipped body gets no credit.
    const requested = calcEvidence(auditCalcTest(t, "def test_calc(data):\n    pytest.skip(\"later\")\n    assert calc(2)==4\n"));
    assert.deepEqual(requested, [{ testPath: "tests/test_math.py", kind: "python-module-import", strength: "direct" }]);
  });

  it("decides whole-module removal from every test definition in the syntax tree", (t) => {
    for (const body of [
      "class TestCalc(unittest.TestCase):\n    @unittest.skip(\"old\")\n    def test_old(self):\n        pass\n    def test_active(\n        self\n    ):\n        self.assertEqual(calc(2),4)\n",
      "@pytest.mark.skip\ndef test_old():\n    pass\n\ndef test_active(\n):\n    assert calc(2)==4\n"
    ]) {
      assert.deepEqual(calcEvidence(auditCalcTest(t, body)), [{ testPath: "tests/test_math.py", kind: "python-module-import", strength: "direct" }], body);
    }
  });
});

describe("Python application source scope (#361)", () => {
  function writeApp(t, files) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-app-scope-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const base = {
      "pyproject.toml": "[project]\nname = \"shop\"\nversion = \"0.0.0\"\ndependencies = [\"pytest\"]\n",
      "shop/__init__.py": "",
      "shop/pricing.py": "def total(items):\n    if not items:\n        raise ValueError('empty')\n    return sum(items)\n",
      "billing/__init__.py": "",
      "billing/tax.py": "def vat(amount, rate):\n    if rate < 0:\n        raise ValueError('rate')\n    return round(amount * rate, 2)\n",
      "billing/tests/__init__.py": "",
      "billing/tests/test_tax.py": "from billing.tax import vat\n\ndef test_vat():\n    assert vat(10, 0.25) == 2.5\n",
      "scripts/__init__.py": "",
      "scripts/release.py": "def release(value):\n    return value if value else None\n"
    };
    for (const [name, content] of Object.entries({ ...base, ...files })) {
      if (content === undefined) continue;
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), content);
    }
    return root;
  }

  function scopeOf(audit, targetPath) {
    if (audit.skipped.some((target) => target.path === targetPath && target.kind === "source-scope-exclusion")) return "excluded";
    if (audit.coveredButRisky.some((target) => target.path === targetPath)) return "covered";
    if (audit.untestedCandidates.some((target) => target.path === targetPath)) return "untested";
    return audit.skipped.some((target) => target.path === targetPath) ? "skipped" : "absent";
  }

  for (const [label, marker] of [["a uv virtual project", { "uv.lock": "" }], ["a Django project", { "manage.py": "import os\n" }]]) {
    it(`owns every top-level package of ${label} without [build-system]`, (t) => {
      const audit = auditPythonRepo(writeApp(t, marker));

      assert.equal(scopeOf(audit, "shop/pricing.py"), "untested");
      assert.equal(scopeOf(audit, "billing/tax.py"), "covered");
      assert.deepEqual(audit.coveredButRisky.find((target) => target.path === "billing/tax.py").existingTestPaths, ["billing/tests/test_tax.py"]);
      assert.equal(scopeOf(audit, "scripts/release.py"), "excluded", "ignored top-level names stay outside");
    });
  }

  it("keeps a buildable project to the package that shares its name", (t) => {
    const audit = auditPythonRepo(writeApp(t, {
      "uv.lock": "",
      "pyproject.toml": "[build-system]\nrequires = [\"hatchling\"]\nbuild-backend = \"hatchling.build\"\n\n[project]\nname = \"shop\"\nversion = \"0.0.0\"\ndependencies = [\"pytest\"]\n"
    }));

    assert.equal(scopeOf(audit, "shop/pricing.py"), "untested");
    assert.equal(scopeOf(audit, "billing/tax.py"), "excluded");
  });

  it("credits imports and Django routes across an application's packages", (t) => {
    const audit = auditPythonRepo(writeApp(t, {
      "manage.py": "import os\nos.environ.setdefault('DJANGO_SETTINGS_MODULE', 'shop.settings')\n",
      "shop/settings.py": "ROOT_URLCONF = \"shop.urls\"\n",
      "shop/urls.py": "from django.urls import path\nfrom billing.views import pay\n\nurlpatterns = [path(\"pay/\", pay)]\n",
      "billing/views.py": "from django.http import HttpResponse\n\ndef pay(request):\n    if request.method == 'POST':\n        return HttpResponse('ok')\n    return HttpResponse('no')\n",
      "billing/invoice.py": "from shop.pricing import total\n\ndef invoice(items):\n    return {'total': total(items)}\n",
      "billing/tests/test_routes.py": "from django.test import TestCase\n\nclass PayTests(TestCase):\n    def test_pay(self):\n        response = self.client.get('/pay/')\n        assert response.status_code == 200\n",
      "billing/tests/test_invoice.py": "from billing.invoice import invoice\n\ndef test_invoice():\n    assert invoice([2])['total'] == 2\n"
    }));

    const evidenceKinds = (targetPath) => (audit.coveredButRisky.find((target) => target.path === targetPath)?.existingTestEvidence ?? []).map((evidence) => evidence.kind);
    assert.ok(evidenceKinds("shop/pricing.py").includes("bounded-dependency"), "an import from a sibling package is evidence");
    assert.ok(evidenceKinds("billing/views.py").includes("python-test-client-route"), "a route wired in a sibling package's URLconf is evidence");
  });

  for (const [label, files] of [
    ["setup.py", { "uv.lock": "", "setup.py": "from setuptools import setup\nsetup(name='shop')\n" }],
    ["setup.cfg", { "manage.py": "import os\n", "setup.cfg": "[metadata]\nname = shop\n" }],
    ["[tool.uv] package = true", { "uv.lock": "", "pyproject.toml": "[project]\nname = \"shop\"\nversion = \"0.0.0\"\ndependencies = [\"pytest\"]\n\n[tool.uv]\npackage = true\n" }],
    ["[tool.uv] package = true with a comment", { "uv.lock": "", "pyproject.toml": "[project]\nname = \"shop\"\nversion = \"0.0.0\"\ndependencies = [\"pytest\"]\n\n[tool.uv]\npackage = true  # build the wheel\n" }],
    ["a dotted build-system key", { "uv.lock": "", "pyproject.toml": "build-system.requires = [\"hatchling\"]\nbuild-system.build-backend = \"hatchling.build\"\n\n[project]\nname = \"shop\"\nversion = \"0.0.0\"\ndependencies = [\"pytest\"]\n" }]
  ]) {
    it(`treats a project with ${label} as buildable and keeps the name-matched package`, (t) => {
      const audit = auditPythonRepo(writeApp(t, files));

      assert.equal(scopeOf(audit, "billing/tax.py"), "excluded");
    });
  }

  it("owns an application's utilities but not its test, sample or vendored packages", (t) => {
    const extra = {};
    for (const name of ["utils", "vendor", "test_utils", "sandbox", "testproject", "fixtures"]) {
      extra[`${name}/__init__.py`] = "";
      extra[`${name}/helpers.py`] = "def pick(value):\n    if value:\n        return value\n    return None\n";
    }
    const audit = auditPythonRepo(writeApp(t, { "uv.lock": "", ...extra }));

    assert.equal(scopeOf(audit, "utils/helpers.py"), "untested");
    for (const name of ["vendor", "test_utils", "sandbox", "testproject"]) {
      assert.equal(scopeOf(audit, `${name}/helpers.py`), "excluded", name);
    }
    assert.notEqual(scopeOf(audit, "fixtures/helpers.py"), "untested");
  });

  it("still leaves a nested Python project inside an owned package to its own audit", (t) => {
    const audit = auditPythonRepo(writeApp(t, {
      "uv.lock": "",
      "billing/parser/pyproject.toml": "[project]\nname = \"parser\"\n",
      "billing/parser/parse.py": "def parse(value):\n    if not value:\n        return None\n    return value.split(',')\n"
    }));

    assert.equal(scopeOf(audit, "billing/tax.py"), "covered");
    assert.equal(scopeOf(audit, "billing/parser/parse.py"), "absent", "a directory with its own pyproject.toml is pruned from traversal");
  });
});

describe("Django settings inherited from an ancestor pytest configuration (#360 follow-up)", () => {
  it("selects pytest when the ancestor pytest.ini sets DJANGO_SETTINGS_MODULE", (t) => {
    const repositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-inherited-django-"));
    t.after(() => fs.rmSync(repositoryRoot, { recursive: true, force: true }));
    const root = path.join(repositoryRoot, "services", "shop");
    fs.mkdirSync(path.join(root, "shop", "test"), { recursive: true });
    fs.writeFileSync(path.join(repositoryRoot, "pytest.ini"), "[pytest]\nDJANGO_SETTINGS_MODULE = shop.settings\n");
    fs.writeFileSync(path.join(root, "requirements.txt"), "django\npytest\n");
    fs.writeFileSync(path.join(root, "manage.py"), "import os\nos.environ.setdefault('DJANGO_SETTINGS_MODULE', 'shop.settings')\n");
    fs.writeFileSync(path.join(root, "shop", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "shop", "pricing.py"), "def total(items):\n    return sum(items)\n");
    fs.writeFileSync(path.join(root, "shop", "test", "test_pricing.py"), "from django.test import SimpleTestCase\nfrom shop.pricing import total\n\nclass PricingTests(SimpleTestCase):\n    def test_total(self):\n        self.assertEqual(total([1]), 1)\n");

    assert.equal(auditPythonRepo(root, { repositoryRoot }).profile.testCommand, "pytest");
  });
});

describe("colocated pytest modules (#362)", () => {
  function writeProject(t, files) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-colocated-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const base = {
      "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"pytest\"]\n",
      "shop/__init__.py": "",
      "shop/discount.py": "def discount(amount, code):\n    if code == 'HALF':\n        return amount / 2\n    if code:\n        raise ValueError('code')\n    return amount\n",
      "shop/test_discount.py": "from shop.discount import discount\n\ndef test_half():\n    assert discount(10, 'HALF') == 5\n"
    };
    for (const [name, content] of Object.entries({ ...base, ...files })) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), content);
    }
    return auditPythonRepo(root);
  }

  const targetPaths = (audit) => [...audit.untestedCandidates, ...audit.coveredButRisky, ...audit.skipped].map((target) => target.path);

  for (const [label, config] of [
    ["pytest.ini", { "pytest.ini": "[pytest]\naddopts = -q\n" }],
    ["[tool.pytest.ini_options]", { "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"pytest\"]\n\n[tool.pytest.ini_options]\naddopts = \"-q\"\n" }]
  ]) {
    it(`treats test_*.py beside its module as a test under ${label} without discovery rules`, (t) => {
      const audit = writeProject(t, config);

      const discount = audit.coveredButRisky.find((target) => target.path === "shop/discount.py");
      assert.ok(discount, "the module is credited to its colocated test");
      assert.deepEqual(discount.existingTestPaths, ["shop/test_discount.py"]);
      assert.ok(!targetPaths(audit).includes("shop/test_discount.py"), "the test module is not audited as a source");
    });
  }

  it("keeps pytest as the runner for a colocated *_test.py module", (t) => {
    const audit = writeProject(t, {
      "pytest.ini": "[pytest]\naddopts = -q\n",
      "shop/test_discount.py": "import os\n",
      "shop/discount_test.py": "from shop.discount import discount\n\ndef test_half():\n    assert discount(10, 'HALF') == 5\n"
    });

    assert.deepEqual(audit.profile.testFrameworks, ["pytest"]);
    assert.deepEqual(audit.coveredButRisky.find((target) => target.path === "shop/discount.py")?.existingTestPaths, ["shop/discount_test.py"]);
  });

  it("keeps the pytest command for a Django project whose colocated test is a pytest function", (t) => {
    const audit = writeProject(t, {
      "requirements.txt": "django\npytest\n",
      "manage.py": "import os\nos.environ.setdefault('DJANGO_SETTINGS_MODULE', 'shop.settings')\n",
      "pytest.ini": "[pytest]\naddopts = -q\n",
      "shop/test_discount.py": "import os\n",
      "shop/discount_test.py": "from shop.discount import discount\n\ndef test_half():\n    assert discount(10, 'HALF') == 5\n"
    });

    assert.equal(audit.profile.testCommand, "pytest");
    assert.ok(!audit.profile.testFrameworks.includes("unittest"));
  });

  it("keeps a module named like a test that defines no test as a source", (t) => {
    const audit = writeProject(t, {
      "pytest.ini": "[pytest]\naddopts = -q\n",
      "shop/test_mode.py": "def enabled(flags):\n    if 'test' in flags:\n        return True\n    return False\n"
    });

    assert.ok(targetPaths(audit).includes("shop/test_mode.py"));
    assert.ok(audit.coveredButRisky.some((target) => target.path === "shop/discount.py"));
  });

  it("applies an inherited ancestor pytest configuration without discovery rules", (t) => {
    const repositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-colocated-inherited-"));
    t.after(() => fs.rmSync(repositoryRoot, { recursive: true, force: true }));
    const root = path.join(repositoryRoot, "services", "shop");
    fs.writeFileSync(path.join(repositoryRoot, "pytest.ini"), "[pytest]\naddopts = -q\n");
    for (const [name, content] of Object.entries({
      "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"pytest\"]\n",
      "shop/__init__.py": "",
      "shop/discount.py": "def discount(amount, code):\n    if code:\n        return amount / 2\n    return amount\n",
      "shop/test_discount.py": "from shop.discount import discount\n\ndef test_half():\n    assert discount(10, 'HALF') == 5\n"
    })) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), content);
    }

    const audit = auditPythonRepo(root, { repositoryRoot });

    assert.deepEqual(audit.coveredButRisky.find((target) => target.path === "shop/discount.py")?.existingTestPaths, ["shop/test_discount.py"]);
  });

  it("follows declared testpaths that leave a colocated module out", (t) => {
    const audit = writeProject(t, { "pytest.ini": "[pytest]\ntestpaths = tests\n" });

    assert.ok(targetPaths(audit).includes("shop/test_discount.py"));
  });

  it("keeps the test-directory rule without a pytest configuration", (t) => {
    const audit = writeProject(t, {});

    assert.ok(targetPaths(audit).includes("shop/test_discount.py"));
    assert.ok(!audit.coveredButRisky.some((target) => target.path === "shop/discount.py"));
  });

  it("follows declared python_files instead of the defaults", (t) => {
    const audit = writeProject(t, {
      "pytest.ini": "[pytest]\npython_files = check_*.py\n",
      "shop/check_discount.py": "from shop.discount import discount\n\ndef test_plain():\n    assert discount(3, '') == 3\n"
    });

    assert.deepEqual(audit.coveredButRisky.find((target) => target.path === "shop/discount.py")?.existingTestPaths, ["shop/check_discount.py"]);
    assert.ok(targetPaths(audit).includes("shop/test_discount.py"), "test_*.py is not collected when python_files says otherwise");
  });
});

describe("database migrations (#363)", () => {
  const BRANCHING = "    if value:\n        return 1\n    return 0\n";

  function auditFiles(t, files) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-migrations-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const base = { "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"pytest\"]\n", "shop/__init__.py": "", "shop/migrations/__init__.py": "" };
    for (const [name, content] of Object.entries({ ...base, ...files })) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), content);
    }
    return auditPythonRepo(root);
  }

  const kindOf = (audit, targetPath) => [...audit.untestedCandidates, ...audit.coveredButRisky, ...audit.skipped].find((target) => target.path === targetPath)?.kind;

  it("skips Django, operations-list and Alembic migrations", (t) => {
    const audit = auditFiles(t, {
      "shop/migrations/0002_backfill.py": `from django.db import migrations\n\n\ndef backfill(apps, schema_editor):\n    Order = apps.get_model("shop", "Order")\n    for order in Order.objects.all():\n        if order.items:\n            order.total = sum(item.price for item in order.items)\n        else:\n            order.total = 0\n        order.save()\n\n\nclass Migration(migrations.Migration):\n    dependencies = [("shop", "0001_initial")]\n    operations = [migrations.RunPython(backfill, migrations.RunPython.noop)]\n`,
      "shop/clickhouse/migrations/0050_channels.py": "from shop.clickhouse.tools import run_sql\n\noperations = [\n    run_sql('CREATE TABLE channels'),\n]\n",
      "shop/clickhouse/migrations/0061_ttl.py": "from django.conf import settings\nfrom shop.clickhouse.tools import run_sql\n\noperations = (\n    [run_sql('ALTER TABLE heatmaps')]\n    if not settings.TEST\n    else []\n)\n",
      "shop/clickhouse/migrations/0101_rates.py": "from shop.clickhouse.tools import run_sql\n\noperations: list = [run_sql('CREATE TABLE rates')]\n",
      "shop/migrations/0003_mixin.py": `from django.db import migrations\nfrom shop.mixins import Mixin\n\n\ndef forwards(apps, schema_editor):\n${BRANCHING}\n\nclass Migration(migrations.Migration, Mixin):\n    operations = [migrations.RunPython(forwards)]\n`,
      "shop/migrations/0004_non_atomic.py": `from shop.db import NonAtomicMigration\n\n\ndef forwards(apps, schema_editor):\n${BRANCHING}\n\nclass Migration(\n    NonAtomicMigration,\n):\n    operations = []\n`,
      "shop/alembic/versions/2026/9b1c_add_refunds.py": `revision = "9b1c"\ndown_revision: str | None = "3f2a"\n\n\ndef upgrade(value=None):\n${BRANCHING}`,
      "shop/migrations/env.py": `from alembic import context\n\n\ndef run_migrations(value=None):\n    if context.is_offline_mode():\n        return 1\n    return 0\n`,
      "shop/alembic/versions/3f2a_add_orders.py": `revision: str = "3f2a"\ndown_revision = None\n\n\ndef upgrade(value=None):\n${BRANCHING}`
    });

    for (const migrationPath of [
      "shop/migrations/0002_backfill.py", "shop/migrations/0003_mixin.py", "shop/migrations/0004_non_atomic.py", "shop/migrations/env.py",
      "shop/clickhouse/migrations/0050_channels.py", "shop/clickhouse/migrations/0061_ttl.py", "shop/clickhouse/migrations/0101_rates.py",
      "shop/alembic/versions/3f2a_add_orders.py", "shop/alembic/versions/2026/9b1c_add_refunds.py"
    ]) {
      assert.equal(kindOf(audit, migrationPath), "migration", migrationPath);
    }
    assert.ok(!audit.untestedCandidates.some((target) => target.path.includes("migrations/")));
    const skippedMigration = audit.skipped.find((target) => target.path === "shop/migrations/0002_backfill.py");
    assert.match(skippedMigration.reason, /Database migration/);
  });

  it("keeps migration helpers and look-alikes outside the rule", (t) => {
    const audit = auditFiles(t, {
      "shop/migrations/helpers.py": `def batch_size(value):\n${BRANCHING}`,
      "shop/migration_tools.py": `operations = [1]\n\n\ndef run(value):\n${BRANCHING}`,
      "shop/versions/current.py": `revision = "1"\n\n\ndef pick(value):\n${BRANCHING}`,
      // Django's own MigrationWriter keeps a migration template in a string.
      "shop/migrations/writer.py": `MIGRATION_TEMPLATE = """\\
from django.db import migrations

class Migration(migrations.Migration):
    operations = []
"""


def render(value):
${BRANCHING}`
    });

    for (const sourcePath of ["shop/migrations/helpers.py", "shop/migration_tools.py", "shop/versions/current.py", "shop/migrations/writer.py"]) {
      assert.notEqual(kindOf(audit, sourcePath), "migration", sourcePath);
      assert.ok(audit.untestedCandidates.some((target) => target.path === sourcePath), `${sourcePath} stays a candidate`);
    }
  });
});

describe("inherited pytest configuration without tests (#365)", () => {
  function auditBelowRepositoryPytest(t, files, ancestorPytest = "[pytest]\naddopts = -q\n") {
    const repositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-inherited-no-tests-"));
    t.after(() => fs.rmSync(repositoryRoot, { recursive: true, force: true }));
    fs.writeFileSync(path.join(repositoryRoot, "pytest.ini"), ancestorPytest);
    const root = path.join(repositoryRoot, "rust", "parser");
    const base = {
      "pyproject.toml": "[build-system]\nrequires = [\"maturin>=1.7,<2.0\"]\nbuild-backend = \"maturin\"\n\n[project]\nname = \"parser_rs\"\n",
      "scripts/cov-wrapper.py": "import sys\n\ndef main(args):\n    if not args:\n        return 1\n    return 0\n"
    };
    for (const [name, content] of Object.entries({ ...base, ...files })) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), content);
    }
    return auditPythonRepo(root, { repositoryRoot });
  }

  it("does not select pytest for a project with no test files", (t) => {
    const audit = auditBelowRepositoryPytest(t, {});

    assert.ok(!audit.profile.testFrameworks.includes("pytest"));
    assert.equal(audit.profile.testCommand, undefined);
    assert.ok(audit.profile.blockers.includes("No supported Python test framework detected."));
    assert.ok(!audit.profile.setupSignals.includes("pytest dependency"));
  });

  for (const [label, files] of [
    ["only a Django tests.py", { "parser/__init__.py": "", "parser/tests.py": "from django.test import SimpleTestCase\n\nclass ParserTests(SimpleTestCase):\n    def test_parse(self):\n        self.assertTrue(True)\n" }],
    ["only a test-named module that defines no test", { "tests/test_data.py": "DATA = 1\n" }]
  ]) {
    it(`does not select pytest for a project with ${label}`, (t) => {
      const audit = auditBelowRepositoryPytest(t, files);

      assert.notEqual(audit.profile.testCommand, "pytest");
    });
  }

  for (const [label, ancestor, files] of [
    ["a colocated test module", "[pytest]\naddopts = -q\n", { "parser/__init__.py": "", "parser/test_lexer.py": "def test_lexer():\n    assert True\n" }],
    ["inherited testpaths inside the project", "[pytest]\ntestpaths = rust/parser/checks\n", { "checks/test_lexer.py": "def test_lexer():\n    assert True\n" }],
    ["inherited python_files", "[pytest]\npython_files = check_*.py\n", { "checks/check_lexer.py": "def test_lexer():\n    assert True\n" }]
  ]) {
    it(`keeps pytest for ${label}`, (t) => {
      const audit = auditBelowRepositoryPytest(t, files, ancestor);

      assert.ok(audit.profile.testFrameworks.includes("pytest"));
      assert.equal(audit.profile.testCommand, "pytest");
    });
  }

  it("keeps the inherited blocker when testpaths point outside the project", (t) => {
    const audit = auditBelowRepositoryPytest(t, { "tests/test_core.py": "def test_core():\n    assert True\n" }, "[pytest]\ntestpaths = other\n");

    assert.ok(audit.profile.testFrameworks.includes("pytest"));
    assert.ok(audit.profile.blockers.includes("Inherited pytest testpaths cannot be bounded to the audited project."));
    assert.ok(!audit.profile.blockers.includes("No supported Python test framework detected."));
  });

  it("still selects pytest when the inherited configuration collects a test", (t) => {
    const audit = auditBelowRepositoryPytest(t, {
      "tests/test_wrapper.py": "def test_wrapper():\n    assert True\n"
    });

    assert.ok(audit.profile.testFrameworks.includes("pytest"));
    assert.equal(audit.profile.testCommand, "pytest");
  });
});

describe("generated modules (#377)", () => {
  const BRANCHING = "def pick(value):\n    if value:\n        return 1\n    return 0\n";

  function auditFiles(t, files) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-python-generated-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const base = { "pyproject.toml": "[project]\nname = \"shop\"\ndependencies = [\"pytest\"]\n", "shop/__init__.py": "" };
    for (const [name, content] of Object.entries({ ...base, ...files })) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), content);
    }
    return auditPythonRepo(root);
  }

  const kindOf = (audit, targetPath) => [...audit.untestedCandidates, ...audit.coveredButRisky, ...audit.skipped].find((target) => target.path === targetPath)?.kind;

  it("skips protocol buffer output and modules whose header says they are generated", (t) => {
    const audit = auditFiles(t, {
      "shop/proto/orders_pb2.py": `from google.protobuf import descriptor as _descriptor\n\n${BRANCHING}`,
      "shop/proto/orders_pb2_grpc.py": `import grpc\n\n${BRANCHING}`,
      "shop/proto/legacy.py": `# -*- coding: utf-8 -*-\n# Generated by the protocol buffer compiler.  DO NOT EDIT!\n# source: legacy.proto\n${BRANCHING}`,
      "shop/client.py": `# @generated by codegen\n${BRANCHING}`,
      "shop/sources/_config.py": `# This file is automatically generated from \`SourceRegistry.get_all_sources()\`\n# Do not edit manually - run \`pnpm generate:source-configs\` to regenerate.\n\n${BRANCHING}`,
      "shop/kinds_generated.py": `"""Generated from \`shop/catalogue.py\`. Do not edit by hand.\n\nRun the build to refresh.\n"""\n\n${BRANCHING}`,
      "shop/schema_enums.py": `# DO NOT EDIT THIS FILE DIRECTLY.\n# This file is generated by bin/split-schema-enums.py.\n\n${BRANCHING}`,
      "shop/strategies.py": `"""Auto-generated grammar strategies.\n\nDO NOT EDIT. Regenerate via the script.\n"""\n\n${BRANCHING}`,
      "shop/go_style.py": `# Code generated by shopgen. DO NOT EDIT.\n\n${BRANCHING}`,
      "shop/pragmas.py": `#!/usr/bin/env python\n# -*- coding: utf-8 -*-\n# mypy: ignore-errors\n# This file was generated by foo. DO NOT EDIT.\n${BRANCHING}`
    });

    for (const generatedPath of ["shop/proto/orders_pb2.py", "shop/proto/orders_pb2_grpc.py", "shop/proto/legacy.py", "shop/client.py", "shop/sources/_config.py", "shop/kinds_generated.py", "shop/schema_enums.py", "shop/strategies.py", "shop/go_style.py", "shop/pragmas.py"]) {
      assert.equal(kindOf(audit, generatedPath), "generated", generatedPath);
    }
  });

  it("keeps generators and modules that only say DO NOT EDIT or were once generated", (t) => {
    const audit = auditFiles(t, {
      // A code generator emits the header inside its output template.
      "shop/generators/python.py": `import re\n\nHEADER = """# Code generated by shop. DO NOT EDIT.\n# Generated file.\n"""\n\n\n${BRANCHING}`,
      "shop/schema.py": `# mypy: disable-error-code="assignment"\n# DO NOT EDIT THIS FILE DIRECTLY.\n# INSTEAD, edit the TypeScript schema and rebuild.\n\n${BRANCHING}`,
      "shop/startproject.py": `"""\nDjango settings for shop.\n\nGenerated by 'django-admin startproject' using Django 2.2.5.\n"""\n\n${BRANCHING}`,
      "shop/notes.py": `import os\n\n# Generated by the protocol buffer compiler.  DO NOT EDIT!\n${BRANCHING}`,
      // Hand-written modules that mention generated code and "do not edit" in other sentences.
      "shop/catalogue.py": `"""Integration catalogue.\n\nThis is the hand-written source of \`kinds_generated.py\`. Do not edit that generated file;\nedit this one and rebuild.\n"""\n\n${BRANCHING}`,
      "shop/sql_shape.py": `"""Measures the shape of the generated SQL.\n\nDo not edit the thresholds without telling the team.\n"""\n\n${BRANCHING}`,
      "shop/split_enums.py": `"""Regenerate shop/schema_enums.py. The output starts with a DO NOT EDIT banner."""\n\n${BRANCHING}`,
      "shop/handmade.py": `# This module is not generated. Do not edit without review.\n${BRANCHING}`,
      "shop/tokens.py": `"""Helpers to generate tokens. Do not edit the salts."""\n\n${BRANCHING}`,
      // A wrapped sentence that continues on a line starting with "generated".
      "shop/observability.py": `"""HogQL observability: measures the shape of the\ngenerated SQL during each pass.\n\nDo not edit the thresholds without telling the team.\n"""\n\n${BRANCHING}`,
      "shop/schema_check.py": `# Helpers that compare the hand-written schema with the\n# generated one. Do not edit the fixtures by hand.\n\n${BRANCHING}`,
      // A label line ("Note:", "TODO:") is not a pragma that starts a sentence.
      "shop/schema_note.py": `"""Schema checks.\n\nNote: compares the hand-written schema with the\ngenerated one. Do not edit the fixtures by hand.\n"""\n\n${BRANCHING}`,
      "shop/schema_todo.py": `# TODO: replace the hand-written copy with the\n# generated one; do not edit it until then.\n\n${BRANCHING}`
    });

    for (const sourcePath of ["shop/generators/python.py", "shop/schema.py", "shop/startproject.py", "shop/notes.py", "shop/catalogue.py", "shop/sql_shape.py", "shop/split_enums.py", "shop/handmade.py", "shop/tokens.py", "shop/observability.py", "shop/schema_check.py", "shop/schema_note.py", "shop/schema_todo.py"]) {
      assert.notEqual(kindOf(audit, sourcePath), "generated", sourcePath);
      assert.ok(audit.untestedCandidates.some((target) => target.path === sourcePath), `${sourcePath} stays a candidate`);
    }
  });
});
