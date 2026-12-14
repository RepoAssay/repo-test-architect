import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { adapters } from "../src/core/adapter-registry.js";
import { auditSwiftRepo } from "../src/adapters/swift/audit.js";
import { auditDetectedProjects } from "../src/core/project-auditor.js";
import { createProjectFindings } from "../src/core/project-findings.js";
import { copyTrustFixture } from "./support/non-code-evidence.js";
import { assertNoProjectTestCommand } from "./support/ownership-evidence.js";

// A shared scheme as Xcode writes it: a TestAction with one enabled testable (#310 requires a test action).
function sharedSchemeXml(testable = "AppTests", { skipped = "NO", container = "App.xcodeproj" } = {}) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Scheme LastUpgradeVersion = "1610" version = "1.7">\n   <TestAction buildConfiguration = "Debug">\n      <Testables>\n         <TestableReference skipped = "${skipped}" parallelizable = "YES">\n            <BuildableReference BuildableIdentifier = "primary" BlueprintIdentifier = "T1" BuildableName = "${testable}.xctest" BlueprintName = "${testable}" ReferencedContainer = "container:${container}"/>\n         </TestableReference>\n      </Testables>\n   </TestAction>\n</Scheme>\n`;
}

it("withholds swift test for empty, commented, or string-only package declarations", (t) => {
  for (const wrap of [() => "", text => `/* outer /* nested */\n${text}\n*/`, text => text.split("\n").map(line => `// ${line}`).join("\n"), text => `let documentation = """\n${text}\n"""`]) {
    const root = copyTrustFixture(t, "swift-spm-xctest");
    const filename = path.join(root, "Package.swift");
    fs.writeFileSync(filename, wrap(fs.readFileSync(filename, "utf8")));
    const audit = auditSwiftRepo(root);
    assert.equal(audit.profile.testCommand, undefined);
    assert.notEqual(audit.profile.confidence, "high");
    assert.ok(audit.profile.blockers.some(blocker => /package declaration/i.test(blocker)));
    assertNoProjectTestCommand(root);
  }
});

it("ignores commented SwiftPM target attributes while preserving string values", (t) => {
  const root = copyTrustFixture(t, "swift-spm-xctest");
  const baseline = auditSwiftRepo(root);
  const filename = path.join(root, "Package.swift");
  fs.writeFileSync(filename, fs.readFileSync(filename, "utf8")
    .replace('.target(name: "CheckoutCore")', '.target(/* path: "Missing", /* nested */ */ name: "CheckoutCore")')
    .replace('dependencies: ["CheckoutCore"]', '/* dependencies: ["Missing"], */ dependencies: ["CheckoutCore"]'));
  assert.deepEqual(auditSwiftRepo(root), baseline);
});

const exampleRoot = path.resolve("examples/swift-spm-xctest");
const swiftTestingRoot = path.resolve("examples/swift-spm-swift-testing");
const quickNimbleRoot = path.resolve("examples/swift-spm-quick-nimble");
const customPathsRoot = path.resolve("examples/swift-spm-custom-paths");
const alternateRootsRoot = path.resolve("examples/swift-spm-alternate-roots");
const xcodeTestPlansRoot = path.resolve("examples/swift-xcode-test-plans");
const bazelRoot = path.resolve("examples/swift-bazel-xctest");
const vaporRoot = path.resolve("examples/vapor-service-tests");
const vaporMongoRoot = path.resolve("examples/vapor-mongodb-boundaries");

describe("Swift audit adapter", () => {
  it("reports five development-only phases without changing the audit artifact", () => {
    const timings = [];
    const baseline = auditSwiftRepo(exampleRoot);
    const profiled = auditSwiftRepo(exampleRoot, {
      onPhaseTiming: (timing) => timings.push(timing)
    });

    assert.deepEqual(profiled, baseline);
    assert.deepEqual(timings.map(({ adapterId, phase }) => `${adapterId}:${phase}`), [
      "swift:traversal-and-text-read",
      "swift:project-and-build-ownership",
      "swift:source-discovery-and-index",
      "swift:test-parsing-and-index",
      "swift:evidence-classification-and-artifact"
    ]);
    assert.ok(timings.every(({ durationMs }) => Number.isFinite(durationMs) && durationMs >= 0));
    assert.equal(Object.hasOwn(profiled, "auditPhaseTimings"), false);
  });

  it("detects SwiftPM, XCTest, and static Swift conventions", () => {
    const audit = auditSwiftRepo(exampleRoot);

    assert.equal(audit.schemaVersion, "audit/v1");
    assert.deepEqual(audit.profile.languages, ["swift"]);
    assert.deepEqual(audit.profile.packageManagers, ["swiftpm"]);
    assert.deepEqual(audit.profile.testFrameworks, ["XCTest"]);
    assert.equal(audit.profile.testCommand, "swift test");
    assert.equal(audit.profile.confidence, "high");
    assert.deepEqual(audit.profile.blockers, []);
    assert.ok(audit.profile.architectures.includes("swift-package"));
    assert.ok(audit.profile.architectures.includes("swiftui"));
    assert.ok(audit.profile.architectures.includes("concurrency"));
    assert.ok(audit.profile.detectedConventions.includes("*Tests.swift files"));
    assert.ok(audit.profile.setupSignals.includes("swift package manager"));
    assert.ok(audit.profile.setupSignals.includes("swiftpm test target"));
  });

  it("separates covered logic, async service risk, DTOs, and SwiftUI views", () => {
    const audit = auditSwiftRepo(exampleRoot);

    assert.deepEqual(
      audit.coveredButRisky.map((target) => target.name),
      ["CheckoutParser"]
    );
    assert.deepEqual(
      audit.untestedCandidates.map((target) => target.name),
      ["PaymentClient"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => target.name),
      ["CheckoutView", "PaymentResponseDTO"]
    );

    const parser = audit.coveredButRisky[0];
    assert.equal(parser.kind, "pure-logic");
    assert.equal(parser.recommendedTestLevel, "unit");
    assert.deepEqual(parser.existingTestPaths, ["Tests/CheckoutCoreTests/CheckoutParserTests.swift"]);
    assert.deepEqual(parser.existingTestEvidence, [
      {
        testPath: "Tests/CheckoutCoreTests/CheckoutParserTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "called"
      }
    ]);
    assert.ok(parser.signals.includes("matching-test"));

    const client = audit.untestedCandidates[0];
    assert.equal(client.kind, "service");
    assert.ok(client.signals.includes("async-or-concurrency"));
    assert.equal(client.risk, "high");

    const view = audit.skipped.find((target) => target.name === "CheckoutView");
    assert.equal(view.kind, "ui-view");
    assert.match(view.reason, /SwiftUI views/);

    const dto = audit.skipped.find((target) => target.name === "PaymentResponseDTO");
    assert.equal(dto.kind, "dto");
    assert.match(dto.reason, /DTO-only models/);
  });

  it("can limit candidates to changed source files while keeping repo profile", () => {
    const audit = auditSwiftRepo(exampleRoot, {
      changedPaths: ["Sources/CheckoutCore/PaymentClient.swift"]
    });

    assert.deepEqual(audit.profile.testFrameworks, ["XCTest"]);
    assert.deepEqual(
      audit.untestedCandidates.map((target) => target.name),
      ["PaymentClient"]
    );
    assert.deepEqual(audit.coveredButRisky, []);
    assert.deepEqual(audit.skipped, []);
  });

  it("normalizes Windows-style changed source paths", () => {
    const audit = auditSwiftRepo(exampleRoot, {
      changedPaths: ["Sources\\CheckoutCore\\PaymentClient.swift"]
    });

    assert.deepEqual(
      audit.untestedCandidates.map((target) => target.name),
      ["PaymentClient"]
    );
  });

  it("ignores changed test files for source target selection", () => {
    const audit = auditSwiftRepo(exampleRoot, {
      changedPaths: ["Tests/CheckoutCoreTests/CheckoutParserTests.swift"]
    });

    assert.deepEqual(audit.untestedCandidates, []);
    assert.deepEqual(audit.coveredButRisky, []);
    assert.deepEqual(audit.skipped, []);
    assert.deepEqual(audit.recommended, []);
  });

  it("recognizes root-level Swift test filenames as tests", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-root-swift-test-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Flow"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 5.10
import PackageDescription
let package = Package(name: "Flow", targets: [.target(name: "Flow"), .testTarget(name: "FlowTests", dependencies: ["Flow"])])
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Flow", "Disposable.swift"),
      "public struct Disposable { public func dispose(_ isDisposed: Bool) -> Bool { if isDisposed { return false }; return true } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Disposable+CombineTests.swift"),
      "import XCTest\n@testable import Flow\nfinal class DisposableCombineTests: XCTestCase { func testDispose() { XCTAssertTrue(Disposable().dispose(false)) } }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.ok(audit.recommended.every((target) => target.path !== "Disposable+CombineTests.swift"));
    assert.deepEqual(audit.coveredButRisky[0].existingTestPaths, ["Disposable+CombineTests.swift"]);
  });

  it("withholds swift test for packages whose compiled sources import a framework that is not available on macOS", (t) => {
    // #311: swift test builds for the macOS host; UIKit-dependent packages need an xcodebuild destination.
    const blockerFor = (framework, simulator) => `Swift sources import ${framework}, which swift test cannot build on macOS; run xcodebuild test with a simulator destination such as -destination 'platform=${simulator},name=<device>' after selecting a device.`;
    const makePackage = (files, manifestTargets = "        .target(name: \"PricingKit\"),\n        .testTarget(name: \"PricingKitTests\", dependencies: [\"PricingKit\"])") => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-ios-only-package-"));
      t.after(() => fs.rmSync(root, { recursive: true, force: true }));
      const write = (relative, content) => {
        fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
        fs.writeFileSync(path.join(root, relative), content);
      };
      write("Package.swift", `// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(\n    name: "PricingKit",\n    platforms: [.iOS(.v16)],\n    targets: [\n${manifestTargets}\n    ]\n)\n`);
      write("Sources/PricingKit/PriceCalculator.swift", "import Foundation\n\npublic struct PriceCalculator {\n    public func discounted(_ price: Int, percent: Int) -> Int { price - price * percent / 100 }\n}\n");
      write("Tests/PricingKitTests/PriceCalculatorTests.swift", "import XCTest\n@testable import PricingKit\nfinal class PriceCalculatorTests: XCTestCase { func testDiscount() { XCTAssertEqual(PriceCalculator().discounted(100, percent: 10), 90) } }\n");
      for (const [relative, content] of Object.entries(files)) write(relative, content);
      return root;
    };
    const commandOf = (root) => {
      const audit = auditSwiftRepo(root);
      return { command: audit.profile.testCommand, blockers: audit.profile.blockers, diagnostics: audit.profile.diagnostics, confidence: audit.profile.confidence, covered: audit.coveredButRisky.map((target) => target.path) };
    };

    // Each framework, imported from production and from test code, with import modifiers.
    const withheld = [
      ["UIKit", "iOS Simulator", { "Sources/PricingKit/Badge.swift": "import UIKit\npublic struct Badge { public func color() -> UIColor { if Bool.random() { return .red }; return .green } }\n" }],
      ["WatchKit", "watchOS Simulator", { "Sources/PricingKit/Face.swift": "public import WatchKit\npublic struct Face { public func style() -> Int { if Bool.random() { return 1 }; return 2 } }\n" }],
      ["TVUIKit", "tvOS Simulator", { "Tests/PricingKitTests/PosterTests.swift": "import XCTest\n@preconcurrency import TVUIKit\n@testable import PricingKit\nfinal class PosterTests: XCTestCase { func testPoster() { XCTAssertTrue(true) } }\n" }],
      ["UIKit", "iOS Simulator", { "Sources/PricingKit/Color.swift": "import struct UIKit.UIColor\npublic struct Color { public func value() -> Int { if Bool.random() { return 1 }; return 0 } }\n" }],
      ["UIKit", "iOS Simulator", { "Sources/PricingKit/Debug.swift": "#if DEBUG\nimport UIKit\n#endif\npublic struct Debug { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" }],
      ["UIKit", "iOS Simulator", { "Tests/PricingKitTests/BadgeTests.swift": "import XCTest\nimport UIKit\n@testable import PricingKit\nfinal class BadgeTests: XCTestCase { func testBadge() { XCTAssertTrue(true) } }\n" }],
      ["WatchKit", "watchOS Simulator", { "Tests/PricingKitTests/FaceTests.swift": "import XCTest\n@testable import PricingKit\nimport WatchKit\nfinal class FaceTests: XCTestCase { func testFace() { XCTAssertTrue(true) } }\n" }],
      ["TVUIKit", "tvOS Simulator", { "Sources/PricingKit/Poster.swift": "import TVUIKit\npublic struct Poster { public func rows() -> Int { if Bool.random() { return 1 }; return 2 } }\n" }],
      // Negated predicates and the else branch of an unresolved condition are active on macOS.
      ["UIKit", "iOS Simulator", { "Sources/PricingKit/NotIOS.swift": "#if !os(iOS)\nimport UIKit\n#endif\npublic struct NotIOS { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" }],
      ["UIKit", "iOS Simulator", { "Sources/PricingKit/NoSimulator.swift": "#if !targetEnvironment(simulator)\nimport UIKit\n#endif\npublic struct NoSimulator { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" }],
      ["UIKit", "iOS Simulator", { "Sources/PricingKit/DebugElse.swift": "#if DEBUG\nimport Foundation\n#else\nimport UIKit\n#endif\npublic struct DebugElse { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" }],
      // A submodule or an unknown module in canImport is unresolved, so a guarded import stays active.
      ["UIKit", "iOS Simulator", { "Sources/PricingKit/Submodule.swift": "#if !canImport(AppKit.NotARealSubmodule)\nimport UIKit\n#endif\npublic struct Submodule { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" }],
      ["UIKit", "iOS Simulator", { "Sources/PricingKit/Inherited.swift": "#if !canImport(constructor)\nimport UIKit\n#endif\npublic struct Inherited { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" }]
    ];
    for (const [framework, simulator, files] of withheld) {
      const result = commandOf(makePackage(files));
      assert.equal(result.command, undefined, `${framework} via ${Object.keys(files)[0]}`);
      assert.deepEqual(result.blockers, [blockerFor(framework, simulator)]);
      assert.deepEqual(result.diagnostics.map((diagnostic) => [diagnostic.scope, diagnostic.code, diagnostic.severity]), [["command", "host-unavailable-framework", "medium"]]);
      assert.equal(result.confidence, "high", "a withheld command does not lower confidence in the source audit (#312)");
      assert.ok(result.covered.includes("Sources/PricingKit/PriceCalculator.swift"), "auditing is unaffected by the withheld command");
    }

    // Imports that do not reach the macOS build keep swift test.
    const kept = {
      "portable baseline": {},
      "block comment and string literal": { "Sources/PricingKit/Notes.swift": "/*\nimport UIKit\n*/\npublic struct Notes { public func text() -> String { if Bool.random() { return \"import UIKit\" }; return \"\" } }\n" },
      "canImport guard with portable fallback": { "Sources/PricingKit/Platform.swift": "#if canImport(UIKit)\nimport UIKit\npublic typealias PlatformColor = UIColor\n#else\nimport Foundation\npublic typealias PlatformColor = Int\n#endif\npublic struct Platform { public func make() -> Int { if Bool.random() { return 1 }; return 0 } }\n" },
      "os guard combined with ||": { "Sources/PricingKit/Device.swift": "#if os(iOS) || os(tvOS)\nimport UIKit\n#elseif os(macOS)\nimport AppKit\n#endif\npublic struct Device { public func kind() -> Int { if Bool.random() { return 1 }; return 0 } }\n" },
      "mac catalyst guard": { "Sources/PricingKit/Catalyst.swift": "#if targetEnvironment(macCatalyst)\nimport UIKit\n#endif\npublic struct Catalyst { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" },
      "negated canImport with a UIKit else branch": { "Sources/PricingKit/Fallback.swift": "#if !canImport(UIKit)\nimport AppKit\n#else\nimport UIKit\n#endif\npublic struct Fallback { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" },
      "macOS branch with a trailing else": { "Sources/PricingKit/Host.swift": "#if os(macOS)\nimport AppKit\n#else\nimport UIKit\n#endif\npublic struct Host { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" },
      "elseif macOS with a trailing else": { "Sources/PricingKit/Chain.swift": "#if os(iOS)\nimport UIKit\n#elseif os(macOS)\nimport AppKit\n#else\nimport UIKit\n#endif\npublic struct Chain { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" },
      "os guard combined with && and parentheses": { "Sources/PricingKit/Mixed.swift": "#if (os(iOS) || os(tvOS)) && !DEBUG\nimport UIKit\n#endif\npublic struct Mixed { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" },
      "multiline string literal": { "Sources/PricingKit/Banner.swift": "public struct Banner {\n    public func text() -> String {\n        let body = \"\"\"\n        import UIKit\n        \"\"\"\n        if Bool.random() { return body }; return \"\"\n    }\n}\n" },
      "SwiftUI only": { "Sources/PricingKit/Screen.swift": "import SwiftUI\npublic struct Screen { public func title() -> String { if Bool.random() { return \"a\" }; return \"b\" } }\n" },
      "snippet outside the package targets": { "Snippets/Demo.swift": "import UIKit\nlet color = UIColor.red\n" }
    };
    for (const [label, files] of Object.entries(kept)) {
      const result = commandOf(makePackage(files));
      assert.equal(result.command, "swift test", label);
      assert.deepEqual(result.blockers, [], label);
    }

    // A file the manifest excludes from its target is not compiled.
    const excluded = commandOf(makePackage(
      { "Sources/PricingKit/iOS.swift": "import UIKit\npublic struct IOSOnly { public func on() -> Bool { if Bool.random() { return true }; return false } }\n" },
      "        .target(name: \"PricingKit\", exclude: [\"iOS.swift\"]),\n        .testTarget(name: \"PricingKitTests\", dependencies: [\"PricingKit\"])"
    ));
    assert.equal(excluded.command, "swift test");
    assert.deepEqual(excluded.blockers, []);

    // Test files the manifest excludes, or leaves out of an explicit sources list, are not compiled either.
    const uiTest = { "Tests/PricingKitTests/BadgeUITests.swift": "import XCTest\nimport UIKit\nfinal class BadgeUITests: XCTestCase { func testBadge() { XCTAssertTrue(true) } }\n" };
    const excludedTest = commandOf(makePackage(uiTest, "        .target(name: \"PricingKit\"),\n        .testTarget(name: \"PricingKitTests\", dependencies: [\"PricingKit\"], exclude: [\"BadgeUITests.swift\"])"));
    assert.equal(excludedTest.command, "swift test", "excluded test file");
    assert.deepEqual(excludedTest.blockers, [], "excluded test file");
    const omittedTest = commandOf(makePackage(uiTest, "        .target(name: \"PricingKit\"),\n        .testTarget(name: \"PricingKitTests\", dependencies: [\"PricingKit\"], sources: [\"PriceCalculatorTests.swift\"])"));
    assert.equal(omittedTest.command, "swift test", "test file omitted from explicit sources");
    assert.deepEqual(omittedTest.blockers, [], "test file omitted from explicit sources");

    // Bazel precedence is untouched: a swift_test rule still selects bazel even when UIKit is imported.
    const bazel = commandOf(makePackage({
      "MODULE.bazel": "module(name = \"pricing\")\n",
      "BUILD.bazel": "swift_library(name = \"PricingKit\", srcs = glob([\"Sources/PricingKit/*.swift\"]))\nswift_test(name = \"PricingKitTests\", srcs = glob([\"Tests/PricingKitTests/*.swift\"]), deps = [\":PricingKit\"])\n",
      "Sources/PricingKit/Badge.swift": "import UIKit\npublic struct Badge { public func color() -> Int { if Bool.random() { return 1 }; return 0 } }\n"
    }));
    assert.equal(bazel.command, "bazel test //...");
  });

  it("excludes common vendored and checked-out Swift dependency roots", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-dependencies-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "CheckoutCore"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CheckoutCoreTests"), { recursive: true });
    for (const dependencyRoot of ["Pods", "Carthage/Checkouts", "SourcePackages/checkouts", ".symlinks/plugins", "Vendor", "vendor"]) {
      fs.mkdirSync(path.join(root, dependencyRoot, "RemoteSDK"), { recursive: true });
      fs.writeFileSync(
        path.join(root, dependencyRoot, "RemoteSDK", "RemotePaymentClient.swift"),
        "struct RemotePaymentClient { func charge(_ value: Int) async throws -> Bool { if value > 0 { return true }; return false } }\n"
      );
      fs.writeFileSync(
        path.join(root, dependencyRoot, "RemoteSDK", "RemotePaymentClientTests.swift"),
        "import Quick\nfinal class RemotePaymentClientTests: QuickSpec {}\n"
      );
    }
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(name: "Checkout", targets: [.target(name: "CheckoutCore"), .testTarget(name: "CheckoutCoreTests", dependencies: ["CheckoutCore"])])
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "CheckoutCore", "CheckoutService.swift"),
      "struct CheckoutService { func validate(_ value: Int) -> Bool { if value > 0 { return true }; return false } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CheckoutCoreTests", "CheckoutServiceTests.swift"),
      "import XCTest\n@testable import CheckoutCore\nfinal class CheckoutServiceTests: XCTestCase { func testValidate() { XCTAssertTrue(CheckoutService().validate(1)) } }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.profile.testFrameworks, ["XCTest"]);
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["Sources/CheckoutCore/CheckoutService.swift"]);
    assert.ok(audit.recommended.every((target) => !/^(?:Pods|Carthage|SourcePackages|\.symlinks|Vendor|vendor)\//.test(target.path)));
    assert.ok(audit.skipped.every((target) => !/^(?:Pods|Carthage|SourcePackages|\.symlinks|Vendor|vendor)\//.test(target.path)));
  });

  it("skips common generated Swift source shapes without relying on loose name matches", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-generated-swift-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const directory of ["Sources/Core/Generated", "Sources/Core/DerivedSources", "Sources/Core/Services", "Tests/CoreTests"]) {
      fs.mkdirSync(path.join(root, directory), { recursive: true });
    }
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(name: "Core", targets: [.target(name: "Core"), .testTarget(name: "CoreTests", dependencies: ["Core"])])
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Generated", "APIClient.swift"),
      "struct HandGeneratedService { func validate(_ value: Int) -> Bool { false } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "DerivedSources", "Routes.swift"),
      "func generatedRoutes() -> [String] { [\"/checkout\"] }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Checkout.pb.swift"),
      "struct CheckoutMessage { let id: String }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "R.generated.swift"),
      "enum R { static let checkout = \"checkout\" }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Assets.swift"),
      "// Generated using SwiftGen — https://github.com/SwiftGen/SwiftGen\nstruct Assets { static let checkout = \"checkout\" }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Services", "HandGeneratedService.swift"),
      "struct HandGeneratedService { func validate(_ value: Int) -> Bool { if value > 0 { return true }; return false } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "CoreTests.swift"),
      "import XCTest\n@testable import Core\nfinal class CoreTests: XCTestCase { func testValidate() { XCTAssertTrue(HandGeneratedService().validate(1)) } }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), [
      "Sources/Core/Services/HandGeneratedService.swift"
    ]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "Tests/CoreTests/CoreTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
    assert.deepEqual(
      audit.skipped.filter((target) => target.kind === "generated").map((target) => target.path).sort(),
      [
        "Sources/Core/Assets.swift",
        "Sources/Core/Checkout.pb.swift",
        "Sources/Core/DerivedSources/Routes.swift",
        "Sources/Core/Generated/APIClient.swift",
        "Sources/Core/R.generated.swift"
      ]
    );
    assert.ok(audit.skipped.filter((target) => target.kind === "generated").every((target) => target.signals.includes("generated-code")));
  });

  it("detects mixed Swift and Objective-C Apple projects without inventing a test command", () => {
    const audit = auditSwiftRepo(path.resolve("examples/apple-xcode-mixed"));

    assert.deepEqual(audit.profile.languages, ["objective-c", "swift"]);
    assert.deepEqual(audit.profile.packageManagers, ["xcodebuild"]);
    assert.deepEqual(audit.profile.testFrameworks, []);
    assert.equal(audit.profile.testCommand, undefined);
    assert.ok(audit.profile.architectures.includes("apple-xcode"));
    assert.ok(audit.profile.architectures.includes("swiftui"));
    // A project with no tests at all has a test-infrastructure gap, not an audit blocker (#312).
    assert.ok(!audit.profile.blockers.includes("No supported Swift test framework detected."));
    assert.ok(!audit.profile.blockers.includes("No runnable Swift test command detected from Package.swift or Xcode project/workspace markers."));
    assert.ok(audit.profile.diagnostics.some((diagnostic) => diagnostic.scope === "test-infrastructure" && diagnostic.code === "missing-test-target"));
    assert.deepEqual(
      audit.skipped.map((target) => target.name),
      ["CheckoutView", "LegacyPaymentClient"]
    );
  });

  it("detects Swift Testing package conventions", () => {
    const audit = auditSwiftRepo(swiftTestingRoot);

    assert.deepEqual(audit.profile.languages, ["swift"]);
    assert.deepEqual(audit.profile.packageManagers, ["swiftpm"]);
    assert.deepEqual(audit.profile.testFrameworks, ["Swift Testing"]);
    assert.equal(audit.profile.testCommand, "swift test");
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.setupSignals.includes("swift package manager"));
    assert.ok(audit.profile.setupSignals.includes("swiftpm test target"));
    assert.deepEqual(
      audit.coveredButRisky.map((target) => target.name),
      ["DiscountValidator"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => target.name),
      ["PriceResponseDTO"]
    );
  });

  it("audits the checked-in Quick and Nimble SwiftPM fixture", () => {
    const audit = auditSwiftRepo(quickNimbleRoot);

    assert.deepEqual(audit.profile.languages, ["swift"]);
    assert.deepEqual(audit.profile.packageManagers, ["swiftpm"]);
    assert.deepEqual(audit.profile.testFrameworks, ["Nimble", "Quick"]);
    assert.equal(audit.profile.testCommand, "swift test");
    assert.equal(audit.profile.confidence, "high");
    assert.deepEqual(audit.profile.blockers, []);
    assert.ok(audit.profile.setupSignals.includes("quick test support"));
    assert.ok(audit.profile.setupSignals.includes("nimble assertion support"));
    assert.ok(audit.profile.setupSignals.includes("swiftpm test target"));

    assert.deepEqual(
      audit.coveredButRisky.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["StockValidator:pure-logic:unit"]
    );
    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["StockFormatter:pure-logic:unit"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => `${target.name}:${target.kind}`),
      ["StockResponseDTO:dto"]
    );

    const validator = audit.coveredButRisky[0];
    assert.ok(validator.signals.includes("matching-test"));
    assert.deepEqual(validator.existingTestPaths, ["Tests/InventoryRulesTests/StockValidatorTests.swift"]);
  });

  it("qualifies Quick spec evidence by SwiftPM target ownership", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-target-evidence-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Core"), { recursive: true });
    fs.mkdirSync(path.join(root, "Sources", "UI"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CoreSpecs"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "MultiTarget",
    dependencies: [
        .package(url: "https://github.com/Quick/Quick.git", from: "7.0.0")
    ],
    targets: [
        .target(name: "Core"),
        .target(name: "UI"),
        .testTarget(
            name: "CoreSpecs",
            dependencies: [
                "Core",
                .product(name: "Quick", package: "Quick")
            ]
        )
    ]
)
`
    );
    fs.writeFileSync(path.join(root, "Sources", "Core", "Parser.swift"), "func parse(_ value: String) -> String { if value.isEmpty { return \"missing\" }; return value }\n");
    fs.writeFileSync(path.join(root, "Sources", "UI", "Parser.swift"), "func parse(_ value: String) -> String { if value.isEmpty { return \"empty\" }; return value }\n");
    fs.writeFileSync(
      path.join(root, "Tests", "CoreSpecs", "ParserSpec.swift"),
      `import Quick
@testable import Core

final class ParserSpec: QuickSpec {
    override class func spec() {}
}
`
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.profile.testFrameworks, ["Quick"]);
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["Sources/Core/Parser.swift"]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["Sources/UI/Parser.swift"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "Tests/CoreSpecs/ParserSpec.swift",
        kind: "filename-convention",
        strength: "naming"
      }
    ]);
  });

  it("does not match generic Swift filenames across unowned build fixtures", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-generic-name-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "examples", "client"), { recursive: true });
    fs.mkdirSync(path.join(root, "test", "fixtures"), { recursive: true });
    fs.writeFileSync(path.join(root, "examples", "client", "main.swift"), "func launchClient(_ enabled: Bool) -> String { enabled ? \"on\" : \"off\" }\n");
    fs.writeFileSync(
      path.join(root, "test", "fixtures", "main.swift"),
      "import XCTest\nfinal class FixtureTests: XCTestCase { func testFixture() { XCTAssertTrue(true) } }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.coveredButRisky, []);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["examples/client/main.swift"]);
  });

  it("merges version-specific manifests and helper-wrapped targets without auditing aliases or auxiliary projects", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swiftpm-ownership-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const directory of [
      "Core",
      "UI",
      "Sources/Core",
      "Tests/CoreTests",
      "DemoApp/DemoApp.xcodeproj",
      "Core.playground/Sources"
    ]) {
      fs.mkdirSync(path.join(root, directory), { recursive: true });
    }
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 5.8
import PackageDescription

extension Target {
    static func wrappedTarget(name: String, dependencies: [Target.Dependency]) -> Target {
        .target(name: name, dependencies: dependencies)
    }
}

let package = Package(
    name: "WrappedTargets",
    targets: [.wrappedTarget(name: "Core", dependencies: [])]
)
`
    );
    fs.writeFileSync(
      path.join(root, "Package@swift-5.9.swift"),
      `// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "WrappedTargets",
    targets: [
        .target(name: "Core"),
        .target(name: "UI"),
        .testTarget(name: "CoreTests", dependencies: ["Core"])
    ]
)
`
    );
    fs.writeFileSync(path.join(root, "Core", "Parser.swift"), "public func parse(_ value: String) -> String { value.isEmpty ? \"missing\" : value }\n");
    fs.writeFileSync(path.join(root, "UI", "Parser.swift"), "public func parse(_ value: String) -> String { value.isEmpty ? \"empty\" : value }\n");
    fs.symlinkSync(path.join("..", "..", "Core", "Parser.swift"), path.join(root, "Sources", "Core", "Parser.swift"));
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "ParserTests.swift"),
      "import XCTest\n@testable import Core\nfinal class ParserTests: XCTestCase { func testParse() { XCTAssertEqual(parse(\"\"), \"missing\") } }\n"
    );
    fs.writeFileSync(path.join(root, "DemoApp", "Demo.swift"), "func demoBranch(_ value: Bool) -> String { value ? \"yes\" : \"no\" }\n");
    fs.writeFileSync(path.join(root, "Core.playground", "Sources", "Scratch.swift"), "func scratch(_ value: Bool) -> Bool { !value }\n");

    const audit = auditSwiftRepo(root);

    assert.ok(audit.profile.setupSignals.includes("swiftpm version-specific manifest"));
    assert.ok(audit.profile.setupSignals.includes("swiftpm helper target declaration"));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["Core/Parser.swift"]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["UI/Parser.swift"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestPaths, ["Tests/CoreTests/ParserTests.swift"]);
    assert.ok(!audit.recommended.some((target) => target.path.startsWith("Sources/") || target.path.startsWith("DemoApp/") || target.path.includes(".playground/")));
  });

  it("falls back to conventional SwiftPM module ownership for computed target arrays", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swiftpm-computed-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const directory of ["Sources/Core", "Sources/UI", "Tests/CoreTests"]) {
      fs.mkdirSync(path.join(root, directory), { recursive: true });
    }
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription

let modules = ["Core", "UI"]
let targets = modules.map { Target.target(name: $0) }
let package = Package(name: "ComputedTargets", targets: targets)
`
    );
    fs.writeFileSync(path.join(root, "Sources", "Core", "Parser.swift"), "public func parse(_ value: String) -> String { value.isEmpty ? \"missing\" : value }\n");
    fs.writeFileSync(path.join(root, "Sources", "UI", "Parser.swift"), "public func parse(_ value: String) -> String { value.isEmpty ? \"empty\" : value }\n");
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "ParserTests.swift"),
      "import XCTest\n@testable import Core\nfinal class ParserTests: XCTestCase { func testParse() { XCTAssertEqual(parse(\"\"), \"missing\") } }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["Sources/Core/Parser.swift"]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["Sources/UI/Parser.swift"]);
  });

  it("keeps external SwiftPM products separate from local target dependencies", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swiftpm-product-ownership-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const directory of ["Sources/Core", "Sources/UI", "Tests/RemoteCollisionTests", "Verification/UI"]) {
      fs.mkdirSync(path.join(root, directory), { recursive: true });
    }
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "DependencyOwnership",
    dependencies: [
        .package(url: "https://example.com/remote-core.git", from: "1.0.0")
    ],
    targets: [
        .target(name: "Core"),
        .target(name: "UI"),
        .testTarget(
            name: "RemoteCollisionTests",
            dependencies: [
                .product(
                    name: "Core",
                    package: "remote-core",
                    condition: .when(platforms: [.macOS, .iOS])
                ) // external, not the local Core target
            ]
        ),
        .testTarget(
            name: "UIChecks",
            dependencies: [
                .byName(name: "UI", condition: .when(platforms: [.macOS, .iOS]))
            ],
            path: "Verification/UI"
        )
    ]
)
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Parser.swift"),
      "public struct Parser { public init() {}; public func parse(_ value: String) -> String { if value.isEmpty { return \"missing\" }; return value } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "UI", "Renderer.swift"),
      "public struct Renderer { public init() {}; public func render(_ value: String) -> String { if value.isEmpty { return \"empty\" }; return value } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "RemoteCollisionTests", "BehaviorTests.swift"),
      "import XCTest\nimport RemoteCore\nfinal class BehaviorTests: XCTestCase { func testParse() { XCTAssertEqual(Parser().parse(\"value\"), \"value\") } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Verification", "UI", "BehaviorTests.swift"),
      "import XCTest\nfinal class BehaviorTests: XCTestCase { func testRender() { XCTAssertEqual(Renderer().render(\"value\"), \"value\") } }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["Sources/UI/Renderer.swift"]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["Sources/Core/Parser.swift"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "Verification/UI/BehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
  });

  it("uses custom SwiftPM paths, sources, excludes, and test dependencies", () => {
    const audit = auditSwiftRepo(customPathsRoot);

    assert.deepEqual(audit.profile.packageManagers, ["swiftpm"]);
    assert.equal(audit.profile.testCommand, "swift test");
    assert.ok(audit.profile.setupSignals.includes("swiftpm custom target path"));
    assert.ok(audit.profile.setupSignals.includes("swiftpm explicit sources"));
    assert.ok(audit.profile.existingTestLocations.includes("Verification/Core/Parser"));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), [
      "Modules/CheckoutCore/Parsing/CheckoutParser.swift"
    ]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), [
      "Modules/CheckoutUI/CheckoutParser.swift",
      "Modules/CheckoutCore/Networking/PaymentClient.swift"
    ]);
    assert.ok(!audit.recommended.some((target) => target.path.includes("LegacyGateway.swift")));
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "Verification/Core/Parser/CheckoutBehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      },
      {
        testPath: "Verification/Core/Parser/CheckoutParserTests.swift",
        kind: "filename-convention",
        strength: "naming"
      }
    ]);
  });

  it("discovers SwiftPM targets in Source, src, and srcs search roots", () => {
    const audit = auditSwiftRepo(alternateRootsRoot);

    assert.equal(audit.profile.testCommand, "swift test");
    assert.ok(audit.profile.setupSignals.includes("swiftpm alternate source root"));
    assert.ok(audit.profile.existingTestLocations.includes("srcs/CheckoutCoreChecks"));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), [
      "Source/CheckoutCore/CheckoutParser.swift"
    ]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "srcs/CheckoutCoreChecks/CheckoutBehavior.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path).sort(), [
      "src/CheckoutSupport/RetryPolicy.swift",
      "srcs/CheckoutFormatting/PriceFormatter.swift"
    ]);
  });

  it("maps SwiftPM macro ownership and defers package plugin implementations", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swiftpm-macro-plugin-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const directory of ["Sources/CheckoutMacros", "Sources/CheckoutKit", "Plugins/SchemaPlugin", "Tests/CheckoutMacrosTests"]) {
      fs.mkdirSync(path.join(root, directory), { recursive: true });
    }
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 5.9
import PackageDescription
import CompilerPluginSupport

let package = Package(
    name: "CheckoutKit",
    targets: [
        .macro(name: "CheckoutMacros"),
        .target(name: "CheckoutKit", dependencies: ["CheckoutMacros"]),
        .plugin(name: "SchemaPlugin", capability: .buildTool()),
        .testTarget(name: "CheckoutMacrosTests", dependencies: [.target(name: "CheckoutMacros")])
    ]
)
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "CheckoutMacros", "CheckoutMacro.swift"),
      "public struct CheckoutMacro { public init() {}; public func expand(_ value: Bool) -> String { if value { return \"yes\" }; return \"no\" } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "CheckoutKit", "Checkout.swift"),
      "public struct Checkout { public let id: String }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "CheckoutKit", "CheckoutMacroDeclaration.swift"),
      "@attached(member, names: named(validate)) public macro CheckoutValidated() = #externalMacro(module: \"CheckoutMacros\", type: \"CheckoutMacro\")\n"
    );
    fs.writeFileSync(
      path.join(root, "Plugins", "SchemaPlugin", "SchemaPlugin.swift"),
      "@main struct SchemaPlugin { func createBuildCommands(_ enabled: Bool) -> [String] { if enabled { return [\"generate\"] }; return [] } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CheckoutMacrosTests", "MacroExpansionTests.swift"),
      "import XCTest\n@testable import CheckoutMacros\nfinal class MacroExpansionTests: XCTestCase { func testMacroType() { XCTAssertNotNil(CheckoutMacro.self) } }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, "swift test");
    assert.ok(audit.profile.setupSignals.includes("swiftpm macro target"));
    assert.ok(audit.profile.setupSignals.includes("swiftpm plugin target"));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["Sources/CheckoutMacros/CheckoutMacro.swift"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "Tests/CheckoutMacrosTests/MacroExpansionTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
    assert.deepEqual(
      audit.skipped.filter((target) => target.kind === "swiftpm-plugin").map((target) => target.path),
      ["Plugins/SchemaPlugin/SchemaPlugin.swift"]
    );
    assert.deepEqual(
      audit.skipped.filter((target) => target.kind === "macro-declaration").map((target) => target.path),
      ["Sources/CheckoutKit/CheckoutMacroDeclaration.swift"]
    );
  });

  it("uses Bazel swift_test ownership for separately located test sources", () => {
    const audit = auditSwiftRepo(bazelRoot);

    assert.deepEqual(audit.profile.packageManagers, ["bazel"]);
    assert.deepEqual(audit.profile.testFrameworks, ["XCTest"]);
    assert.equal(audit.profile.testCommand, "bazel test //...");
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.architectures.includes("bazel-swift"));
    assert.ok(audit.profile.detectedConventions.includes("Bazel swift_test targets"));
    assert.ok(audit.profile.setupSignals.includes("bazel swift_test target"));
    assert.ok(audit.profile.existingTestLocations.includes("verification"));
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path), ["Core/PaymentClient.swift"]);
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["Core/CheckoutParser.swift"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "verification/CheckoutParserTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "called"
      }
    ]);
  });

  it("keeps Swift symbol evidence target-qualified and ignores comments, strings, and declarations", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-symbols-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Core"), { recursive: true });
    fs.mkdirSync(path.join(root, "Sources", "UI"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CoreTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(targets: [
    .target(name: "Core"),
    .target(name: "UI"),
    .testTarget(name: "CoreTests", dependencies: ["Core"])
])
`
    );
    fs.writeFileSync(path.join(root, "Sources", "Core", "Parser.swift"), "public struct Parser { public init() {}; public func parse(_ value: String) -> String { if value.isEmpty { return \"missing\" }; return value } }\n");
    fs.writeFileSync(path.join(root, "Sources", "UI", "Parser.swift"), "public struct Parser { public init() {}; public func parse(_ value: String) -> String { if value.isEmpty { return \"empty\" }; return value } }\n");
    fs.writeFileSync(path.join(root, "Sources", "Core", "Ghost.swift"), "public struct Ghost { public init() {}; public func load(_ value: Bool) -> Bool { if value { return true }; return false } }\n");
    fs.writeFileSync(path.join(root, "Sources", "Core", "Shadow.swift"), "public struct Shadow { public init() {}; public func load(_ value: Bool) -> Bool { if value { return true }; return false } }\n");
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "BehaviorTests.swift"),
      `import XCTest
@testable import Core

private struct Shadow {}

final class BehaviorTests: XCTestCase {
    func testParser() {
        _ = Parser()
        _ = "Ghost()"
        // Ghost()
    }
}
`
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["Sources/Core/Parser.swift"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "Tests/CoreTests/BehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "called"
      }
    ]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.path).sort(), [
      "Sources/Core/Ghost.swift",
      "Sources/Core/Shadow.swift",
      "Sources/UI/Parser.swift"
    ]);
  });

  it("does not credit test-local shadows or same-named member calls as source symbols", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-member-evidence-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Core"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CoreTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(targets: [
    .target(name: "Core"),
    .testTarget(name: "CoreTests", dependencies: ["Core"])
])
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Formatter.swift"),
      "public func format(_ value: String) -> String { if value.isEmpty { return \"missing\" }; return value }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Normalizer.swift"),
      "public func normalize(_ value: String) -> String { if value.isEmpty { return \"missing\" }; return value }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Shadow.swift"),
      "public struct Shadow { public init() {}; public func evaluate(_ value: Bool) -> Bool { if value { return true }; return false } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "BehaviorTests.swift"),
      `import XCTest
@testable import Core

private struct Shadow {
    let value: Bool
}

private struct TestFormatter {
    func format(_ value: String) -> String { value }
}

final class BehaviorTests: XCTestCase {
    func testLocalHelpers() {
        XCTAssertTrue(Shadow(value: true).value)
        XCTAssertEqual(TestFormatter().format("value"), "value")
    }

    func testTopLevelFunction() {
        XCTAssertEqual(normalize("value"), "value")
    }
}
`
    );

    const audit = auditSwiftRepo(root);
    const normalizer = audit.coveredButRisky.find((target) => target.name === "Normalizer");

    assert.deepEqual(audit.untestedCandidates.map((target) => target.name).sort(), ["Formatter", "Shadow"]);
    assert.deepEqual(normalizer.existingTestEvidence, [
      {
        testPath: "Tests/CoreTests/BehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
  });

  it("keeps a test extension of a source type distinct from a test-local shadow", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-extension-shadow-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Core"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CoreTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(targets: [
    .target(name: "Core"),
    .testTarget(name: "CoreTests", dependencies: ["Core"])
])
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Extended.swift"),
      "public struct Extended { public init() {}; public func value(_ flag: Bool) -> Int { flag ? 1 : 0 } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Shadow.swift"),
      "public struct Shadow { public init() {}; public func value(_ flag: Bool) -> Int { flag ? 1 : 0 } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "BehaviorTests.swift"),
      `import Testing
@testable import Core

extension Extended {
    static var fixture: Self { Extended() }
}

private struct Shadow {}

@Test func usesExtendedFixture() {
    #expect(Extended.fixture.value(true) == 1)
}
`
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.coveredButRisky.map((target) => target.name), ["Extended"]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "Tests/CoreTests/BehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.name), ["Shadow"]);
  });

  it("credits a unique static extension member through an explicit receiver", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-extension-evidence-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Core"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CoreTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(targets: [
    .target(name: "Core"),
    .testTarget(name: "CoreTests", dependencies: ["Core"])
])
`
    );
    fs.writeFileSync(path.join(root, "Sources", "Core", "Checkout.swift"), "public struct Checkout {}\n");
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Checkout+Normalization.swift"),
      `extension Checkout {
    public static func normalized(_ value: String) -> String {
        if value.isEmpty { return "missing" }
        return value
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Checkout+Sanitization.swift"),
      `extension Checkout {
    public static func sanitized(_ value: String) -> String {
        if value.isEmpty { return "missing" }
        return value
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "CheckoutBehaviorTests.swift"),
      `import Testing
@testable import Core

@Test func normalizesCheckoutValues() {
    #expect(Checkout.normalized("") == "missing")
}

@Test func sanitizesCheckoutValues() {
    _ = Checkout.sanitized("value")
}
`
    );

    const audit = auditSwiftRepo(root);
    const normalization = audit.coveredButRisky.find((target) => target.name === "Checkout+Normalization");
    const sanitization = audit.coveredButRisky.find((target) => target.name === "Checkout+Sanitization");

    assert.deepEqual(normalization.existingTestEvidence, [
      {
        testPath: "Tests/CoreTests/CheckoutBehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
    assert.deepEqual(sanitization.existingTestEvidence, [
      {
        testPath: "Tests/CoreTests/CheckoutBehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "called"
      }
    ]);
  });

  it("does not guess between overloaded extension members or a test-local receiver", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-ambiguous-extension-evidence-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Core"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CoreTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(targets: [
    .target(name: "Core"),
    .testTarget(name: "CoreTests", dependencies: ["Core"])
])
`
    );
    fs.writeFileSync(path.join(root, "Sources", "Core", "Receipt.swift"), "public struct Receipt {}\n");
    fs.writeFileSync(path.join(root, "Sources", "Core", "Payment.swift"), "public struct Payment {}\n");
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Receipt+Formatting.swift"),
      "extension Receipt { public static func formatted(_ value: String) -> String { if value.isEmpty { return \"missing\" }; return value } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Receipt+LegacyFormatting.swift"),
      "extension Receipt { public static func formatted(_ value: Int) -> String { if value < 0 { return \"invalid\" }; return String(value) } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Payment+Validation.swift"),
      "extension Payment { public static func validated(_ value: Bool) -> Bool { if value { return true }; return false } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "BehaviorTests.swift"),
      `import XCTest
@testable import Core

private enum Payment {
    static func validated(_ value: Bool) -> Bool { value }
}

final class BehaviorTests: XCTestCase {
    func testLocalBehavior() {
        XCTAssertEqual(Receipt.formatted("value"), "value")
        XCTAssertTrue(Payment.validated(true))
    }
}
`
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.coveredButRisky, []);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.name).sort(), [
      "Payment+Validation",
      "Receipt+Formatting",
      "Receipt+LegacyFormatting"
    ]);
  });

  it("credits unique instance extension members through direct constructor receivers and constructor-bound locals", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-instance-extension-evidence-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Core"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CoreTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(targets: [
    .target(name: "Core"),
    .testTarget(name: "CoreTests", dependencies: ["Core"])
])
`
    );
    for (const type of ["Checkout", "Receipt", "Shipment", "Payment"]) {
      fs.writeFileSync(
        path.join(root, "Sources", "Core", `${type}.swift`),
        `public struct ${type} { public let value: String; public init(value: String) { self.value = value } }\n`
      );
    }
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Checkout+Normalization.swift"),
      "extension Checkout { public func normalized() -> String { if value.isEmpty { return \"missing\" }; return value } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Receipt+Serialization.swift"),
      "extension Receipt { public func serialized() -> String { if value.isEmpty { return \"missing\" }; return value } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Shipment+Tracking.swift"),
      "extension Shipment { public func tracked() -> Bool { if value.isEmpty { return false }; return true } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Payment+Validation.swift"),
      "extension Payment { public func validated() -> Bool { if value.isEmpty { return false }; return true } }\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "BehaviorTests.swift"),
      `import Testing
@testable import Core

private struct Payment {
    let value: String
    func validated() -> Bool { true }
}

private func makeValue(fallback: String) -> String { fallback }

@Test func directInstanceExtensionCalls() {
    #expect(Checkout(value: makeValue(fallback: "value")).normalized() == "value")
    _ = Receipt(value: "value").serialized()
}

@Test func inferredAndLocalReceiversStayUncredited() {
    let shipment = Shipment(value: "value")
    #expect(shipment.tracked())
    #expect(Payment(value: "value").validated())
}
`
    );

    const audit = auditSwiftRepo(root);
    const normalization = audit.coveredButRisky.find((target) => target.name === "Checkout+Normalization");
    const serialization = audit.coveredButRisky.find((target) => target.name === "Receipt+Serialization");

    assert.deepEqual(normalization.existingTestEvidence, [
      {
        testPath: "Tests/CoreTests/BehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
    assert.deepEqual(serialization.existingTestEvidence, [
      {
        testPath: "Tests/CoreTests/BehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "called"
      }
    ]);
    // #317: a local bound directly to a constructor result carries its receiver type.
    const tracking = audit.coveredButRisky.find((target) => target.name === "Shipment+Tracking");
    assert.deepEqual(tracking.existingTestEvidence, [
      {
        testPath: "Tests/CoreTests/BehaviorTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
    // A test-local type shadowing the receiver still blocks crediting.
    assert.deepEqual(
      audit.untestedCandidates
        .filter((target) => target.name.includes("+"))
        .map((target) => target.name)
        .sort(),
      ["Payment+Validation"]
    );
  });

  it("keeps extension-member crediting exact: direct receivers, isolated initializers, and no leaks through other bindings", (t) => {
    // #317 review: each rule must be provable on its own and must not credit through parameters,
    // chained results, multi-line chains, colliding file names or ambiguous initializers.
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-extension-guards-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const write = (relative, content) => {
      fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
      fs.writeFileSync(path.join(root, relative), content);
    };
    write("Package.swift", "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"Core\", targets: [.target(name: \"Core\"), .testTarget(name: \"CoreTests\", dependencies: [\"Core\"])])\n");
    for (const type of ["Ticket", "Badge", "Coupon", "Token"]) {
      write(`Sources/Core/${type}.swift`, `public struct ${type} {\n    public let value: String\n    public init(value: String) { self.value = value }\n}\n`);
    }
    // Failable initializers in the type bodies allow `Type(...)!.member()` and `Type(...)?.member()` receivers.
    for (const type of ["Shipment", "Receipt"]) {
      write(`Sources/Core/${type}.swift`, `public struct ${type} {\n    public let value: String\n    public init(value: String) { self.value = value }\n    public init?(code: String) { if code.isEmpty { return nil }; self.value = code }\n}\n`);
    }
    write("Sources/Core/Parcel.swift", "public struct Parcel {\n    public let value: String\n    public init(value: String) { self.value = value }\n    public func asTicket() -> Ticket { Ticket(value: value) }\n}\n");
    // Direct receivers with ! and ? after the constructor.
    write("Sources/Core/Shipment+Tracking.swift", "extension Shipment { public func tracked() -> Bool { if value.isEmpty { return false }; return true } }\n");
    write("Sources/Core/Receipt+Serialization.swift", "extension Receipt { public func serialized() -> String { if value.isEmpty { return \"missing\" }; return value } }\n");
    // Same-named member on two receivers: chained and multi-line results must credit neither.
    write("Sources/Core/Parcel+Weight.swift", "extension Parcel { public func measured() -> Int { if value.isEmpty { return 0 }; return value.count } }\n");
    write("Sources/Core/Ticket+Weight.swift", "extension Ticket { public func measured() -> Int { if value.isEmpty { return 1 }; return value.count + 1 } }\n");
    // Parameter leak: a local bound in one test shares its name with a parameter elsewhere.
    write("Sources/Core/Badge+Rendering.swift", "extension Badge { public func rendered() -> String { if value.isEmpty { return \"-\" }; return value.uppercased() } }\n");
    // Initializer-only evidence, and an ambiguous initializer first label.
    write("Sources/Core/Coupon+Parsing.swift", "extension Coupon {\n    public init?(code: String) {\n        guard !code.isEmpty else { return nil }\n        self.init(value: code)\n    }\n}\n");
    write("Sources/Core/Token+Parsing.swift", "extension Token {\n    public init?(value: String, format: String) {\n        guard !value.isEmpty, !format.isEmpty else { return nil }\n        self.init(value: value)\n    }\n}\n");
    // File-name collision: the exact name keeps its test; the normalized one gets nothing from it.
    write("Sources/Core/URLUtils.swift", "public struct URLUtils { public func used() -> Bool { if Bool.random() { return true }; return false } }\n");
    write("Sources/Core/URL+Utils.swift", "import Foundation\npublic extension URL { func trimmedPath() -> String { if path.isEmpty { return \"/\" }; return path } }\n");

    write("Tests/CoreTests/DirectReceiverTests.swift", "import XCTest\n@testable import Core\nfinal class DirectReceiverTests: XCTestCase {\n    func testBang() { XCTAssertTrue(Shipment(code: \"v\")!.tracked()) }\n    func testOptionalChain() { XCTAssertEqual(Receipt(code: \"v\")?.serialized(), \"v\") }\n}\n");
    write("Tests/CoreTests/ChainedResultTests.swift", "import XCTest\n@testable import Core\nfinal class ChainedResultTests: XCTestCase {\n    func testChainedSameLine() {\n        let ticket = Parcel(value: \"v\").asTicket()\n        XCTAssertEqual(ticket.measured(), 2)\n    }\n    func testChainedNextLine() {\n        let other = Parcel(value: \"w\")\n            .asTicket()\n        XCTAssertEqual(other.measured(), 2)\n    }\n}\n");
    write("Tests/CoreTests/ParameterLeakTests.swift", "import XCTest\n@testable import Core\nfinal class ParameterLeakTests: XCTestCase {\n    func testBinding() {\n        let badge = Badge(value: \"v\")\n        XCTAssertEqual(badge.value, \"v\")\n    }\n    func testParameter(badge: Token = Token(value: \"t\")) {\n        XCTAssertEqual(badge.rendered(), \"T\")\n    }\n}\n");
    // Two-token parameters, multi-line closure parameter lists and tuple loop variables also shadow a name.
    write("Sources/Core/Crate+Sealing.swift", "extension Crate { public func sealed() -> Bool { if value.isEmpty { return false }; return true } }\n");
    write("Sources/Core/Crate.swift", "public struct Crate {\n    public let value: String\n    public init(value: String) { self.value = value }\n}\n");
    write("Tests/CoreTests/ShadowLeakTests.swift", "import XCTest\n@testable import Core\nfinal class ShadowLeakTests: XCTestCase {\n    func testBinding() {\n        let item = Crate(value: \"v\")\n        XCTAssertEqual(item.value, \"v\")\n    }\n    func check(with item: Token) {\n        XCTAssertTrue(item.sealed())\n    }\n    func testClosure() {\n        let run: (Token, Int) -> Void = { item,\n            _ in\n            XCTAssertTrue(item.sealed())\n        }\n        run(Token(value: \"t\"), 1)\n    }\n    func testLoop() {\n        for (index, item) in [Token(value: \"a\")].enumerated() where index >= 0 {\n            XCTAssertTrue(item.sealed())\n        }\n    }\n    func testBacktickParameter() {\n        let run: (Int, Token) -> Void = { `in`, item in\n            XCTAssertTrue(item.sealed())\n        }\n        run(1, Token(value: \"t\"))\n    }\n}\n");
    // A closure parameter whose name merely starts with `in`, quoted or not, must not end the header early either.
    write("Tests/CoreTests/EmojiQuotedShadowTests.swift", "import XCTest\n@testable import Core\nfinal class EmojiQuotedShadowTests: XCTestCase {\n    func testBinding() {\n        let item = Crate(value: \"e\")\n        XCTAssertEqual(item.value, \"e\")\n    }\n    func testQuotedPrefixParameter() {\n        let run: (Int, Token) -> Void = { `in🐶`, item in\n            XCTAssertTrue(item.sealed())\n        }\n        run(1, Token(value: \"t\"))\n    }\n}\n");
    write("Tests/CoreTests/EmojiPlainShadowTests.swift", "import XCTest\n@testable import Core\nfinal class EmojiPlainShadowTests: XCTestCase {\n    func testBinding() {\n        let item = Crate(value: \"p\")\n        XCTAssertEqual(item.value, \"p\")\n    }\n    func testPrefixParameter() {\n        let run: (Int, Token) -> Void = { in🐶, item in\n            XCTAssertTrue(item.sealed())\n        }\n        run(1, Token(value: \"t\"))\n    }\n}\n");
    // Swift accepts a non-breaking space (U+00A0) as whitespace, so `in` followed by one is still the keyword.
    write("Tests/CoreTests/NbspShadowTests.swift", "import XCTest\n@testable import Core\nfinal class NbspShadowTests: XCTestCase {\n    func testBinding() {\n        let item = Crate(value: \"n\")\n        XCTAssertEqual(item.value, \"n\")\n    }\n    func testNonBreakingSpace() {\n        let run: (Token) -> Void = { item in XCTAssertTrue(item.sealed()) }\n        run(Token(value: \"t\"))\n    }\n}\n");
    // A quoted parameter that shares the binding's name shadows it too (kept in its own file so the case stands alone).
    write("Tests/CoreTests/QuotedShadowTests.swift", "import XCTest\n@testable import Core\nfinal class QuotedShadowTests: XCTestCase {\n    func testBinding() {\n        let item = Crate(value: \"q\")\n        XCTAssertEqual(item.value, \"q\")\n    }\n    func testQuotedParameter() {\n        let run: (Token, Int) -> Void = { `item`, _ in\n            XCTAssertTrue(item.sealed())\n        }\n        run(Token(value: \"t\"), 1)\n    }\n}\n");
    write("Tests/CoreTests/InitializerTests.swift", "import XCTest\n@testable import Core\nfinal class InitializerTests: XCTestCase {\n    func testCoupon() { XCTAssertNotNil(Coupon(code: \"SAVE\")) }\n    func testToken() { XCTAssertNotNil(Token(value: \"t\", format: \"f\")) }\n}\n");
    write("Tests/CoreTests/URLUtilsTests.swift", "import XCTest\n@testable import Core\nfinal class URLUtilsTests: XCTestCase { func testUsed() { _ = URLUtils().used() } }\n");

    const audit = auditSwiftRepo(root);
    const evidence = (name) => (audit.coveredButRisky.find((target) => target.name === name) ?? { existingTestEvidence: [] }).existingTestEvidence
      .map((entry) => `${path.posix.basename(entry.testPath)}:${entry.kind}:${entry.usage ?? entry.strength}`);

    assert.deepEqual(evidence("Shipment+Tracking"), ["DirectReceiverTests.swift:swift-symbol-reference:asserted"], "Type(...)!.member() is a direct receiver");
    assert.deepEqual(evidence("Receipt+Serialization"), ["DirectReceiverTests.swift:swift-symbol-reference:asserted"], "Type(...)?.member() is a direct receiver");
    assert.deepEqual(evidence("Coupon+Parsing"), ["InitializerTests.swift:swift-symbol-reference:asserted"], "initializer label alone credits the extension file");
    assert.deepEqual(evidence("Token+Parsing"), [], "an extension initializer sharing its first label with the type's own initializer stays ambiguous");
    assert.deepEqual(evidence("Parcel+Weight"), [], "a chained result is not bound to the constructor type");
    assert.deepEqual(evidence("Ticket+Weight"), [], "a same-named member on the chained type is not credited either");
    assert.deepEqual(evidence("Badge+Rendering"), [], "a name used as a parameter elsewhere never binds");
    assert.deepEqual(evidence("Crate+Sealing"), [], "two-token parameters, multi-line closure parameters, tuple loop variables, closure parameters named `in` or starting with it, a header ending in `in` plus a non-breaking space, and a quoted parameter sharing the name shadow the binding");
    assert.deepEqual(evidence("URLUtils"), ["URLUtilsTests.swift:swift-symbol-reference:called"], "the exact-name file keeps its test (here through its type symbol)");
    assert.deepEqual(evidence("URL+Utils"), [], "the normalized basename does not share a colliding test");
  });

  it("links Type+Feature extension files to their tests by member, initializer, and normalized file name", (t) => {
    // #317: extension files on foreign or separately declared types reported untested.
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-extension-files-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Utilities", "Extensions"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "UtilitiesTests", "Utils"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"Utilities\", targets: [.target(name: \"Utilities\"), .testTarget(name: \"UtilitiesTests\", dependencies: [\"Utilities\"])])\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Utilities", "URL+Utils.swift"),
      "import Foundation\n\npublic extension URL {\n    func adding(queryItem name: String, value: String?) -> URL {\n        guard var components = URLComponents(url: self, resolvingAgainstBaseURL: false) else { return self }\n        components.queryItems = (components.queryItems ?? []) + [URLQueryItem(name: name, value: value)]\n        return components.url ?? self\n    }\n}\n"
    );
    fs.writeFileSync(path.join(root, "Sources", "Utilities", "Activity.swift"), "public struct Activity {\n    public let id: String\n    public init(id: String) { self.id = id }\n}\n");
    fs.writeFileSync(
      path.join(root, "Sources", "Utilities", "Extensions", "Activity+DeepLink.swift"),
      "import Foundation\n\npublic extension Activity {\n    init?(deepLink: URL) {\n        guard let id = deepLink.host, !id.isEmpty else { return nil }\n        self.init(id: id)\n    }\n    func toDeepLink() -> URL { URL(string: \"app://\\(id)\")! }\n}\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Utilities", "Extensions", "URL+DebugWebViewHost.swift"),
      "import Foundation\n\npublic extension URL {\n    func applyingDebugWebViewHost(_ host: String?) -> URL {\n        guard let host, var components = URLComponents(url: self, resolvingAgainstBaseURL: false) else { return self }\n        components.host = host\n        return components.url ?? self\n    }\n}\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Utilities", "Extensions", "URL+Reassigned.swift"),
      "import Foundation\n\npublic extension URL {\n    func reassignedProbe(_ flag: Bool) -> Bool {\n        if flag { return absoluteString.isEmpty }\n        return false\n    }\n}\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "UtilitiesTests", "URLUtilsTests.swift"),
      "import XCTest\n@testable import Utilities\n\nfinal class URLUtilsTests: XCTestCase {\n    func testAddingQueryItem() {\n        let url = URL(string: \"https://example.com\")!\n        XCTAssertEqual(url.adding(queryItem: \"a\", value: \"1\").query, \"a=1\")\n    }\n}\n"
    );
    fs.writeFileSync(
      path.join(root, "Tests", "UtilitiesTests", "ActivitiesTests.swift"),
      "import XCTest\n@testable import Utilities\n\nfinal class ActivitiesTests: XCTestCase {\n    func testDeepLinkRoundTrip() {\n        let activity = Activity(deepLink: URL(string: \"app://abc\")!)\n        XCTAssertEqual(activity?.toDeepLink().host, \"abc\")\n    }\n}\n"
    );
    // Only the normalized file name links this one: the receiver is a parameter, not a bound local.
    fs.writeFileSync(
      path.join(root, "Tests", "UtilitiesTests", "Utils", "URLDebugWebViewHostTests.swift"),
      "import XCTest\n@testable import Utilities\n\nfinal class URLDebugWebViewHostTests: XCTestCase {\n    private func check(_ url: URL) -> String? { url.applyingDebugWebViewHost(\"debug.local\").host }\n    func testHost() { XCTAssertEqual(check(URL(string: \"https://e.com\")!), \"debug.local\") }\n}\n"
    );
    // A reassigned local and a chained constructor result do not bind a receiver.
    fs.writeFileSync(
      path.join(root, "Tests", "UtilitiesTests", "ReceiverBindingTests.swift"),
      "import XCTest\n@testable import Utilities\n\nfinal class ReceiverBindingTests: XCTestCase {\n    func testReassigned() {\n        var probe = URL(string: \"https://a.com\")!\n        probe = makeOther()\n        XCTAssertFalse(probe.reassignedProbe(true))\n    }\n    func testChained() {\n        let query = URL(string: \"https://a.com\")!.query\n        XCTAssertNil(query)\n    }\n    private func makeOther() -> URL { URL(string: \"https://b.com\")! }\n}\n"
    );

    const audit = auditSwiftRepo(root);
    const evidence = (name) => (audit.coveredButRisky.find((target) => target.name === name) ?? { existingTestEvidence: [] }).existingTestEvidence;

    assert.deepEqual(evidence("URL+Utils"), [{ testPath: "Tests/UtilitiesTests/URLUtilsTests.swift", kind: "swift-symbol-reference", strength: "referenced", usage: "asserted" }]);
    assert.deepEqual(evidence("Activity+DeepLink"), [{ testPath: "Tests/UtilitiesTests/ActivitiesTests.swift", kind: "swift-symbol-reference", strength: "referenced", usage: "asserted" }]);
    assert.deepEqual(evidence("URL+DebugWebViewHost"), [{ testPath: "Tests/UtilitiesTests/Utils/URLDebugWebViewHostTests.swift", kind: "filename-convention", strength: "naming" }]);
    assert.deepEqual(audit.untestedCandidates.map((target) => target.name), ["URL+Reassigned"]);
  });

  it("does not credit concrete Swift implementations from protocol-only test references", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-protocol-evidence-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "Core"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CoreTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(targets: [
    .target(name: "Core"),
    .testTarget(name: "CoreTests", dependencies: ["Core"])
])
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "AccessibilityPermissionService.swift"),
      `protocol AccessibilityTrustProviding: AnyObject {
    var isTrusted: Bool { get }
}

final class AccessibilityPermissionService: AccessibilityTrustProviding {
    var isTrusted = false
    func refresh() { if !isTrusted { isTrusted = true } }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "PopupService.swift"),
      `protocol PopupPresenting: AnyObject { func show() }
final class PopupService: PopupPresenting {
    private(set) var isVisible = false
    func show() { if !isVisible { isVisible = true } }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "ProcessControlling.swift"),
      `protocol ProcessControlling: AnyObject {
    func switchDevice(to uid: String?, sourceDeviceDead: Bool)
}

extension ProcessControlling {
    // Callers should test the concrete conformer if it owns runtime behavior.
    func switchDevice(to uid: String?) {
        switchDevice(to: uid, sourceDeviceDead: false)
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "BehaviorTests.swift"),
      `@testable import Core
import Testing

final class MockAccessibilityTrustProvider: AccessibilityTrustProviding {
    var isTrusted = true
}

@Test func popupShows() {
    let popup = PopupService()
    popup.show()
    #expect(popup.isVisible)
}
`
    );

    const audit = auditSwiftRepo(root);
    const accessibility = audit.untestedCandidates.find((target) => target.name === "AccessibilityPermissionService");
    const popup = audit.coveredButRisky.find((target) => target.name === "PopupService");
    const protocolContract = audit.skipped.find((target) => target.name === "ProcessControlling");

    assert.equal(accessibility.kind, "service");
    assert.deepEqual(accessibility.existingTestPaths, []);
    assert.equal(popup.kind, "service");
    assert.equal(popup.existingTestEvidence[0].usage, "called");
    assert.equal(protocolContract.kind, "protocol-contract");
    assert.deepEqual(protocolContract.signals, ["protocol-declaration"]);
  });

  it("detects Vapor service routes without inventing missing test conventions", () => {
    const audit = auditSwiftRepo(vaporRoot);

    assert.deepEqual(audit.profile.languages, ["swift"]);
    assert.deepEqual(audit.profile.packageManagers, ["swiftpm"]);
    assert.deepEqual(audit.profile.testFrameworks, []);
    assert.equal(audit.profile.testCommand, undefined);
    assert.equal(audit.profile.confidence, "medium");
    assert.ok(audit.profile.architectures.includes("swift-package"));
    assert.ok(audit.profile.architectures.includes("vapor"));
    assert.ok(audit.profile.setupSignals.includes("vapor dependency"));
    assert.ok(audit.profile.setupSignals.includes("swiftpm executable target"));
    assert.deepEqual(audit.profile.blockers, []);
    assert.deepEqual(audit.profile.diagnostics.map((diagnostic) => [diagnostic.scope, diagnostic.code, diagnostic.severity]), [["test-infrastructure", "missing-test-target", "medium"]]);
    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["UserRoutes:http-route:integration", "UserService:service:unit"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => target.name),
      ["configure", "routes", "UserResponseDTO"]
    );
  });

  it("detects XCTVapor test support and separates middleware from routes", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-vapor-"));
    fs.mkdirSync(path.join(root, "Sources", "App", "Controllers"), { recursive: true });
    fs.mkdirSync(path.join(root, "Sources", "App", "Middleware"), { recursive: true });
    fs.mkdirSync(path.join(root, "Sources", "App", "Models"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "AppTests"), { recursive: true });

    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "App",
    dependencies: [
        .package(url: "https://github.com/vapor/vapor.git", from: "4.100.0")
    ],
    targets: [
        .executableTarget(
            name: "App",
            dependencies: [
                .product(name: "Vapor", package: "vapor")
            ]
        ),
        .testTarget(
            name: "AppTests",
            dependencies: [
                .target(name: "App"),
                .product(name: "XCTVapor", package: "vapor")
            ]
        )
    ]
)
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Controllers", "HomeController.swift"),
      `import Vapor

struct HomeController: RouteCollection {
    func boot(routes: RoutesBuilder) throws {
        routes.get("hello", use: hello)
    }

    func hello(_ req: Request) async throws -> String {
        "Hello"
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Middleware", "AuthMiddleware.swift"),
      `import Vapor

struct AuthMiddleware: AsyncMiddleware {
    func respond(to request: Request, chainingTo next: AsyncResponder) async throws -> Response {
        try await next.respond(to: request)
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Models", "User.swift"),
      `import Fluent
import Vapor

final class User: Model, Content, @unchecked Sendable {
    static let schema = "users"

    @ID(key: .id)
    var id: UUID?

    @Field(key: "email")
    var email: String

    init() {}
}

extension User {
    struct Migration: AsyncMigration {
        func prepare(on database: Database) async throws {
            try await database.schema("users").id().field("email", .string, .required).create()
        }

        func revert(on database: Database) async throws {
            try await database.schema("users").delete()
        }
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Models", "UserResponseDTO.swift"),
      `import Vapor

struct UserResponseDTO: Content {
    var id: UUID?
    var email: String?
    var displayName: String?
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "configure.swift"),
      `import Vapor

public func configure(_ app: Application) throws {
    if Environment.get("PORT") != nil {
        app.http.server.configuration.hostname = "0.0.0.0"
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Tests", "AppTests", "AppTests.swift"),
      `@testable import App
import XCTVapor
import Testing

@Test("hello route")
func helloRoute() async throws {}
`
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.profile.testFrameworks, ["Swift Testing", "XCTVapor"]);
    assert.equal(audit.profile.testCommand, "swift test");
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.setupSignals.includes("vapor dependency"));
    assert.ok(audit.profile.setupSignals.includes("xctvapor test support"));

    assert.deepEqual(
      audit.untestedCandidates.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      ["AuthMiddleware:http-middleware:integration", "HomeController:http-route:integration"]
    );

    const lifecycle = audit.skipped.find((target) => target.name === "configure");
    assert.equal(lifecycle.kind, "vapor-lifecycle");
    assert.ok(lifecycle.signals.includes("vapor-lifecycle"));

    assert.deepEqual(
      audit.skipped
        .filter((target) => target.name === "User" || target.name === "UserResponseDTO")
        .map((target) => `${target.name}:${target.kind}:${target.signals.join(",")}`),
      ["User:persistence-model:fluent-model", "UserResponseDTO:dto:dto-only"]
    );
  });

  it("prioritizes MongoDB query and write boundaries in Vapor apps", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-mongo-"));
    fs.mkdirSync(path.join(root, "Sources", "App", "Controllers"), { recursive: true });
    fs.mkdirSync(path.join(root, "Sources", "App", "Jobs"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "AppTests"), { recursive: true });

    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "App",
    dependencies: [
        .package(url: "https://github.com/vapor/vapor.git", from: "4.100.0"),
        .package(url: "https://github.com/vapor/fluent-mongo-driver.git", from: "1.4.0")
    ],
    targets: [
        .executableTarget(
            name: "App",
            dependencies: [
                .product(name: "Vapor", package: "vapor"),
                .product(name: "FluentMongoDriver", package: "fluent-mongo-driver")
            ]
        ),
        .testTarget(name: "AppTests", dependencies: [.target(name: "App")])
    ]
)
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Controllers", "PriceController.swift"),
      `import Vapor
import MongoKitten
import BSON
import FluentMongoDriver

struct PriceController: RouteCollection {
    func boot(routes: RoutesBuilder) throws {
        routes.get("prices") { req async throws -> [PriceChange] in
            let database = req.db(.mongo)
            guard let database = database as? MongoDatabaseRepresentable else { throw Abort(.internalServerError) }
            let collection = database.raw["price_changes"]
            let pipeline: [Document] = [
                ["$group": Document(dictionaryLiteral: ("_id", "$card_id"), ("latestPrice", Document(dictionaryLiteral: ("$push", "$price"))))],
                ["$project": Document(dictionaryLiteral: ("_id", 0), ("top10", Document(dictionaryLiteral: ("$slice", ["$latestPrice", 10] as Document)))]
            ]
            return try await collection.aggregate([.init(documents: pipeline)]).decode(PriceChange.self).allResults()
        }
    }
}

struct PriceChange: Content {
    let cardId: String
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Controllers", "SearchController.swift"),
      `import Vapor
import Fluent
import FluentMongoDriver

struct SearchController: RouteCollection {
    func boot(routes: RoutesBuilder) throws {
        routes.get("search") { req async throws -> [Card] in
            let query = try req.query.get(String.self, at: "query")
            let regexPattern = ".*\\(NSRegularExpression.escapedPattern(for: query)).*"
            var queryDocument = Document()
            queryDocument["name"]["$regex"] = regexPattern
            return try await Card.query(on: req.db(.mongo))
                .filter(.custom(queryDocument))
                .sort(\\.$name, .ascending)
                .limit(25)
                .all()
        }
    }
}

struct Card: Content {
    let name: String
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Jobs", "PriceHistoryJob.swift"),
      `import Vapor
import FluentMongoDriver

struct PriceHistoryJob {
    func run(app: Application, history: CardPriceHistory) async throws {
        if let existing = try await CardPriceHistory.query(on: app.db(.mongo)).first() {
            try await existing.update(on: app.db(.mongo))
        } else {
            try await history.create(on: app.db(.mongo))
        }
    }
}

final class CardPriceHistory {}
`
    );
    fs.writeFileSync(
      path.join(root, "Tests", "AppTests", "AppTests.swift"),
      `import Testing
@testable import App

@Test func smoke() {}
`
    );

    const audit = auditSwiftRepo(root);

    assert.ok(audit.profile.architectures.includes("mongodb"));
    assert.ok(audit.profile.setupSignals.includes("fluent orm"));
    assert.ok(audit.profile.setupSignals.includes("mongodb database driver"));

    const price = audit.recommended.find((target) => target.name === "PriceController");
    assert.equal(price.kind, "http-route");
    assert.equal(price.riskReductionScore, 9);
    assert.ok(price.signals.includes("mongodb-aggregation"));
    assert.ok(price.signals.includes("database-access"));
    assert.ok(price.reasons.includes("aggregation pipeline semantics"));

    const search = audit.recommended.find((target) => target.name === "SearchController");
    assert.equal(search.kind, "http-route");
    assert.ok(search.signals.includes("mongodb-dynamic-filter"));
    assert.ok(search.signals.includes("fluent-query"));
    assert.ok(search.signals.includes("pagination-or-sort"));

    const job = audit.recommended.find((target) => target.name === "PriceHistoryJob");
    assert.equal(job.kind, "data-access");
    assert.equal(job.recommendedTestLevel, "integration");
    assert.ok(job.signals.includes("mongodb-write"));
    assert.ok(job.signals.includes("database-write"));
  });

  it("does not mistake ordinary reactive filters and sorting for MongoDB access", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-reactive-swift-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "ReactiveFeature"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "ReactiveFeatureTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 5.10
import PackageDescription
let package = Package(name: "ReactiveFeature", targets: [.target(name: "ReactiveFeature"), .testTarget(name: "ReactiveFeatureTests", dependencies: ["ReactiveFeature"])])
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "ReactiveFeature", "SearchPipeline.swift"),
      `import Foundation
struct SearchPipeline {
    func values(_ input: [String]) -> [String] {
        if input.isEmpty { return [] }
        input.filter { !$0.isEmpty }.sorted().filter { NSRegularExpression.escapedPattern(for: $0).count > 1 }
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Tests", "ReactiveFeatureTests", "SmokeTests.swift"),
      "import XCTest\nfinal class SmokeTests: XCTestCase {}\n"
    );

    const audit = auditSwiftRepo(root);
    const pipeline = audit.recommended.find((target) => target.name === "SearchPipeline");

    assert.ok(!audit.profile.architectures.includes("mongodb"));
    assert.equal(pipeline.kind, "utility");
    assert.ok(pipeline.signals.every((signal) => !signal.startsWith("mongodb-") && signal !== "pagination-or-sort"));
  });

  it("audits the checked-in Vapor MongoDB boundary fixture", () => {
    const audit = auditSwiftRepo(vaporMongoRoot);

    assert.deepEqual(audit.profile.testFrameworks, ["Swift Testing", "VaporTesting"]);
    assert.equal(audit.profile.testCommand, "swift test");
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.architectures.includes("mongodb"));
    assert.ok(audit.profile.architectures.includes("vapor"));
    assert.ok(audit.profile.architectures.includes("database-persistence"));
    assert.ok(audit.profile.setupSignals.includes("fluent orm"));
    assert.ok(audit.profile.setupSignals.includes("mongodb database driver"));
    assert.ok(audit.profile.setupSignals.includes("vapor testing support"));

    assert.deepEqual(
      audit.recommended.map((target) => `${target.name}:${target.kind}:${target.recommendedTestLevel}`),
      [
        "PriceController:http-route:integration",
        "PriceHistoryJob:data-access:integration",
        "SearchController:http-route:integration"
      ]
    );

    const price = audit.recommended.find((target) => target.name === "PriceController");
    assert.ok(price.signals.includes("mongodb-aggregation"));
    assert.ok(price.reasons.includes("aggregation pipeline semantics"));

    const search = audit.recommended.find((target) => target.name === "SearchController");
    assert.ok(search.signals.includes("mongodb-dynamic-filter"));
    assert.ok(search.signals.includes("pagination-or-sort"));

    const job = audit.recommended.find((target) => target.name === "PriceHistoryJob");
    assert.ok(job.signals.includes("mongodb-write"));
    assert.ok(job.signals.includes("database-write"));
    assert.deepEqual(audit.skipped, []);
  });

  it("detects VaporTesting and all official Fluent database drivers without ranking imports alone", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-fluent-drivers-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "App", "Repositories"), { recursive: true });
    fs.mkdirSync(path.join(root, "Sources", "App", "Models"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "AppTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(
    name: "App",
    dependencies: [
        .package(url: "https://github.com/vapor/vapor.git", from: "4.110.1"),
        .package(url: "https://github.com/vapor/fluent-postgres-driver.git", from: "2.0.0"),
        .package(url: "https://github.com/vapor/fluent-mysql-driver.git", from: "4.0.0"),
        .package(url: "https://github.com/vapor/fluent-sqlite-driver.git", from: "4.0.0"),
        .package(url: "https://github.com/vapor/fluent-mongo-driver.git", from: "1.0.0")
    ],
    targets: [
        .target(name: "App", dependencies: [
            .product(name: "Vapor", package: "vapor"),
            .product(name: "FluentPostgresDriver", package: "fluent-postgres-driver"),
            .product(name: "FluentMySQLDriver", package: "fluent-mysql-driver"),
            .product(name: "FluentSQLiteDriver", package: "fluent-sqlite-driver"),
            .product(name: "FluentMongoDriver", package: "fluent-mongo-driver")
        ]),
        .testTarget(name: "AppTests", dependencies: [.target(name: "App"), .product(name: "VaporTesting", package: "vapor")])
    ]
)
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "DatabaseImports.swift"),
      "import FluentPostgresDriver\nimport FluentMySQLDriver\nimport FluentSQLiteDriver\nimport FluentMongoDriver\n"
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Repositories", "UserRepository.swift"),
      `import Fluent
import FluentPostgresDriver

struct UserRepository {
    func activeUsers(on database: any Database) async throws -> [User] {
        try await database.transaction { db in
            try await User.query(on: db).filter(\\.$isActive == true).sort(\\.$name).limit(25).all()
        }
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Repositories", "AuditRepository.swift"),
      `import SQLKit
import FluentMySQLDriver

struct AuditRepository {
    func recent(on database: any SQLDatabase) async throws {
        try await database.raw(SQLQueryString("SELECT * FROM audit_log ORDER BY created_at DESC LIMIT 10")).run()
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Models", "User.swift"),
      `import Fluent
final class User: Model {
    static let schema = "users"
    @ID(key: .id) var id: UUID?
    @Field(key: "is_active") var isActive: Bool
    @Field(key: "name") var name: String
    init() {}
}
`
    );
    fs.writeFileSync(
      path.join(root, "Tests", "AppTests", "AppTests.swift"),
      "@testable import App\nimport Testing\nimport VaporTesting\n@Test func appBoots() {}\n"
    );

    const audit = auditSwiftRepo(root);
    const repository = audit.recommended.find((target) => target.name === "UserRepository");
    const rawRepository = audit.recommended.find((target) => target.name === "AuditRepository");

    assert.deepEqual(audit.profile.testFrameworks, ["Swift Testing", "VaporTesting"]);
    assert.equal(audit.profile.testCommand, "swift test");
    assert.ok(audit.profile.architectures.includes("database-persistence"));
    for (const driver of ["mongodb", "mysql", "postgresql", "sqlite"]) {
      assert.ok(audit.profile.architectures.includes(driver));
      assert.ok(audit.profile.setupSignals.includes(`${driver} database driver`));
    }
    assert.ok(audit.profile.setupSignals.includes("fluent orm"));
    assert.ok(audit.profile.setupSignals.includes("vapor testing support"));
    assert.ok(audit.recommended.every((target) => target.name !== "DatabaseImports"));
    assert.equal(repository.kind, "data-access");
    assert.ok(repository.signals.includes("database-access"));
    assert.ok(repository.signals.includes("fluent-query"));
    assert.ok(repository.signals.includes("database-transaction"));
    assert.ok(repository.signals.includes("database-driver-postgresql"));
    assert.ok(repository.signals.includes("pagination-or-sort"));
    assert.equal(rawRepository.kind, "data-access");
    assert.ok(rawRepository.signals.includes("raw-sql"));
    assert.ok(rawRepository.signals.includes("database-driver-mysql"));
  });

  it("keeps Vapor controller helpers and collection operations out of route and database-write signals", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-vapor-signal-noise-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Sources", "App", "Controllers"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "AppTests"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription
let package = Package(
    name: "App",
    dependencies: [
        .package(url: "https://github.com/vapor/vapor.git", from: "4.110.1"),
        .package(url: "https://github.com/vapor/fluent-postgres-driver.git", from: "2.0.0")
    ],
    targets: [
        .target(name: "App", dependencies: [
            .product(name: "Vapor", package: "vapor"),
            .product(name: "FluentPostgresDriver", package: "fluent-postgres-driver")
        ]),
        .testTarget(name: "AppTests", dependencies: ["App"])
    ]
)
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Controllers", "PackageController.swift"),
      `import Vapor
enum PackageController {
    static func show(req: Request) async throws -> String { "ok" }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "App", "Controllers", "PackageController+PackageResult.swift"),
      `import Fluent
import Vapor
extension PackageController {
    struct PackageResult {
        static func query(on database: Database) async throws -> [Package] {
            // A dependency allowlist may mention MongoKitten without making this a MongoDB boundary.
            var filters: Set<String> = []
            filters.insert("active")
            _ = HTML.raw("<p>safe</p>")
            return try await Package.query(on: database).filter(\\.$isActive == true).all()
        }
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Tests", "AppTests", "AppTests.swift"),
      "@testable import App\nimport Testing\n@Test func appBoots() {}\n"
    );

    const audit = auditSwiftRepo(root);
    const route = audit.recommended.find((target) => target.name === "PackageController");
    const helper = audit.recommended.find((target) => target.name === "PackageController+PackageResult");

    assert.equal(route.kind, "http-route");
    assert.equal(helper.kind, "data-access");
    assert.ok(helper.signals.includes("database-read"));
    assert.ok(!helper.signals.includes("database-write"));
    assert.ok(!helper.signals.includes("raw-sql"));
    assert.ok(!helper.signals.includes("database-driver-mongodb"));
    assert.ok(!audit.profile.architectures.includes("mongodb"));
  });

  it("classifies common Swift utility sub-kinds", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-subkinds-"));
    fs.mkdirSync(path.join(root, "Sources", "Core", "Worker"), { recursive: true });
    fs.mkdirSync(path.join(root, "Sources", "Core", "Persistence"), { recursive: true });
    fs.mkdirSync(path.join(root, "Sources", "Core", "Networking"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "CoreTests"), { recursive: true });

    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "Core",
    targets: [
        .target(name: "Core"),
        .testTarget(name: "CoreTests", dependencies: ["Core"])
    ]
)
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Persistence", "KeychainStorage.swift"),
      `import Foundation
import Security

public class KeychainStorage {
    public func save<T: Codable>(_ value: T, forKey key: String) throws {
        let data = try JSONEncoder().encode(value)
        let query: [String: Any] = [kSecAttrAccount as String: key, kSecValueData as String: data]
        let status = SecItemAdd(query as CFDictionary, nil)
        guard status == errSecSuccess else { throw StorageError.failed }
    }
}

enum StorageError: Error { case failed }
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Worker", "AccountWorker.swift"),
      `public actor AccountWorker {
    func login(username: String, password: String) async -> String {
        await Task.yield()
        return username + password
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Networking", "URLBuilder.swift"),
      `import Foundation

struct URLBuilder {
    func buildURL(baseURI: String, path: String) -> URL {
        guard var components = URLComponents(string: baseURI) else { preconditionFailure("bad base") }
        let formattedPath = path.hasPrefix("/") ? path : "/\\(path)"
        components.path = components.path.appending(formattedPath)
        guard let url = components.url else { preconditionFailure("bad url") }
        return url
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Core", "Networking", "APIError.swift"),
      `public enum APIError: Error {
    case serverError(statusCode: Int)
    case notFound

    var localizedDescription: String {
        switch self {
        case .serverError(let statusCode):
            return "Server error \\(statusCode)"
        case .notFound:
            return "Not found"
        }
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Tests", "CoreTests", "CoreTests.swift"),
      `import Testing
@testable import Core

@Test func smoke() {}
`
    );

    const audit = auditSwiftRepo(root);
    const byName = new Map(audit.recommended.map((target) => [target.name, target]));

    assert.equal(byName.get("KeychainStorage").kind, "storage");
    assert.ok(byName.get("KeychainStorage").signals.includes("encoding-or-decoding"));
    assert.equal(byName.get("AccountWorker").kind, "command-or-worker");
    assert.ok(byName.get("AccountWorker").signals.includes("async-or-concurrency"));
    assert.equal(byName.get("URLBuilder").kind, "query-builder");
    assert.equal(byName.get("APIError").kind, "error-mapping");
  });

  it("audits Xcode app source folders outside SwiftPM Sources roots", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-xcode-"));
    fs.mkdirSync(path.join(root, "SampleApp.xcodeproj"), { recursive: true });
    fs.mkdirSync(path.join(root, "SampleApp.xcodeproj", "xcshareddata", "xcschemes"), { recursive: true });
    fs.mkdirSync(path.join(root, "SampleApp", "Services"), { recursive: true });
    fs.mkdirSync(path.join(root, "SampleApp", "Views"), { recursive: true });
    fs.mkdirSync(path.join(root, "SampleAppTests"), { recursive: true });
    fs.mkdirSync(path.join(root, "SampleAppUITests"), { recursive: true });

    fs.writeFileSync(
      path.join(root, "SampleApp.xcodeproj", "project.pbxproj"),
      `// !$*UTF8*$!
{
  archiveVersion = 1;
  objectVersion = 77;
}
`
    );
    fs.writeFileSync(
      path.join(root, "SampleApp.xcodeproj", "xcshareddata", "xcschemes", "SampleApp.xcscheme"),
      sharedSchemeXml("SampleAppTests", { container: "SampleApp.xcodeproj" })
    );
    fs.writeFileSync(
      path.join(root, "SampleApp", "Services", "SessionService.swift"),
      `import Foundation

struct SessionService {
    func isExpired(_ date: Date, now: Date) -> Bool {
        date < now
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "SampleApp", "Views", "LoginView.swift"),
      `import SwiftUI

struct LoginView: View {
    var body: some View {
        Text("Login")
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "SampleAppTests", "SessionServiceTests.swift"),
      `import XCTest

final class SessionServiceTests: XCTestCase {
    func testExpired() {}
}
`
    );
    fs.writeFileSync(
      path.join(root, "SampleAppUITests", "SampleAppUITests.swift"),
      `import XCTest

final class SampleAppUITests: XCTestCase {
    func testLaunch() {}
}
`
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.profile.packageManagers, ["xcodebuild"]);
    assert.deepEqual(audit.profile.testFrameworks, ["XCTest"]);
    assert.equal(audit.profile.testCommand, "xcodebuild test -project SampleApp.xcodeproj -scheme SampleApp");
    assert.ok(audit.profile.setupSignals.includes("xcode shared scheme"));
    assert.ok(audit.profile.detectedConventions.includes("*UITests folders"));
    assert.ok(audit.profile.existingTestLocations.includes("SampleAppTests"));
    assert.ok(audit.profile.existingTestLocations.includes("SampleAppUITests"));
    assert.deepEqual(
      audit.coveredButRisky.map((target) => `${target.name}:${target.kind}:${target.existingTestPaths.join(",")}`),
      ["SessionService:service:SampleAppTests/SessionServiceTests.swift"]
    );
    assert.deepEqual(
      audit.skipped.map((target) => `${target.name}:${target.kind}`),
      ["LoginView:ui-view"]
    );
  });

  it("prefers an Xcode scheme matching the project name when multiple shared schemes exist", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-xcode-scheme-"));
    fs.mkdirSync(path.join(root, "Collector's Grimoire.xcodeproj", "xcshareddata", "xcschemes"), { recursive: true });
    fs.mkdirSync(path.join(root, "Collector's GrimoireTests"), { recursive: true });

    fs.writeFileSync(path.join(root, "Collector's Grimoire.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(root, "Collector's Grimoire.xcodeproj", "xcshareddata", "xcschemes", "Collector's Grimoire Beta.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(path.join(root, "Collector's Grimoire.xcodeproj", "xcshareddata", "xcschemes", "Collector's Grimoire.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(
      path.join(root, "Collector's GrimoireTests", "CollectorTests.swift"),
      `import XCTest

final class CollectorTests: XCTestCase {
    func testExample() {}
}
`
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, `xcodebuild test -project "Collector's Grimoire.xcodeproj" -scheme "Collector's Grimoire"`);
    assert.ok(audit.profile.setupSignals.includes("xcode shared scheme"));
  });

  it("blocks multiple shared Xcode schemes without a unique container-name match", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-ambiguous-xcode-schemes-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const schemesRoot = path.join(root, "SampleApp.xcodeproj", "xcshareddata", "xcschemes");
    fs.mkdirSync(schemesRoot, { recursive: true });
    fs.mkdirSync(path.join(root, "SampleAppTests"), { recursive: true });
    fs.writeFileSync(path.join(root, "SampleApp.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(schemesRoot, "Beta.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(path.join(schemesRoot, "Preview.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(
      path.join(root, "SampleAppTests", "SampleAppTests.swift"),
      "import XCTest\nfinal class SampleAppTests: XCTestCase { func testExample() {} }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, undefined);
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.diagnostics.some((diagnostic) => diagnostic.scope === "command" && diagnostic.code === "ambiguous-xcode-scheme"));
    assert.ok(audit.profile.setupSignals.includes("xcode shared scheme"));
    assert.ok(audit.profile.blockers.includes("Multiple shared Xcode schemes declare a test action without a unique workspace or project name match: Beta, Preview; select one with swiftSchemes."));
    assert.ok(!audit.profile.blockers.includes("No runnable Swift test command detected from Package.swift or Xcode project/workspace markers."));
  });

  it("leaves nested Swift packages to their own project audits instead of counting them twice", (t) => {
    // #309: an Xcode app at the repository root plus local packages in subdirectories.
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-nested-packages-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const schemesRoot = path.join(root, "CheckoutApp.xcodeproj", "xcshareddata", "xcschemes");
    const packageRoot = path.join(root, "Packages", "PricingKit");
    const mixedRoot = path.join(root, "Packages", "SharedTypes");
    const fixturePackageRoot = path.join(root, "Tests", "CheckoutAppTests", "Fixtures", "FixturePackage");
    for (const directory of [
      schemesRoot,
      path.join(root, "CheckoutApp", "Sources"),
      path.join(root, "CheckoutAppTests"),
      path.join(packageRoot, "Sources", "PricingKit"),
      path.join(packageRoot, "Tests", "PricingKitTests"),
      path.join(mixedRoot, "Sources", "SharedTypes"),
      path.join(fixturePackageRoot, "Sources", "FixturePackage"),
      path.join(fixturePackageRoot, "Tests", "FixturePackageTests")
    ]) fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(root, "CheckoutApp.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(schemesRoot, "CheckoutApp.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(path.join(root, "CheckoutApp", "Sources", "CartService.swift"), "import Foundation\nfinal class CartService {\n    func total(for items: [Int]) -> Int { items.reduce(0, +) }\n}\n");
    fs.writeFileSync(path.join(root, "CheckoutApp", "Sources", "ReceiptCalculator.swift"), "public struct ReceiptCalculator {\n    public func discounted(_ price: Int, percent: Int) -> Int { price - price * percent / 100 }\n}\n");
    fs.writeFileSync(path.join(root, "CheckoutAppTests", "CartServiceTests.swift"), "import XCTest\n@testable import CheckoutApp\nfinal class CartServiceTests: XCTestCase { func testTotal() { XCTAssertEqual(CartService().total(for: [1, 2]), 3) } }\n");
    fs.writeFileSync(path.join(packageRoot, "Package.swift"), "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(\n    name: \"PricingKit\",\n    targets: [\n        .target(name: \"PricingKit\"),\n        .testTarget(name: \"PricingKitTests\", dependencies: [\"PricingKit\"])\n    ]\n)\n");
    fs.writeFileSync(path.join(packageRoot, "Sources", "PricingKit", "PriceCalculator.swift"), "public struct PriceCalculator {\n    public func discounted(_ price: Int, percent: Int) -> Int { price - price * percent / 100 }\n}\n");
    fs.writeFileSync(path.join(packageRoot, "Tests", "PricingKitTests", "PriceCalculatorTests.swift"), "import XCTest\n@testable import PricingKit\nfinal class PriceCalculatorTests: XCTestCase { func testDiscount() { XCTAssertEqual(PriceCalculator().discounted(100, percent: 10), 90) } }\n");
    // A mixed package is audited by every matching adapter (#358); its JavaScript audit finds no sources and is
    // dropped, and its Swift audit owns Money.swift, so the parent leaves it alone.
    fs.writeFileSync(path.join(mixedRoot, "package.json"), "{\n  \"name\": \"shared-types\",\n  \"version\": \"1.0.0\"\n}\n");
    fs.writeFileSync(path.join(mixedRoot, "Package.swift"), "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"SharedTypes\", targets: [.target(name: \"SharedTypes\")])\n");
    fs.writeFileSync(path.join(mixedRoot, "Sources", "SharedTypes", "Money.swift"), "public struct Money {\n    public func add(_ other: Money, to total: Int) -> Int { total + 1 }\n}\n");
    // A fixture package inside the parent's own test directory carries parent test evidence and stays here; the
    // adapter scopes everything under Tests/<Module>Tests to that module.
    fs.writeFileSync(path.join(fixturePackageRoot, "Package.swift"), "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"FixturePackage\", targets: [.target(name: \"FixturePackage\"), .testTarget(name: \"FixturePackageTests\", dependencies: [\"FixturePackage\"])])\n");
    fs.writeFileSync(path.join(fixturePackageRoot, "Sources", "FixturePackage", "Fixture.swift"), "public struct Fixture {}\n");
    fs.writeFileSync(path.join(fixturePackageRoot, "Tests", "FixturePackageTests", "ReceiptCalculatorFixtureTests.swift"), "import XCTest\n@testable import CheckoutApp\nfinal class ReceiptCalculatorFixtureTests: XCTestCase { func testDiscount() { XCTAssertEqual(ReceiptCalculator().discounted(100, percent: 10), 90) } }\n");

    // Manifests of retained nested packages surface as skipped targets today; that is unchanged by this fix.
    const targetPaths = (audit) => [...audit.untestedCandidates, ...audit.coveredButRisky, ...audit.skipped]
      .map((target) => target.path)
      .filter((currentPath) => !currentPath.endsWith("Package.swift"))
      .sort();

    // A direct single-project audit keeps every source: nothing else would audit them.
    const directPaths = targetPaths(auditSwiftRepo(root));
    for (const expected of [
      "CheckoutApp/Sources/CartService.swift",
      "CheckoutApp/Sources/ReceiptCalculator.swift",
      "Packages/PricingKit/Sources/PricingKit/PriceCalculator.swift",
      "Packages/SharedTypes/Sources/SharedTypes/Money.swift"
    ]) assert.ok(directPaths.includes(expected), `direct audit keeps ${expected}`);

    const swiftAdapter = adapters.find((adapter) => adapter.id === "swift");
    const nestedProjectsSeen = [];
    const realAudit = swiftAdapter.audit;
    t.mock.method(swiftAdapter, "audit", (auditRoot, options) => {
      if (auditRoot === root) nestedProjectsSeen.push(options.nestedProjects);
      return realAudit(auditRoot, options);
    });
    const projectAudits = auditDetectedProjects(root);

    assert.deepEqual(nestedProjectsSeen, [[
      { root: "Packages/PricingKit", adapterId: "swift", markerFiles: ["Packages/PricingKit/Package.swift"] },
      { root: "Packages/SharedTypes", adapterId: "javascript", markerFiles: ["Packages/SharedTypes/Package.swift", "Packages/SharedTypes/package.json"] },
      { root: "Packages/SharedTypes", adapterId: "swift", markerFiles: ["Packages/SharedTypes/Package.swift", "Packages/SharedTypes/package.json"] },
      { root: "Tests/CheckoutAppTests/Fixtures/FixturePackage", adapterId: "swift", markerFiles: ["Tests/CheckoutAppTests/Fixtures/FixturePackage/Package.swift"] }
    ]]);
    assert.deepEqual(projectAudits.audits.map((entry) => `${entry.projectRoot}:${entry.adapterId}`), [
      ".:swift",
      "Packages/PricingKit:swift",
      "Packages/SharedTypes:swift",
      "Tests/CheckoutAppTests/Fixtures/FixturePackage:swift"
    ]);
    const rootAudit = projectAudits.audits[0].audit;
    assert.deepEqual(targetPaths(rootAudit), [
      "CheckoutApp/Sources/CartService.swift",
      "CheckoutApp/Sources/ReceiptCalculator.swift"
    ]);
    assert.deepEqual(targetPaths(projectAudits.audits[2].audit), ["Sources/SharedTypes/Money.swift"]);
    assert.equal(projectAudits.audits[2].projectId, "Packages/SharedTypes");
    assert.equal(rootAudit.profile.testCommand, "xcodebuild test -project CheckoutApp.xcodeproj -scheme CheckoutApp");
    assert.deepEqual(rootAudit.profile.blockers, []);
    const receiptTotals = rootAudit.coveredButRisky.find((target) => target.path === "CheckoutApp/Sources/ReceiptCalculator.swift");
    assert.ok(receiptTotals, "the fixture package under Tests still provides parent test evidence");
    assert.deepEqual(receiptTotals.existingTestPaths, ["Tests/CheckoutAppTests/Fixtures/FixturePackage/Tests/FixturePackageTests/ReceiptCalculatorFixtureTests.swift"]);
    const packageAudit = projectAudits.audits[1].audit;
    assert.deepEqual(packageAudit.coveredButRisky.map((target) => target.path), ["Sources/PricingKit/PriceCalculator.swift"]);
    assert.equal(packageAudit.profile.testCommand, "swift test");
    const sourcePaths = projectAudits.audits.flatMap((entry) =>
      [...entry.audit.untestedCandidates, ...entry.audit.coveredButRisky, ...entry.audit.skipped]
        .map((target) => path.posix.join(entry.projectRoot, target.path))
    );
    assert.deepEqual(sourcePaths.filter((currentPath) => !currentPath.endsWith("Package.swift")).sort(), [
      "CheckoutApp/Sources/CartService.swift",
      "CheckoutApp/Sources/ReceiptCalculator.swift",
      "Packages/PricingKit/Sources/PricingKit/PriceCalculator.swift",
      "Packages/SharedTypes/Sources/SharedTypes/Money.swift",
      "Tests/CheckoutAppTests/Fixtures/FixturePackage/Sources/FixturePackage/Fixture.swift"
    ], "every Swift source is audited by exactly one project");

    // changedPaths are routed to the owning project and never resurrect pruned sources in the parent.
    const changed = auditDetectedProjects(root, { changedPaths: ["Packages/PricingKit/Sources/PricingKit/PriceCalculator.swift", "CheckoutApp/Sources/CartService.swift"] });
    assert.deepEqual(targetPaths(changed.audits[0].audit), ["CheckoutApp/Sources/CartService.swift"]);
    assert.deepEqual(targetPaths(changed.audits[1].audit), ["Sources/PricingKit/PriceCalculator.swift"]);
  });

  it("keeps nested Xcode projects with a root workspace that owns them", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-nested-xcodeproj-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const childProject = path.join(root, "Modules", "Child", "Child.xcodeproj");
    for (const directory of [
      path.join(root, "Root.xcworkspace"),
      path.join(childProject, "xcshareddata", "xcschemes"),
      path.join(root, "Modules", "Child", "Sources"),
      path.join(root, "Modules", "Child", "ChildTests"),
      path.join(root, "Packages", "Kit", "Sources", "Kit")
    ]) fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(root, "Root.xcworkspace", "contents.xcworkspacedata"), "<?xml version=\"1.0\"?><Workspace version=\"1.0\"><FileRef location=\"group:Modules/Child/Child.xcodeproj\"></FileRef></Workspace>\n");
    fs.writeFileSync(path.join(childProject, "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(childProject, "xcshareddata", "xcschemes", "Child.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(path.join(root, "Modules", "Child", "Sources", "ChildCalculator.swift"), "final class ChildCalculator {\n    func discounted(_ price: Int, percent: Int) -> Int { price - price * percent / 100 }\n}\n");
    fs.writeFileSync(path.join(root, "Modules", "Child", "ChildTests", "ChildCalculatorTests.swift"), "import XCTest\n@testable import Child\nfinal class ChildCalculatorTests: XCTestCase { func testDiscount() { XCTAssertEqual(ChildCalculator().discounted(100, percent: 10), 90) } }\n");
    fs.writeFileSync(path.join(root, "Packages", "Kit", "Package.swift"), "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"Kit\", targets: [.target(name: \"Kit\")])\n");
    fs.writeFileSync(path.join(root, "Packages", "Kit", "Sources", "Kit", "KitCalculator.swift"), "public struct KitCalculator {\n    public func discounted(_ price: Int, percent: Int) -> Int { price - price * percent / 100 }\n}\n");

    const projectAudits = auditDetectedProjects(root);
    const rootAudit = projectAudits.audits.find((entry) => entry.projectRoot === ".").audit;
    const rootPaths = [...rootAudit.untestedCandidates, ...rootAudit.coveredButRisky, ...rootAudit.skipped].map((target) => target.path).filter((currentPath) => !currentPath.endsWith("Package.swift")).sort();

    assert.deepEqual(projectAudits.audits.map((entry) => entry.projectRoot), [".", "Modules/Child", "Packages/Kit"]);
    // The workspace still owns the child project's scheme and tests; only the package is left to its own audit.
    assert.equal(rootAudit.profile.testCommand, "xcodebuild test -workspace Root.xcworkspace -scheme Child");
    assert.deepEqual(rootAudit.profile.blockers, []);
    assert.deepEqual(rootPaths, ["Modules/Child/Sources/ChildCalculator.swift"]);
    // Apart from the pruned package, the nested-aware audit matches the direct audit target for target.
    const direct = auditSwiftRepo(root);
    const findTarget = (audit, targetPath) => ["untestedCandidates", "coveredButRisky", "skipped"]
      .flatMap((bucket) => audit[bucket].filter((target) => target.path === targetPath).map((target) => ({ bucket, target })));
    assert.deepEqual(findTarget(rootAudit, "Modules/Child/Sources/ChildCalculator.swift"), findTarget(direct, "Modules/Child/Sources/ChildCalculator.swift"));
    assert.equal(direct.profile.testCommand, rootAudit.profile.testCommand, "the direct audit selects the same command");
    assert.ok(findTarget(direct, "Packages/Kit/Sources/Kit/KitCalculator.swift").length === 1, "the direct audit still keeps the package");
  });

  it("recognises test targets declared only in a version-specific manifest when keeping fixture packages", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-versioned-manifest-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const fixtureRoot = path.join(root, "Verification", "Fixtures", "StubKit");
    for (const directory of [
      path.join(root, "Sources", "Ledger"),
      path.join(root, "Verification"),
      path.join(fixtureRoot, "Sources", "StubKit"),
      path.join(fixtureRoot, "Tests", "StubKitTests")
    ]) fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(root, "Package.swift"), "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(\n    name: \"Ledger\",\n    targets: [\n        .target(name: \"Ledger\")\n    ]\n)\n");
    fs.writeFileSync(path.join(root, "Package@swift-6.0.swift"), "// swift-tools-version:6.0\nimport PackageDescription\nlet package = Package(\n    name: \"Ledger\",\n    targets: [\n        .target(name: \"Ledger\"),\n        .testTarget(name: \"LedgerTests\", dependencies: [\"Ledger\"], path: \"Verification\")\n    ]\n)\n");
    fs.writeFileSync(path.join(root, "Sources", "Ledger", "BalanceCalculator.swift"), "public struct BalanceCalculator {\n    public func discounted(_ price: Int, percent: Int) -> Int { price - price * percent / 100 }\n}\n");
    fs.writeFileSync(path.join(fixtureRoot, "Package.swift"), "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"StubKit\", targets: [.target(name: \"StubKit\"), .testTarget(name: \"StubKitTests\", dependencies: [\"StubKit\"])])\n");
    fs.writeFileSync(path.join(fixtureRoot, "Sources", "StubKit", "Stub.swift"), "public struct Stub {}\n");
    fs.writeFileSync(path.join(fixtureRoot, "Tests", "StubKitTests", "BalanceCalculatorStubTests.swift"), "import XCTest\n@testable import Ledger\nfinal class BalanceCalculatorStubTests: XCTestCase { func testDiscount() { XCTAssertEqual(BalanceCalculator().discounted(100, percent: 10), 90) } }\n");

    const direct = auditSwiftRepo(root);
    const withNested = auditSwiftRepo(root, { nestedProjects: [{ root: "Verification/Fixtures/StubKit", adapterId: "swift", markerFiles: ["Verification/Fixtures/StubKit/Package.swift"] }] });

    assert.deepEqual(withNested, direct);
    const calculator = withNested.coveredButRisky.find((target) => target.path === "Sources/Ledger/BalanceCalculator.swift");
    assert.ok(calculator, "the parent source stays covered by the fixture package's test");
    assert.deepEqual(calculator.existingTestPaths, ["Verification/Fixtures/StubKit/Tests/StubKitTests/BalanceCalculatorStubTests.swift"]);
  });

  it("keeps fixture packages inside a declared custom test target path with the parent", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-custom-test-root-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const fixtureRoot = path.join(root, "Verification", "Fixtures", "StubKit");
    for (const directory of [
      path.join(root, "Sources", "Ledger"),
      path.join(root, "Verification"),
      path.join(fixtureRoot, "Sources", "StubKit"),
      path.join(fixtureRoot, "Tests", "StubKitTests")
    ]) fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(root, "Package.swift"), "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(\n    name: \"Ledger\",\n    targets: [\n        .target(name: \"Ledger\"),\n        .testTarget(name: \"LedgerTests\", dependencies: [\"Ledger\"], path: \"Verification\")\n    ]\n)\n");
    fs.writeFileSync(path.join(root, "Sources", "Ledger", "BalanceCalculator.swift"), "public struct BalanceCalculator {\n    public func discounted(_ price: Int, percent: Int) -> Int { price - price * percent / 100 }\n}\n");
    fs.writeFileSync(path.join(fixtureRoot, "Package.swift"), "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"StubKit\", targets: [.target(name: \"StubKit\"), .testTarget(name: \"StubKitTests\", dependencies: [\"StubKit\"])])\n");
    fs.writeFileSync(path.join(fixtureRoot, "Sources", "StubKit", "Stub.swift"), "public struct Stub {}\n");
    fs.writeFileSync(path.join(fixtureRoot, "Tests", "StubKitTests", "BalanceCalculatorStubTests.swift"), "import XCTest\n@testable import Ledger\nfinal class BalanceCalculatorStubTests: XCTestCase { func testDiscount() { XCTAssertEqual(BalanceCalculator().discounted(100, percent: 10), 90) } }\n");

    const direct = auditSwiftRepo(root);
    const withNested = auditSwiftRepo(root, { nestedProjects: [{ root: "Verification/Fixtures/StubKit", adapterId: "swift", markerFiles: ["Verification/Fixtures/StubKit/Package.swift"] }] });

    // The fixture package lies inside the parent's declared test target, so nothing is dropped.
    assert.deepEqual(withNested, direct);
    const calculator = withNested.coveredButRisky.find((target) => target.path === "Sources/Ledger/BalanceCalculator.swift");
    assert.ok(calculator, "the parent source stays covered by the fixture package's test");
    assert.deepEqual(calculator.existingTestPaths, ["Verification/Fixtures/StubKit/Tests/StubKitTests/BalanceCalculatorStubTests.swift"]);
  });

  it("selects the project that directly owns a shared scheme when multiple projects exist", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-owned-xcode-project-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const storefrontProject = path.join(root, "Apps", "Storefront.xcodeproj");
    const schemesRoot = path.join(storefrontProject, "xcshareddata", "xcschemes");
    fs.mkdirSync(path.join(root, "Admin.xcodeproj"), { recursive: true });
    fs.mkdirSync(schemesRoot, { recursive: true });
    fs.mkdirSync(path.join(root, "StorefrontTests"), { recursive: true });
    fs.writeFileSync(path.join(root, "Admin.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(storefrontProject, "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(schemesRoot, "CI.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(
      path.join(root, "StorefrontTests", "StorefrontTests.swift"),
      "import XCTest\nfinal class StorefrontTests: XCTestCase { func testExample() {} }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, "xcodebuild test -project Apps/Storefront.xcodeproj -scheme CI");
    assert.deepEqual(audit.profile.blockers, []);
  });

  it("blocks multiple Xcode projects without a shared scheme to resolve ownership", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-ambiguous-xcode-projects-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    fs.mkdirSync(path.join(root, "Admin.xcodeproj"), { recursive: true });
    fs.mkdirSync(path.join(root, "Storefront.xcodeproj"), { recursive: true });
    fs.mkdirSync(path.join(root, "StorefrontTests"), { recursive: true });
    fs.writeFileSync(path.join(root, "Admin.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(root, "Storefront.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(
      path.join(root, "StorefrontTests", "StorefrontTests.swift"),
      "import XCTest\nfinal class StorefrontTests: XCTestCase { func testExample() {} }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, undefined);
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.diagnostics.some((diagnostic) => diagnostic.scope === "command" && diagnostic.code === "ambiguous-xcode-container"));
    assert.ok(audit.profile.blockers.includes("Multiple Xcode projects detected without a unique scheme-name match: Admin.xcodeproj, Storefront.xcodeproj."));
    assert.ok(!audit.profile.blockers.includes("No runnable Swift test command detected from Package.swift or Xcode project/workspace markers."));
  });

  it("ignores user-local Xcode schemes when selecting a portable command", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-xcode-user-scheme-"));
    const projectRoot = path.join(root, "SampleApp.xcodeproj");
    fs.mkdirSync(path.join(projectRoot, "xcshareddata", "xcschemes"), { recursive: true });
    fs.mkdirSync(path.join(projectRoot, "xcuserdata", "developer.xcuserdatad", "xcschemes"), { recursive: true });
    fs.mkdirSync(path.join(root, "SampleAppTests"), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, "project.pbxproj"), "{}\n");
    fs.writeFileSync(
      path.join(projectRoot, "xcshareddata", "xcschemes", "SampleApp-CI.xcscheme"),
      sharedSchemeXml()
    );
    fs.writeFileSync(
      path.join(projectRoot, "xcuserdata", "developer.xcuserdatad", "xcschemes", "SampleApp.xcscheme"),
      sharedSchemeXml()
    );
    fs.writeFileSync(
      path.join(root, "SampleAppTests", "SampleAppTests.swift"),
      "import XCTest\nfinal class SampleAppTests: XCTestCase { func testExample() {} }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, "xcodebuild test -project SampleApp.xcodeproj -scheme SampleApp-CI");
    assert.ok(audit.profile.setupSignals.includes("xcode shared scheme"));
  });

  it("does not treat an Xcode project's internal workspace as a shared workspace", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-internal-xcode-workspace-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const projectRoot = path.join(root, "SampleApp.xcodeproj");
    fs.mkdirSync(path.join(projectRoot, "project.xcworkspace"), { recursive: true });
    fs.mkdirSync(path.join(projectRoot, "xcshareddata", "xcschemes"), { recursive: true });
    fs.mkdirSync(path.join(root, "SampleAppTests"), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(projectRoot, "project.xcworkspace", "contents.xcworkspacedata"), "<Workspace></Workspace>\n");
    fs.writeFileSync(path.join(projectRoot, "xcshareddata", "xcschemes", "SampleApp.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(
      path.join(root, "SampleAppTests", "SampleAppTests.swift"),
      "import XCTest\nfinal class SampleAppTests: XCTestCase {}\n"
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, "xcodebuild test -project SampleApp.xcodeproj -scheme SampleApp");
    assert.ok(!audit.profile.setupSignals.includes("xcode workspace"));
  });

  it("audits a shared Xcode workspace without requiring a project marker", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-xcode-workspace-"));
    const workspaceRoot = path.join(root, "Checkout.xcworkspace");
    fs.mkdirSync(path.join(workspaceRoot, "xcshareddata", "xcschemes"), { recursive: true });
    fs.mkdirSync(path.join(root, "Checkout", "Services"), { recursive: true });
    fs.mkdirSync(path.join(root, "CheckoutTests"), { recursive: true });
    fs.writeFileSync(path.join(workspaceRoot, "contents.xcworkspacedata"), '<Workspace version="1.0"></Workspace>\n');
    fs.writeFileSync(
      path.join(workspaceRoot, "xcshareddata", "xcschemes", "Checkout.xcscheme"),
      sharedSchemeXml()
    );
    fs.writeFileSync(
      path.join(root, "Checkout", "Services", "SessionService.swift"),
      "struct SessionService { func restore(_ token: String) -> Bool { !token.isEmpty } }\n"
    );
    fs.writeFileSync(
      path.join(root, "CheckoutTests", "SessionServiceTests.swift"),
      "import XCTest\n@testable import Checkout\nfinal class SessionServiceTests: XCTestCase { func testRestore() { XCTAssertTrue(SessionService().restore(\"token\")) } }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.profile.packageManagers, ["xcodebuild"]);
    assert.ok(audit.profile.architectures.includes("apple-xcode"));
    assert.ok(audit.profile.setupSignals.includes("xcode workspace"));
    assert.equal(audit.profile.testCommand, "xcodebuild test -workspace Checkout.xcworkspace -scheme Checkout");
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), ["Checkout/Services/SessionService.swift"]);
  });

  it("selects the workspace that directly owns a shared scheme when multiple workspaces exist", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-owned-xcode-workspace-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const storefrontWorkspace = path.join(root, "Storefront.xcworkspace");
    const schemesRoot = path.join(storefrontWorkspace, "xcshareddata", "xcschemes");
    fs.mkdirSync(path.join(root, "Admin.xcworkspace"), { recursive: true });
    fs.mkdirSync(schemesRoot, { recursive: true });
    fs.mkdirSync(path.join(root, "StorefrontTests"), { recursive: true });
    fs.writeFileSync(path.join(root, "Admin.xcworkspace", "contents.xcworkspacedata"), "<Workspace></Workspace>\n");
    fs.writeFileSync(path.join(storefrontWorkspace, "contents.xcworkspacedata"), "<Workspace></Workspace>\n");
    fs.writeFileSync(path.join(schemesRoot, "CI.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(
      path.join(root, "StorefrontTests", "StorefrontTests.swift"),
      "import XCTest\nfinal class StorefrontTests: XCTestCase { func testExample() {} }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, "xcodebuild test -workspace Storefront.xcworkspace -scheme CI");
    assert.deepEqual(audit.profile.blockers, []);
  });

  it("blocks ambiguous workspaces instead of falling through to a matching project", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-ambiguous-xcode-workspaces-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const projectRoot = path.join(root, "Shared.xcodeproj");
    const schemesRoot = path.join(projectRoot, "xcshareddata", "xcschemes");
    fs.mkdirSync(path.join(root, "Admin.xcworkspace"), { recursive: true });
    fs.mkdirSync(path.join(root, "Beta.xcworkspace"), { recursive: true });
    fs.mkdirSync(schemesRoot, { recursive: true });
    fs.mkdirSync(path.join(root, "SharedTests"), { recursive: true });
    fs.writeFileSync(path.join(root, "Admin.xcworkspace", "contents.xcworkspacedata"), "<Workspace></Workspace>\n");
    fs.writeFileSync(path.join(root, "Beta.xcworkspace", "contents.xcworkspacedata"), "<Workspace></Workspace>\n");
    fs.writeFileSync(path.join(projectRoot, "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(schemesRoot, "Shared.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(
      path.join(root, "SharedTests", "SharedTests.swift"),
      "import XCTest\nfinal class SharedTests: XCTestCase { func testExample() {} }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, undefined);
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.diagnostics.some((diagnostic) => diagnostic.scope === "command" && diagnostic.code === "ambiguous-xcode-container"));
    assert.ok(audit.profile.blockers.includes("Multiple Xcode workspaces detected without a unique scheme-name match: Admin.xcworkspace, Beta.xcworkspace."));
    assert.ok(!audit.profile.blockers.includes("No runnable Swift test command detected from Package.swift or Xcode project/workspace markers."));
  });

  it("detects popular SwiftPM test support libraries", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-frameworks-"));
    fs.mkdirSync(path.join(root, "Sources", "Feature"), { recursive: true });
    fs.mkdirSync(path.join(root, "Tests", "FeatureTests"), { recursive: true });

    fs.writeFileSync(
      path.join(root, "Package.swift"),
      `// swift-tools-version: 5.10
import PackageDescription

let package = Package(
    name: "Feature",
    dependencies: [
        .package(url: "https://github.com/Quick/Quick.git", from: "7.0.0"),
        .package(url: "https://github.com/Quick/Nimble.git", from: "13.0.0"),
        .package(url: "https://github.com/pointfreeco/swift-snapshot-testing", from: "1.17.0"),
        .package(url: "https://github.com/ReactiveX/RxSwift.git", from: "6.9.0")
    ],
    targets: [
        .target(name: "Feature"),
        .testTarget(
            name: "FeatureTests",
            dependencies: [
                "Feature",
                .product(name: "Quick", package: "Quick"),
                .product(name: "Nimble", package: "Nimble"),
                .product(name: "SnapshotTesting", package: "swift-snapshot-testing"),
                .product(name: "RxTest", package: "RxSwift"),
                .product(name: "RxBlocking", package: "RxSwift")
            ]
        )
    ]
)
`
    );
    fs.writeFileSync(
      path.join(root, "Sources", "Feature", "FeatureFlags.swift"),
      `struct FeatureFlags {
    func isEnabled(_ key: String) -> Bool {
        key == "checkout"
    }
}
`
    );
    fs.writeFileSync(
      path.join(root, "Tests", "FeatureTests", "FeatureFlagsSpec.swift"),
      `import Quick
import Nimble
import SnapshotTesting
import RxTest
import RxBlocking
@testable import Feature

final class FeatureFlagsSpec: QuickSpec {
    override class func spec() {}
}
`
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.profile.testFrameworks, ["Nimble", "Quick", "RxBlocking", "RxTest", "SnapshotTesting"]);
    assert.equal(audit.profile.testCommand, "swift test");
    assert.ok(audit.profile.architectures.includes("reactive-streams"));
    assert.ok(audit.profile.setupSignals.includes("quick test support"));
    assert.ok(audit.profile.setupSignals.includes("nimble assertion support"));
    assert.ok(audit.profile.setupSignals.includes("rxswift reactive support"));
    assert.ok(audit.profile.setupSignals.includes("rxtest scheduler support"));
    assert.ok(audit.profile.setupSignals.includes("rxblocking support"));
    assert.ok(audit.profile.setupSignals.includes("snapshot testing support"));
  });

  it("detects Objective-C XCTest imports in mixed Apple projects", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-objc-xctest-"));
    fs.mkdirSync(path.join(root, "LegacyApp.xcodeproj"), { recursive: true });
    fs.mkdirSync(path.join(root, "LegacyAppTests"), { recursive: true });
    fs.writeFileSync(path.join(root, "LegacyApp.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(
      path.join(root, "LegacyAppTests", "LegacyPaymentClientTests.m"),
      `#import <XCTest/XCTest.h>

@interface LegacyPaymentClientTests : XCTestCase
@end

@implementation LegacyPaymentClientTests
- (void)testPayment {}
@end
`
    );

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.profile.testFrameworks, ["XCTest"]);
    assert.equal(audit.profile.testCommand, "xcodebuild test -project LegacyApp.xcodeproj");
    assert.deepEqual(audit.profile.blockers, []);
  });

  it("includes a single Xcode test plan in scheme-based test commands", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-xctestplan-"));
    fs.mkdirSync(path.join(root, "SampleApp.xcodeproj", "xcshareddata", "xcschemes"), { recursive: true });
    fs.mkdirSync(path.join(root, "SampleAppTests"), { recursive: true });

    fs.writeFileSync(path.join(root, "SampleApp.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(root, "SampleApp.xcodeproj", "xcshareddata", "xcschemes", "SampleApp.xcscheme"), sharedSchemeXml());
    fs.writeFileSync(path.join(root, "SampleApp.xctestplan"), "{}\n");
    fs.writeFileSync(
      path.join(root, "SampleAppTests", "SampleAppTests.swift"),
      `import XCTest

final class SampleAppTests: XCTestCase {
    func testExample() {}
}
`
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, "xcodebuild test -project SampleApp.xcodeproj -scheme SampleApp -testPlan SampleApp");
    assert.ok(audit.profile.setupSignals.includes("xcode test plan"));
  });

  it("does not guess between multiple Xcode test plans without a unique default", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-ambiguous-xctestplans-"));
    const schemesRoot = path.join(root, "SampleApp.xcodeproj", "xcshareddata", "xcschemes");
    fs.mkdirSync(schemesRoot, { recursive: true });
    fs.mkdirSync(path.join(root, "SampleAppTests"), { recursive: true });

    fs.writeFileSync(path.join(root, "SampleApp.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(
      path.join(schemesRoot, "SampleApp.xcscheme"),
      `<Scheme><TestAction><TestPlans>
  <TestPlanReference reference="container:UnitTests.xctestplan"/>
  <TestPlanReference reference="container:IntegrationTests.xctestplan"/>
</TestPlans></TestAction></Scheme>\n`
    );
    fs.writeFileSync(path.join(root, "UnitTests.xctestplan"), "{}\n");
    fs.writeFileSync(path.join(root, "IntegrationTests.xctestplan"), "{}\n");
    fs.writeFileSync(
      path.join(root, "SampleAppTests", "SampleAppTests.swift"),
      "import XCTest\nfinal class SampleAppTests: XCTestCase { func testExample() {} }\n"
    );

    const audit = auditSwiftRepo(root);

    assert.equal(audit.profile.testCommand, undefined);
    assert.equal(audit.profile.confidence, "high");
    assert.ok(audit.profile.diagnostics.some((diagnostic) => diagnostic.scope === "command"));
    assert.ok(audit.profile.setupSignals.includes("xcode test plan"));
    assert.ok(!audit.profile.setupSignals.includes("xcode scheme test plan"));
    assert.ok(audit.profile.blockers.includes("Multiple Xcode test plans detected without a unique default or sole scheme reference: IntegrationTests, UnitTests."));
    assert.ok(!audit.profile.blockers.includes("No runnable Swift test command detected from Package.swift or Xcode project/workspace markers."));
  });

  it("selects the default test plan referenced by the matching Xcode scheme", () => {
    const audit = auditSwiftRepo(xcodeTestPlansRoot);

    assert.deepEqual(audit.profile.packageManagers, ["xcodebuild"]);
    assert.equal(audit.profile.testCommand, "xcodebuild test -workspace CheckoutApp.xcworkspace -scheme CheckoutApp -testPlan CheckoutAppTests");
    assert.ok(audit.profile.setupSignals.includes("xcode shared scheme"));
    assert.ok(audit.profile.setupSignals.includes("xcode workspace"));
    assert.ok(audit.profile.setupSignals.includes("xcode test plan"));
    assert.ok(audit.profile.setupSignals.includes("xcode scheme test plan"));
    assert.deepEqual(audit.coveredButRisky.map((target) => target.path), [
      "CheckoutApp/Services/SessionService.swift"
    ]);
    assert.deepEqual(audit.coveredButRisky[0].existingTestEvidence, [
      {
        testPath: "CheckoutAppTests/SessionServiceTests.swift",
        kind: "swift-symbol-reference",
        strength: "referenced",
        usage: "asserted"
      }
    ]);
    assert.deepEqual(audit.skipped.map((target) => target.path), ["CheckoutApp/Views/LoginView.swift"]);
  });
});

describe("Xcode scheme selection (#310)", () => {
  const noTestAction = `<?xml version="1.0" encoding="UTF-8"?>\n<Scheme version = "1.7">\n   <BuildAction parallelizeBuildables = "YES"/>\n   <LaunchAction buildConfiguration = "Debug"/>\n</Scheme>\n`;
  const planScheme = (plan) => `<?xml version="1.0" encoding="UTF-8"?>\n<Scheme version = "1.7">\n   <TestAction>\n      <TestPlans>\n         <TestPlanReference reference = "container:${plan}.xctestplan" default = "YES"/>\n      </TestPlans>\n   </TestAction>\n</Scheme>\n`;
  const makeProject = (t, schemes, { projectName = "ShopApp", extraFiles = {} } = {}) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-xcode-schemes-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const write = (relative, content) => {
      fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
      fs.writeFileSync(path.join(root, relative), content);
    };
    write(`${projectName}.xcodeproj/project.pbxproj`, "// !$*UTF8*$!\n{ archiveVersion = 1; objectVersion = 56; objects = { }; rootObject = 0; }\n");
    for (const [name, content] of Object.entries(schemes)) write(`${projectName}.xcodeproj/xcshareddata/xcschemes/${name}.xcscheme`, content);
    write("Shop/PriceFormatter.swift", "import Foundation\nstruct PriceFormatter {\n    func format(_ cents: Int) -> String {\n        if cents < 0 { return \"-\" }\n        return \"\\(cents / 100).\\(cents % 100)\"\n    }\n}\n");
    write("ShopTests/PriceFormatterTests.swift", "import XCTest\n@testable import Shop\nfinal class PriceFormatterTests: XCTestCase { func testFormat() { XCTAssertEqual(PriceFormatter().format(105), \"1.5\") } }\n");
    for (const [relative, content] of Object.entries(extraFiles)) write(relative, content);
    return root;
  };
  const outcome = (root, options) => {
    const audit = auditSwiftRepo(root, options);
    return {
      command: audit.profile.testCommand,
      blockers: audit.profile.blockers,
      codes: audit.profile.diagnostics.map((diagnostic) => `${diagnostic.scope}:${diagnostic.code}`),
      confidence: audit.profile.confidence,
      signals: audit.profile.setupSignals,
      covered: audit.coveredButRisky.map((target) => target.path)
    };
  };

  it("selects the sole scheme whose test action has enabled testables, ignoring skipped and test-less schemes", (t) => {
    const root = makeProject(t, { Shop: sharedSchemeXml("ShopTests"), "Shop Beta": sharedSchemeXml("ShopTests", { skipped: "YES" }), ShopWidget: noTestAction });
    const result = outcome(root);
    assert.equal(result.command, "xcodebuild test -project ShopApp.xcodeproj -scheme Shop");
    assert.deepEqual(result.blockers, []);
    assert.equal(result.confidence, "high");
    assert.deepEqual(result.covered, ["Shop/PriceFormatter.swift"]);
  });

  it("withholds the command when several schemes declare a test action and honours an explicit selection", (t) => {
    const root = makeProject(t, { Shop: sharedSchemeXml("ShopTests"), "Shop Beta": sharedSchemeXml("ShopTests"), ShopWidget: noTestAction });
    const withheld = outcome(root);
    assert.equal(withheld.command, undefined);
    assert.deepEqual(withheld.blockers, ["Multiple shared Xcode schemes declare a test action without a unique workspace or project name match: Shop, Shop Beta; select one with swiftSchemes."]);
    assert.deepEqual(withheld.codes, ["command:ambiguous-xcode-scheme"]);
    assert.equal(withheld.confidence, "high", "a withheld command does not lower confidence in the source audit");
    assert.deepEqual(withheld.covered, ["Shop/PriceFormatter.swift"], "auditing is unaffected by the withheld command");
    assert.ok(!withheld.signals.includes("xcode scheme selected by input"));

    const selected = outcome(root, { swiftScheme: "Shop Beta" });
    assert.equal(selected.command, "xcodebuild test -project ShopApp.xcodeproj -scheme \"Shop Beta\"");
    assert.deepEqual(selected.blockers, []);
    assert.ok(selected.signals.includes("xcode scheme selected by input"));
  });

  it("never replaces an explicit selection that names an unknown or test-less scheme", (t) => {
    const root = makeProject(t, { Shop: sharedSchemeXml("ShopTests"), ShopWidget: noTestAction });
    const unknown = outcome(root, { swiftScheme: "Nope" });
    assert.equal(unknown.command, undefined);
    assert.deepEqual(unknown.blockers, ["Selected Xcode scheme Nope is not a shared scheme in this project; shared schemes: Shop, ShopWidget."]);
    assert.deepEqual(unknown.codes, ["command:invalid-xcode-scheme-selection"]);
    const testless = outcome(root, { swiftScheme: "ShopWidget" });
    assert.equal(testless.command, undefined);
    assert.deepEqual(testless.blockers, ["Selected Xcode scheme ShopWidget declares no test action with enabled testables or a resolvable test plan."]);
    assert.deepEqual(testless.codes, ["command:invalid-xcode-scheme-selection"]);
  });

  it("withholds the command when no shared scheme declares a test action", (t) => {
    const root = makeProject(t, { Shop: noTestAction, "Shop Beta": sharedSchemeXml("ShopTests", { skipped: "YES" }) });
    const result = outcome(root);
    assert.equal(result.command, undefined);
    assert.deepEqual(result.blockers, ["No shared Xcode scheme declares a test action with enabled testables or a resolvable test plan: Shop, Shop Beta."]);
    assert.deepEqual(result.codes, ["command:no-testable-xcode-scheme"]);
  });

  it("treats a scheme as test-capable through a test plan only when the plan file exists", (t) => {
    const resolvable = outcome(makeProject(t, { CI: planScheme("Unit"), ShopWidget: noTestAction }, { extraFiles: { "Unit.xctestplan": "{}\n" } }));
    assert.equal(resolvable.command, "xcodebuild test -project ShopApp.xcodeproj -scheme CI -testPlan Unit");
    const dangling = outcome(makeProject(t, { CI: planScheme("Missing"), ShopWidget: noTestAction }));
    assert.equal(dangling.command, undefined);
    assert.deepEqual(dangling.codes, ["command:no-testable-xcode-scheme"]);
    // Xcode keeps the testables beside the plans once a scheme uses plans; the plans decide what runs.
    const planWithTestables = `<?xml version="1.0" encoding="UTF-8"?>\n<Scheme version = "1.7">\n   <TestAction>\n      <TestPlans>\n         <TestPlanReference reference = "container:Missing.xctestplan" default = "YES"/>\n      </TestPlans>\n      <Testables>\n         <TestableReference skipped = "NO">\n            <BuildableReference BuildableIdentifier = "primary" BlueprintIdentifier = "T1" BuildableName = "ShopTests.xctest" BlueprintName = "ShopTests" ReferencedContainer = "container:ShopApp.xcodeproj"/>\n         </TestableReference>\n      </Testables>\n   </TestAction>\n</Scheme>\n`;
    const danglingWithTestables = outcome(makeProject(t, { CI: planWithTestables }));
    assert.equal(danglingWithTestables.command, undefined, "a missing plan is not rescued by the testables Xcode leaves beside it");
    assert.deepEqual(danglingWithTestables.codes, ["command:no-testable-xcode-scheme"]);
  });

  it("reports the test-plan signal for the explicitly selected scheme", (t) => {
    const root = makeProject(t, { A: planScheme("Unit"), B: planScheme("Integration") }, { extraFiles: { "Unit.xctestplan": "{}\n", "Integration.xctestplan": "{}\n" } });
    const selected = outcome(root, { swiftScheme: "B" });
    assert.equal(selected.command, "xcodebuild test -project ShopApp.xcodeproj -scheme B -testPlan Integration");
    assert.ok(selected.signals.includes("xcode scheme test plan"));
  });

  it("names the container when a scheme name exists in several containers", (t) => {
    const root = makeProject(t, { CI: sharedSchemeXml("ShopTests") });
    fs.mkdirSync(path.join(root, "Admin.xcodeproj", "xcshareddata", "xcschemes"), { recursive: true });
    fs.writeFileSync(path.join(root, "Admin.xcodeproj", "project.pbxproj"), "{}\n");
    fs.writeFileSync(path.join(root, "Admin.xcodeproj", "xcshareddata", "xcschemes", "CI.xcscheme"), sharedSchemeXml("AdminTests", { container: "Admin.xcodeproj" }));
    const implicit = outcome(root);
    assert.equal(implicit.command, undefined);
    assert.deepEqual(implicit.blockers, ["Multiple shared Xcode schemes declare a test action without a unique workspace or project name match: Admin.xcodeproj/CI, ShopApp.xcodeproj/CI; select one with swiftSchemes."]);
    const explicit = outcome(root, { swiftScheme: "CI" });
    assert.equal(explicit.command, undefined);
    assert.deepEqual(explicit.blockers, ["Selected Xcode scheme CI exists in several containers: Admin.xcodeproj, ShopApp.xcodeproj."]);
  });

  it("applies swiftSchemes per detected project root and rejects roots that were not detected", (t) => {
    const root = makeProject(t, { Shop: sharedSchemeXml("ShopTests"), "Shop Beta": sharedSchemeXml("ShopTests") });
    const audits = auditDetectedProjects(root, { swiftSchemes: { "./": "Shop Beta" } });
    assert.equal(audits.audits.length, 1);
    assert.equal(audits.audits[0].audit.profile.testCommand, "xcodebuild test -project ShopApp.xcodeproj -scheme \"Shop Beta\"");
    assert.throws(() => auditDetectedProjects(root, { swiftSchemes: { "Apps/Missing": "Shop" } }), /swiftSchemes names a project root that was not detected: Apps\/Missing/);
    assert.throws(() => auditDetectedProjects(root, { swiftSchemes: { ".": "" } }), /must be a non-empty scheme name/);
    assert.throws(() => auditDetectedProjects(root, { swiftSchemes: ["Shop"] }), /swiftSchemes must be an object/);
    assert.throws(() => auditDetectedProjects(root, { swiftSchemes: { ".": "Shop", "./": "Shop Beta" } }), /names project root \. more than once/);
    assert.throws(() => auditDetectedProjects(root, { swiftSchemes: { "/": "Shop" } }), /must be repository-relative project roots/);
    assert.throws(() => auditDetectedProjects(root, { swiftSchemes: { "../elsewhere": "Shop" } }), /must be repository-relative project roots/);
  });

  it("addresses one nested project root and leaves the others untouched", async (t) => {
    const { createNestedSchemeProjects } = await import("./support/xcode-schemes-fixture.js");
    const root = createNestedSchemeProjects(t);
    const commands = (audits) => Object.fromEntries(audits.audits.map((entry) => [entry.projectRoot, entry.audit.profile.testCommand]));
    assert.deepEqual(commands(auditDetectedProjects(root)), { "Apps/Admin": "xcodebuild test -project AdminApp.xcodeproj -scheme Admin", "Apps/Shop": undefined });
    for (const key of ["Apps/Shop", "./Apps/Shop", "Apps/Shop/", "Apps\\Shop"]) {
      assert.deepEqual(commands(auditDetectedProjects(root, { swiftSchemes: { [key]: "Shop Beta" } })), {
        "Apps/Admin": "xcodebuild test -project AdminApp.xcodeproj -scheme Admin",
        "Apps/Shop": "xcodebuild test -project ShopApp.xcodeproj -scheme \"Shop Beta\""
      }, key);
    }
  });
});

describe("cross-project test evidence (#318)", () => {
  const makeRepo = (t, { testBody, bModuleIsAlsoA = false, testImportsA = true, withThirdProject = false } = {}) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-cross-project-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const write = (relative, content) => {
      fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
      fs.writeFileSync(path.join(root, relative), content);
    };
    write("A/Package.swift", "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"A\", targets: [.target(name: \"A\")])\n");
    write("A/Sources/A/Foo.swift", "public struct Foo {\n    public func label(_ value: Int) -> String {\n        if value < 0 { return \"negative\" }\n        return \"ok\"\n    }\n}\n");
    write("B/Package.swift", `// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: "B", dependencies: [.package(path: "../A")], targets: [.target(name: "${bModuleIsAlsoA ? "A" : "B"}"), .testTarget(name: "BTests", dependencies: ["${bModuleIsAlsoA ? "A" : "B"}"])])\n`);
    write(`B/Sources/${bModuleIsAlsoA ? "A" : "B"}/Bar.swift`, "public struct Bar {\n    public func twice(_ value: Int) -> Int {\n        if value == 0 { return 0 }\n        return value * 2\n    }\n}\n");
    write("B/Tests/BTests/FooTests.swift", `import XCTest\n${testImportsA ? "@testable import A\n" : ""}final class FooTests: XCTestCase {\n${testBody ?? "    func testLabel() { XCTAssertEqual(Foo().label(-1), \"negative\") }\n"}}\n`);
    write("B/Tests/BTests/BarTests.swift", `import XCTest\n@testable import ${bModuleIsAlsoA ? "A" : "B"}\nfinal class BarTests: XCTestCase { func testTwice() { XCTAssertEqual(Bar().twice(2), 4) } }\n`);
    if (withThirdProject) {
      // C declares nothing called A but tests through it, so an import of A from C is the ambiguous case.
      write("C/Package.swift", "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"C\", targets: [.target(name: \"C\"), .testTarget(name: \"CTests\", dependencies: [\"C\"])])\n");
      write("C/Sources/C/Baz.swift", "public struct Baz {\n    public func thrice(_ value: Int) -> Int {\n        if value == 0 { return 0 }\n        return value * 3\n    }\n}\n");
      write("C/Tests/CTests/FooFromCTests.swift", "import XCTest\n@testable import A\nfinal class FooFromCTests: XCTestCase { func testLabel() { XCTAssertEqual(Foo().label(2), \"ok\") } }\n");
    }
    return root;
  };
  const projectAudit = (projectAudits, projectRoot) => projectAudits.audits.find((entry) => entry.projectRoot === projectRoot).audit;

  it("credits a package's source through a sibling package's test that imports its module, and reports the placement", (t) => {
    const root = makeRepo(t);
    const projectAudits = auditDetectedProjects(root);
    const a = projectAudit(projectAudits, "A");

    assert.deepEqual(a.untestedCandidates, []);
    assert.deepEqual(a.coveredButRisky.map((target) => [target.path, target.existingTestPaths, target.existingTestEvidence]), [
      ["Sources/A/Foo.swift", ["../B/Tests/BTests/FooTests.swift"], [{ testPath: "../B/Tests/BTests/FooTests.swift", kind: "swift-symbol-reference", strength: "referenced", usage: "asserted" }]]
    ]);
    assert.ok(a.coveredButRisky[0].signals.includes("matching-test"));
    assert.deepEqual(a.recommended.map((target) => target.path), ["Sources/A/Foo.swift"]);
    // A still has no local test target: that gap stays visible beside the linked evidence (#312).
    assert.deepEqual(a.profile.diagnostics.map((diagnostic) => diagnostic.code), ["missing-test-target"]);
    assert.deepEqual(a.profile.blockers, []);

    const findings = createProjectFindings(projectAudits);
    const misplaced = findings.findings.find((finding) => finding.category === "misplaced-coverage");
    assert.deepEqual(
      [misplaced.testFile, misplaced.currentOwner, misplaced.suggestedOwner, misplaced.action, misplaced.projectRoot],
      ["B/Tests/BTests/FooTests.swift", "B", "A", "move", "A"]
    );
    assert.ok(!findings.findings.some((finding) => finding.category === "weak-existing-coverage" && finding.projectRoot === "A"), "external-only coverage is reported once, as placement");
    assert.ok(findings.findings.some((finding) => finding.code === "missing-test-target" && finding.projectRoot === "A"));
    assert.deepEqual(createProjectFindings(JSON.parse(JSON.stringify(projectAudits))), findings, "saved artifacts replay without the filesystem");

    // B's own target keeps its local evidence and nothing from A leaks into it.
    const b = projectAudit(projectAudits, "B");
    assert.deepEqual(b.coveredButRisky.map((target) => [target.path, target.existingTestPaths]), [["Sources/B/Bar.swift", ["Tests/BTests/BarTests.swift"]]]);
  });

  it("never links across projects for a lone-root audit, an import without symbol use, or a missing import", (t) => {
    const lone = auditSwiftRepo(path.join(makeRepo(t), "A"));
    assert.deepEqual(lone.untestedCandidates.map((target) => target.path), ["Sources/A/Foo.swift"]);

    const importOnly = projectAudit(auditDetectedProjects(makeRepo(t, { testBody: "    func testNothing() { XCTAssertTrue(true) }\n" })), "A");
    assert.deepEqual(importOnly.untestedCandidates.map((target) => target.path), ["Sources/A/Foo.swift"]);
    assert.deepEqual(importOnly.coveredButRisky, []);

    const noImport = projectAudit(auditDetectedProjects(makeRepo(t, { testImportsA: false })), "A");
    assert.deepEqual(noImport.untestedCandidates.map((target) => target.path), ["Sources/A/Foo.swift"]);
  });

  it("does not link a module name that several detected projects declare, and records the bound only where a third project's test imports it", (t) => {
    const projectAudits = auditDetectedProjects(makeRepo(t, { bModuleIsAlsoA: true, testImportsA: false, withThirdProject: true }));
    const a = projectAudit(projectAudits, "A");
    assert.deepEqual(a.untestedCandidates.map((target) => target.path), ["Sources/A/Foo.swift"], "C's test is not linked through the shared name");
    const shared = a.profile.diagnostics.find((diagnostic) => diagnostic.code === "ambiguous-cross-project-module");
    assert.equal(shared.scope, "audit");
    assert.equal(shared.severity, "medium");
    assert.equal(shared.message, "Module name A is declared by several detected Swift projects (A, B), so tests importing it from other projects were not linked.");
    assert.ok(a.profile.blockers.includes(shared.message));
    assert.equal(a.profile.confidence, "medium");
    // B declares the same name, so C's import is ambiguous for B too.
    assert.ok(projectAudit(projectAudits, "B").profile.diagnostics.some((diagnostic) => diagnostic.code === "ambiguous-cross-project-module"));
    assert.deepEqual(projectAudit(projectAudits, "C").profile.diagnostics, []);

    // Two packages sharing a module name with only their own tests: nothing to say about either, and B's
    // test importing its own module A stays local.
    const quiet = auditDetectedProjects(makeRepo(t, { bModuleIsAlsoA: true }));
    for (const root of ["A", "B"]) {
      assert.ok(!projectAudit(quiet, root).profile.diagnostics.some((diagnostic) => diagnostic.code === "ambiguous-cross-project-module"), `${root} carries no shared-module diagnostic`);
      assert.deepEqual(projectAudit(quiet, root).profile.blockers, []);
    }
  });

  it("does not credit a symbol the sibling declares itself or qualifies with another module", (t) => {
    // B declares its own Foo and its test uses that one (qualified or through a test-local helper type).
    const qualified = makeRepo(t, { testBody: "    func testOwnFoo() { XCTAssertEqual(B.Foo().twice(1), 2) }\n" });
    fs.writeFileSync(path.join(qualified, "B", "Sources", "B", "Foo.swift"), "public struct Foo {\n    public func twice(_ value: Int) -> Int {\n        if value == 0 { return 0 }\n        return value * 2\n    }\n}\n");
    const qualifiedAudits = auditDetectedProjects(qualified);
    assert.deepEqual(projectAudit(qualifiedAudits, "A").untestedCandidates.map((target) => target.path), ["Sources/A/Foo.swift"], "B.Foo is not A's Foo");

    const shadowed = makeRepo(t, { testBody: "    func testLocalFoo() { XCTAssertEqual(Foo().label(1), \"local\") }\n" });
    fs.mkdirSync(path.join(shadowed, "B", "Tests", "BTests", "Support"), { recursive: true });
    fs.writeFileSync(path.join(shadowed, "B", "Tests", "BTests", "Support", "Foo.swift"), "struct Foo {\n    func label(_ value: Int) -> String { value > 0 ? \"local\" : \"none\" }\n}\n");
    assert.deepEqual(projectAudit(auditDetectedProjects(shadowed), "A").untestedCandidates.map((target) => target.path), ["Sources/A/Foo.swift"], "a test-local Foo shadows A's Foo");

    // Without the shadowing declaration the same unqualified call does link.
    assert.deepEqual(projectAudit(auditDetectedProjects(makeRepo(t, { testBody: "    func testLabel() { XCTAssertEqual(Foo().label(1), \"ok\") }\n" })), "A").untestedCandidates, []);
  });

  it("requires a call or an assertion across packages; a type-position mention is a fixture, not coverage", (t) => {
    const mentioned = projectAudit(auditDetectedProjects(makeRepo(t, { testBody: "    func testHoldsFoo() { let foo: Foo? = nil; XCTAssertNil(foo) }\n" })), "A");
    assert.deepEqual(mentioned.untestedCandidates.map((target) => target.path), ["Sources/A/Foo.swift"], "referenced-only usage does not link across packages");
    assert.deepEqual(mentioned.coveredButRisky, []);
    const called = projectAudit(auditDetectedProjects(makeRepo(t, { testBody: "    func testCalls() { _ = Foo().label(1) }\n" })), "A");
    assert.deepEqual(called.coveredButRisky.map((target) => [target.path, target.existingTestEvidence[0].usage]), [["Sources/A/Foo.swift", "called"]]);
  });

  it("keeps the module-name uniqueness guard in changed-path runs and adds external evidence to locally covered targets", (t) => {
    const shared = makeRepo(t, { bModuleIsAlsoA: true, testImportsA: false, withThirdProject: true });
    const changed = auditDetectedProjects(shared, { changedPaths: ["A/Sources/A/Foo.swift"] });
    assert.deepEqual(projectAudit(changed, "A").untestedCandidates.map((target) => target.path), ["Sources/A/Foo.swift"], "a changed-paths run must not link through a shared module name");
    assert.ok(projectAudit(changed, "A").profile.diagnostics.some((diagnostic) => diagnostic.code === "ambiguous-cross-project-module"));

    const covered = makeRepo(t);
    fs.mkdirSync(path.join(covered, "A", "Tests", "ATests"), { recursive: true });
    fs.writeFileSync(path.join(covered, "A", "Package.swift"), "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"A\", targets: [.target(name: \"A\"), .testTarget(name: \"ATests\", dependencies: [\"A\"])])\n");
    fs.writeFileSync(path.join(covered, "A", "Tests", "ATests", "FooTests.swift"), "import XCTest\n@testable import A\nfinal class FooTests: XCTestCase { func testOk() { XCTAssertEqual(Foo().label(1), \"ok\") } }\n");
    const a = projectAudit(auditDetectedProjects(covered), "A");
    assert.deepEqual(a.coveredButRisky.map((target) => target.existingTestPaths), [["Tests/ATests/FooTests.swift", "../B/Tests/BTests/FooTests.swift"]], "local evidence first, then the sibling's");
    assert.deepEqual(a.profile.diagnostics, [], "a package with its own tests has no infrastructure gap");
    const findings = createProjectFindings(auditDetectedProjects(covered));
    assert.ok(findings.findings.some((finding) => finding.category === "weak-existing-coverage" && finding.projectRoot === "A"), "locally covered targets keep their weak-coverage finding");
    assert.ok(findings.findings.some((finding) => finding.category === "misplaced-coverage" && finding.suggestedOwner === "A"));
  });

  it("contains a failure of the linking pass and leaves the audits as produced", async (t) => {
    const { mock } = await import("node:test");
    const swiftAdapter = adapters.find((adapter) => adapter.id === "swift");
    mock.method(swiftAdapter, "linkCrossProjectTestEvidence", () => { throw new TypeError("boom"); });
    t.after(() => mock.restoreAll());
    const projectAudits = auditDetectedProjects(makeRepo(t));
    assert.deepEqual(projectAudit(projectAudits, "A").untestedCandidates.map((target) => target.path), ["Sources/A/Foo.swift"]);
    assert.equal(projectAudits.summary.auditedProjectCount, 2);
  });
});

describe("Swift diagnostics for tests without a recognised framework (#312)", () => {
  it("bounds the audit and withholds the command instead of reporting missing infrastructure", (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-unknown-framework-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const write = (relative, content) => {
      fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
      fs.writeFileSync(path.join(root, relative), content);
    };
    write("Package.swift", "// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(name: \"Core\", targets: [.target(name: \"Core\"), .testTarget(name: \"CoreTests\", dependencies: [\"Core\"])])\n");
    write("Sources/Core/Parser.swift", "public struct Parser {\n    public func parse(_ input: String) throws -> String {\n        if input.isEmpty { throw NSError(domain: \"parser\", code: 1) }\n        return input.uppercased()\n    }\n}\n");
    write("Tests/CoreTests/ParserSpec.swift", "import Spectre\n@testable import Core\nlet spec = describe(\"Parser\") { $0.it(\"parses\") { try expect(Parser().parse(\"a\")) == \"A\" } }\n");

    const audit = auditSwiftRepo(root);

    assert.deepEqual(audit.profile.testFrameworks, []);
    assert.ok(audit.profile.existingTestLocations.includes("Tests"));
    assert.equal(audit.profile.testCommand, undefined);
    assert.deepEqual(audit.profile.diagnostics.map((diagnostic) => [diagnostic.scope, diagnostic.code]), [
      ["audit", "missing-test-framework"],
      ["command", "missing-test-command"]
    ]);
    assert.deepEqual(audit.profile.blockers, [
      "No supported Swift test framework detected.",
      "No runnable Swift test command detected from Package.swift or Xcode project/workspace markers."
    ]);
    assert.equal(audit.profile.confidence, "medium");
  });
});

describe("nested extension initializers (#349) and test doubles in Sources (#350)", () => {
  function createShop(t, extraFiles = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-shop-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const files = {
      "Package.swift": '// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(\n  name: "Shop",\n  targets: [\n    .target(name: "Shop"),\n    .testTarget(name: "ShopTests", dependencies: ["Shop"])\n  ]\n)\n',
      "Sources/Shop/Product.swift": "public struct Product: Sendable {\n    public let name: String\n    public let price: Int\n    public let isDiscounted: Bool\n    public init(name: String, price: Int, isDiscounted: Bool) { self.name = name; self.price = price; self.isDiscounted = isDiscounted }\n}\n",
      "Sources/Shop/Order.swift": "public enum Order {\n    public struct Line: Equatable, Sendable {\n        public let title: String\n        public let amount: Int\n        public init(title: String, amount: Int) { self.title = title; self.amount = amount }\n    }\n}\npublic struct Receipt: Equatable, Sendable {\n    public let text: String\n    public init(text: String) { self.text = text }\n}\n",
      "Sources/Shop/Order.Line+Product.swift": "public extension Order.Line {\n    init(product: Product) {\n        let amount = product.isDiscounted ? product.price / 2 : product.price\n        self.init(title: product.name, amount: amount)\n    }\n}\n",
      "Sources/Shop/Receipt+Product.swift": "public extension Receipt {\n    init(product: Product) {\n        let suffix = product.isDiscounted ? \" (discounted)\" : \"\"\n        self.init(text: product.name + suffix)\n    }\n}\n",
      "Sources/Shop/OrderRepository.swift": "public protocol OrderRepository: Sendable {\n    func lines() async throws -> [Order.Line]\n}\npublic final class OrderService: Sendable {\n    private let repository: OrderRepository\n    public init(repository: OrderRepository) { self.repository = repository }\n    public func total() async throws -> Int {\n        try await repository.lines().reduce(0) { $0 + $1.amount }\n    }\n}\n",
      "Sources/Shop/Mocks/OrderRepositoryMock.swift": "public final class OrderRepositoryMock: OrderRepository, @unchecked Sendable {\n    public var stubbedLines: [Order.Line] = []\n    public var error: Error?\n    public private(set) var callCount = 0\n    public init() {}\n    public func lines() async throws -> [Order.Line] {\n        callCount += 1\n        if let error { throw error }\n        return stubbedLines\n    }\n}\n",
      "Tests/ShopTests/ProductMapperTests.swift": "import Testing\n@testable import Shop\n\n@Test func orderLineHalvesDiscountedPrice() {\n    let line = Order.Line(product: Product(name: \"Tea\", price: 10, isDiscounted: true))\n    #expect(line == Order.Line(title: \"Tea\", amount: 5))\n}\n@Test func receiptMarksDiscountedProducts() {\n    let receipt = Receipt(product: Product(name: \"Tea\", price: 10, isDiscounted: true))\n    #expect(receipt == Receipt(text: \"Tea (discounted)\"))\n}\n",
      "Tests/ShopTests/OrderServiceTests.swift": "import Testing\n@testable import Shop\n\n@Test func totalSumsLineAmounts() async throws {\n    let repository = OrderRepositoryMock()\n    repository.stubbedLines = [Order.Line(title: \"A\", amount: 2), Order.Line(title: \"B\", amount: 3)]\n    #expect(try await OrderService(repository: repository).total() == 5)\n}\n",
      ...extraFiles
    };
    for (const [relativePath, content] of Object.entries(files)) {
      if (content === null) continue;
      fs.mkdirSync(path.dirname(path.join(root, relativePath)), { recursive: true });
      fs.writeFileSync(path.join(root, relativePath), content);
    }
    return root;
  }
  const targets = (audit) => [...audit.untestedCandidates, ...audit.coveredButRisky];

  it("credits an initializer declared in an extension of a nested type through its qualified call", (t) => {
    const audit = auditSwiftRepo(createShop(t));
    const nested = audit.coveredButRisky.find((target) => target.path === "Sources/Shop/Order.Line+Product.swift");
    const flat = audit.coveredButRisky.find((target) => target.path === "Sources/Shop/Receipt+Product.swift");

    assert.ok(nested, "Order.Line+Product.swift is covered");
    assert.deepEqual(nested.existingTestEvidence.map((evidence) => [evidence.testPath, evidence.kind, evidence.usage]), [["Tests/ShopTests/ProductMapperTests.swift", "swift-symbol-reference", "called"]]);
    assert.deepEqual(nested.existingTestEvidence.map((evidence) => evidence.usage), flat.existingTestEvidence.map((evidence) => evidence.usage), "the nested case is linked exactly like the top-level one");
  });

  it("does not credit the nested initializer through the bare inner name or when the test shadows the outer type", (t) => {
    const bare = auditSwiftRepo(createShop(t, {
      "Tests/ShopTests/ProductMapperTests.swift": "import Testing\n@testable import Shop\n\nstruct Line { init(product: Product) {} }\n@Test func bare() {\n    _ = Line(product: Product(name: \"Tea\", price: 10, isDiscounted: true))\n}\n"
    }));
    assert.ok(bare.untestedCandidates.some((target) => target.path === "Sources/Shop/Order.Line+Product.swift"));

    const shadowed = auditSwiftRepo(createShop(t, {
      "Tests/ShopTests/ProductMapperTests.swift": "import Testing\n@testable import Shop\n\nenum Order { struct Line { init(product: Product) {} } }\n@Test func shadowed() {\n    _ = Order.Line(product: Product(name: \"Tea\", price: 10, isDiscounted: true))\n}\n"
    }));
    assert.ok(shadowed.untestedCandidates.some((target) => target.path === "Sources/Shop/Order.Line+Product.swift"));
  });

  it("skips a test double in a Mocks folder and keeps the production service it stands in for", (t) => {
    const audit = auditSwiftRepo(createShop(t));

    assert.ok(!targets(audit).some((target) => target.path.includes("OrderRepositoryMock")), "the mock is not a candidate");
    const mock = audit.skipped.find((entry) => entry.path === "Sources/Shop/Mocks/OrderRepositoryMock.swift");
    assert.equal(mock.kind, "test-support");
    assert.deepEqual(mock.signals, ["test-double", "test-double-folder"]);
    assert.ok(audit.coveredButRisky.some((target) => target.path === "Sources/Shop/OrderRepository.swift"), "OrderService stays a covered production candidate");
  });

  it("recognises a test double by its conforming Mock/Fake/Stub/Spy type name outside a Mocks folder, but not a production type with that suffix", (t) => {
    const audit = auditSwiftRepo(createShop(t, {
      "Sources/Shop/Mocks/OrderRepositoryMock.swift": null,
      "Sources/Shop/OrderRepositoryFake.swift": "public final class OrderRepositoryFake: OrderRepository, @unchecked Sendable {\n    public var stubbed: [Order.Line] = []\n    public init() {}\n    public func lines() async throws -> [Order.Line] { if stubbed.isEmpty { throw CancellationError() }; return stubbed }\n}\n",
      "Sources/Shop/NetworkStub.swift": "public final class NetworkStub: Codable {\n    public var value: Int = 0\n    public func load(flag: Bool) -> Int { if flag { return 1 }; return value }\n}\n",
      "Tests/ShopTests/OrderServiceTests.swift": "import Testing\n@testable import Shop\n\n@Test func total() async throws {\n    let repository = OrderRepositoryFake()\n    #expect(try await OrderService(repository: repository).total() == 0)\n}\n"
    }));
    const fake = audit.skipped.find((entry) => entry.path === "Sources/Shop/OrderRepositoryFake.swift");
    assert.deepEqual(fake?.signals, ["test-double", "test-double-type"]);
    assert.ok(targets(audit).some((target) => target.path === "Sources/Shop/NetworkStub.swift"), "a Stub-named type conforming only to a library protocol stays production");
  });

  it("skips the sources of a test-support target that only test targets depend on", (t) => {
    const packageSwift = (shopDependsOnMocks) => `// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(\n  name: "Shop",\n  targets: [\n    .target(name: "Shop"${shopDependsOnMocks ? ', dependencies: ["ShopMocks"]' : ""}),\n    .target(name: "ShopMocks", dependencies: ${shopDependsOnMocks ? "[]" : '["Shop"]'}),\n    .testTarget(name: "ShopTests", dependencies: ["Shop", "ShopMocks"])\n  ]\n)\n`;
    const support = "public final class Clock {\n    public var now: Int = 0\n    public func advance(by seconds: Int) -> Int { if seconds < 0 { return now }; now += seconds; return now }\n}\n";
    const testOnly = auditSwiftRepo(createShop(t, { "Package.swift": packageSwift(false), "Sources/ShopMocks/Clock.swift": support }));
    assert.deepEqual(testOnly.skipped.find((entry) => entry.path === "Sources/ShopMocks/Clock.swift")?.signals, ["test-double", "test-support-target"]);

    const usedByProduction = auditSwiftRepo(createShop(t, { "Package.swift": packageSwift(true), "Sources/ShopMocks/Clock.swift": support }));
    assert.ok(targets(usedByProduction).some((target) => target.path === "Sources/ShopMocks/Clock.swift"), "a target that production code depends on is production");
  });
});

describe("nested extensions and test doubles: review negatives (#349, #350)", () => {
  function writeTree(t, files) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "repo-test-architect-swift-review-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const [relativePath, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, relativePath)), { recursive: true });
      fs.writeFileSync(path.join(root, relativePath), content);
    }
    return root;
  }
  const manifest = (name, targets) => `// swift-tools-version:5.9\nimport PackageDescription\nlet package = Package(\n  name: "${name}",\n  targets: [\n${targets}\n  ]\n)\n`;
  const all = (audit) => [...audit.untestedCandidates, ...audit.coveredButRisky];

  it("treats a nested type's own initializer as making an extension initializer with the same first label ambiguous", (t) => {
    const audit = auditSwiftRepo(writeTree(t, {
      "Package.swift": manifest("Shop", '    .target(name: "Shop"),\n    .testTarget(name: "ShopTests", dependencies: ["Shop"])'),
      "Sources/Shop/Order.swift": "public enum Order {\n    public struct Line: Equatable {\n        public let title: String\n        public let amount: Int\n        public init(title: String, amount: Int) { self.title = title; self.amount = amount }\n    }\n}\n",
      "Sources/Shop/Order.Line+Currency.swift": "public extension Order.Line {\n    init(title: String, currency: String) {\n        self.init(title: currency.isEmpty ? title : title + currency, amount: 0)\n    }\n}\n",
      "Tests/ShopTests/OrderTests.swift": "import Testing\n@testable import Shop\n\n@Test func line() {\n    #expect(Order.Line(title: \"A\", amount: 2).amount == 2)\n}\n"
    }));
    assert.ok(audit.untestedCandidates.some((target) => target.path === "Sources/Shop/Order.Line+Currency.swift"));
  });

  it("does not link a nested extension across packages when the sibling declares its own outer type", (t) => {
    const root = writeTree(t, {
      "Shop/Package.swift": manifest("Shop", '    .target(name: "Shop")'),
      "Shop/Sources/Shop/Order.swift": "public enum Order {\n    public struct Line { public let title: String; public init(title: String) { self.title = title } }\n}\n",
      "Shop/Sources/Shop/Order.Line+Product.swift": "public extension Order.Line {\n    init(product: String) { self.init(title: product.isEmpty ? \"-\" : product) }\n}\n",
      "Other/Package.swift": manifest("Other", '    .target(name: "Other"),\n    .testTarget(name: "OtherTests", dependencies: ["Other"])'),
      "Other/Sources/Other/Order.swift": "public enum Order {\n    public struct Line { public init(product: String) { if product.isEmpty { return } } }\n}\n",
      "Other/Tests/OtherTests/OtherOrderTests.swift": "import Testing\nimport Shop\n@testable import Other\n\n@Test func line() {\n    _ = Order.Line(product: \"x\")\n}\n"
    });
    const scan = auditDetectedProjects(root);
    const shop = scan.audits.find((entry) => entry.projectRoot === "Shop").audit;
    assert.ok(shop.untestedCandidates.some((target) => target.path === "Sources/Shop/Order.Line+Product.swift"));
  });

  it("keeps a test-support-named target that production consumes as a product, and a target with only a prefix-free name", (t) => {
    const feature = writeTree(t, {
      "Package.swift": manifest("Feature", '    .target(name: "Feature"),\n    .target(name: "FeatureMocks", dependencies: ["Feature"]),\n    .target(name: "App", dependencies: [.product(name: "FeatureMocks", package: "Feature")]),\n    .testTarget(name: "FeatureTests", dependencies: ["Feature", "FeatureMocks"])'),
      "Sources/Feature/Feature.swift": "public struct Feature { public init() {} }\n",
      "Sources/FeatureMocks/PreviewData.swift": "public enum PreviewData {\n    public static func make(flag: Bool) -> Int { if flag { return 1 }; return 0 }\n}\n",
      "Sources/App/App.swift": "public struct App { public init() {} }\n"
    });
    assert.ok(all(auditSwiftRepo(feature)).some((target) => target.path === "Sources/FeatureMocks/PreviewData.swift"));

    const abTesting = writeTree(t, {
      "Package.swift": manifest("Experiments", '    .target(name: "ABTesting"),\n    .testTarget(name: "ABTestingTests", dependencies: ["ABTesting"])'),
      "Sources/ABTesting/ExperimentService.swift": "public final class ExperimentService {\n    public func variant(for user: Int) -> String { if user % 2 == 0 { return \"a\" }; return \"b\" }\n}\n"
    });
    assert.ok(all(auditSwiftRepo(abTesting)).some((target) => target.path === "Sources/ABTesting/ExperimentService.swift"), "Testing is not a test-support suffix");
  });

  it("matches test-double folders only inside the module and recognises qualified and extension conformances", (t) => {
    const testingModule = writeTree(t, {
      "Package.swift": manifest("Testing", '    .target(name: "Testing"),\n    .target(name: "Stubs"),\n    .testTarget(name: "TestingTests", dependencies: ["Testing"])'),
      "Sources/Testing/Runner.swift": "public final class Runner {\n    public func run(flag: Bool) -> Int { if flag { return 1 }; return 0 }\n}\n",
      "Sources/Stubs/Server.swift": "public final class Server {\n    public func start(port: Int) -> Bool { if port < 0 { return false }; return true }\n}\n"
    });
    const paths = all(auditSwiftRepo(testingModule)).map((target) => target.path);
    assert.ok(paths.includes("Sources/Testing/Runner.swift"));
    assert.ok(paths.includes("Sources/Stubs/Server.swift"), "a module named Stubs is not a test-double folder inside itself");

    const doubles = writeTree(t, {
      "Package.swift": manifest("Shop", '    .target(name: "Shop"),\n    .testTarget(name: "ShopTests", dependencies: ["Shop"])'),
      "Sources/Shop/Repo.swift": "public protocol Repo { func load() -> Int }\n",
      "Sources/Shop/RepoMock.swift": "public final class RepoMock: Shop.Repo {\n    public var value = 0\n    public func load() -> Int { if value < 0 { return 0 }; return value }\n}\n",
      "Sources/Shop/RepoFake.swift": "public final class RepoFake {\n    public var value = 0\n}\nextension RepoFake: Repo {\n    public func load() -> Int { if value < 0 { return 0 }; return value }\n}\n"
    });
    const skipped = auditSwiftRepo(doubles).skipped.filter((entry) => entry.kind === "test-support").map((entry) => entry.path).sort();
    assert.deepEqual(skipped, ["Sources/Shop/RepoFake.swift", "Sources/Shop/RepoMock.swift"]);
  });

  it("leaves suffix-named types without a project conformance, and folders outside a Sources root, as production", (t) => {
    const audit = auditSwiftRepo(writeTree(t, {
      "Package.swift": manifest("Shop", '    .target(name: "Shop", path: "Shop"),\n    .testTarget(name: "ShopTests", dependencies: ["Shop"], path: "ShopTests")'),
      "Shop/Repo.swift": "public protocol Repo { func load() -> Int }\n",
      "Shop/Mocks/RepoMock.swift": "public final class RepoMock: Repo {\n    public func load() -> Int { if Bool.random() { return 1 }; return 0 }\n}\n",
      "Shop/PlainStub.swift": "public final class PlainStub {\n    public func value(flag: Bool) -> Int { if flag { return 1 }; return 0 }\n}\n",
      "Shop/OtherSpy.swift": "public enum Spying { case on }\npublic func spy(flag: Bool) -> Int { if flag { return 1 }; return 0 }\n"
    }));
    const skipped = audit.skipped.filter((entry) => entry.kind === "test-support").map((entry) => [entry.path, entry.signals[1]]);
    assert.deepEqual(skipped, [["Shop/Mocks/RepoMock.swift", "test-double-folder"]], "a custom target path uses the owner directory as the module root");
    const paths = all(audit).map((target) => target.path);
    assert.ok(paths.includes("Shop/PlainStub.swift"), "a suffix without a conformance clause is not a double");
    assert.ok(paths.includes("Shop/OtherSpy.swift"), "a suffix without a file-named type is not a double");

    const xcode = auditSwiftRepo(writeTree(t, {
      "App.xcodeproj/project.pbxproj": "// !$*UTF8*$!\n{ }\n",
      "App/Mocks/Clock.swift": "public final class Clock {\n    public func tick(flag: Bool) -> Int { if flag { return 1 }; return 0 }\n}\n"
    }));
    assert.ok(!xcode.skipped.some((entry) => entry.kind === "test-support"), "without a Sources root or an owner, folder names are not read");
  });

  it("requires a test dependent for the target rule, reads protocols from sources only, and matches spaced qualified constructors", (t) => {
    const unused = auditSwiftRepo(writeTree(t, {
      "Package.swift": manifest("Shop", '    .target(name: "Shop"),\n    .target(name: "ShopMocks"),\n    .testTarget(name: "ShopTests", dependencies: ["Shop"])'),
      "Sources/Shop/Shop.swift": "public struct Shop { public init() {} }\n",
      "Sources/ShopMocks/Clock.swift": "public final class Clock {\n    public func tick(flag: Bool) -> Int { if flag { return 1 }; return 0 }\n}\n"
    }));
    assert.ok(all(unused).some((target) => target.path === "Sources/ShopMocks/Clock.swift"), "a mocks-named target that no test depends on is not test support");

    const testProtocol = auditSwiftRepo(writeTree(t, {
      "Package.swift": manifest("Shop", '    .target(name: "Shop"),\n    .testTarget(name: "ShopTests", dependencies: ["Shop"])'),
      "Sources/Shop/ClockMock.swift": "public final class ClockMock: Ticking {\n    public func tick(flag: Bool) -> Int { if flag { return 1 }; return 0 }\n}\n",
      "Tests/ShopTests/Ticking.swift": "public protocol Ticking { func tick(flag: Bool) -> Int }\n"
    }));
    assert.ok(all(testProtocol).some((target) => target.path === "Sources/Shop/ClockMock.swift"), "a protocol declared only in tests does not make a source a double");

    const spaced = auditSwiftRepo(writeTree(t, {
      "Package.swift": manifest("Shop", '    .target(name: "Shop"),\n    .testTarget(name: "ShopTests", dependencies: ["Shop"])'),
      "Sources/Shop/Order.swift": "public enum Order {\n    public struct Line { public let amount: Int; public init(amount: Int) { self.amount = amount } }\n}\n",
      "Sources/Shop/Order.Line+Doubled.swift": "public extension Order.Line {\n    func doubled() -> Int { if amount < 0 { return 0 }; return amount * 2 }\n}\n",
      "Tests/ShopTests/OrderTests.swift": "import Testing\n@testable import Shop\n\n@Test func doubled() {\n    _ = Order . Line(amount: 2).doubled()\n}\n"
    }));
    assert.ok(spaced.coveredButRisky.some((target) => target.path === "Sources/Shop/Order.Line+Doubled.swift"), "an instance member is credited through a spaced qualified constructor");
  });
});
