# Decision Log

This log records project-level decisions that shape architecture, scope, and public positioning.

# Publish 1.1.0 Minor Release

Decision (2026-10-30): following owner approval, prepare and publish `1.1.0` as a compatible minor release under npm `latest`, with matching Official MCP Registry metadata and a stable GitHub release from the same verified commit.

Rationale: the work deferred from 1.0.1 is complete (#296-#301). Per-project error containment uses a new optional top-level `failedProjects` array in `project-audits/v1` rather than a new schema version, so 1.0.x artifacts remain valid. Failure entries record a fixed reason and never the exception message or stack, so secrets or file contents quoted in an error cannot reach artifacts; repository-derived project identities such as `projectRoot` are still recorded. The new CLI exit status 2 for partial results, stricter saved-artifact validation and the skipped-test classification change are behavior changes. They are compatible additions or fixes under the post-1.0 semantic versioning policy, so a minor release with compatibility notes is appropriate rather than a major release.

Scope: no CLI command, MCP tool name, input schema or configuration change. The exact-commit release checklist and three-OS release matrix remain mandatory.

# Publish 1.0.1 Patch Release

Decision (2026-10-29): following owner approval, prepare and publish `1.0.1` as a compatible patch release under npm `latest`, with matching Official MCP Registry metadata and a stable GitHub release from the same verified commit.

Rationale: a code assessment found Git option injection through `--changed-since`, a FIFO that could block the MCP server, stats counting outside a saved artifact's root, and changed-path selection that silently dropped unstaged edits and mishandled subdirectory roots. Production dependencies also carried published advisories, including one critical. All fixes are compatible: no CLI, MCP tool, configuration or artifact schema changes. Under the post-1.0 semantic versioning policy these are patch-level fixes.

Scope: per-project error containment, shared adapter file traversal, skipped-test evidence, cross-platform output ordering, MCP artifact validation and MCP tool-definition size are deferred to later releases; per-project error containment needs an artifact contract decision first. The exact-commit release checklist and three-OS release matrix remain mandatory.

# Accelerate Stable 1.0.0 Promotion

Decision (2026-10-01): following owner approval, prepare and publish `1.0.0` to npm under `latest`, publish matching Official MCP Registry metadata, and create a stable GitHub release from the same verified commit. Skip a separate RC and its default seven-day observation period for this promotion. The exact-commit release checklist and full three-OS release matrix remain mandatory.

Rationale: the public CLI, MCP, configuration and versioned artifact contracts have been frozen since beta.1; ten adapters have documented support boundaries and extensive fixture, corpus, performance and packaging checks. Beta.1 has been available since August 11 and beta.2 since September 6. The subsequent Python unittest discovery repair and dependency security fixes belong in the recommended install. No additional feature is required for 1.0.

Evidence limits: elapsed beta time does not establish a clean observation period after the recent fixes. The owner reports that people use the package, while how they use it is largely unknown by design: local analysis does not send repository usage telemetry. Completed external-user feedback loops are not established by the checked-in records. The owner accepts maintainer validation and exact-release checks as the promotion basis, replacing the external-cohort threshold without requiring visibility into private usage. This is an explicit accelerated-promotion decision, not a claim that the former RC or feedback gates were completed.

Maintenance: the project is maintained as time permits, with no promised feature schedule or response time. Users can propose focused PRs with reproducible evidence and regression coverage; acceptance remains subject to scope and review. Stable means a compatibility commitment within documented boundaries, not an ongoing feature-delivery obligation.

Scope: Dart remains experimental; native test generation and additional languages remain deferred. Supported behavior stays bounded by the adapter matrices. Compatible correctness and security fixes follow as patches; compatible features as minor releases; public contract breaks require a major release and migration guidance. Publication results are recorded separately from preparation in the release notes and publication ledger.

# Publish Beta.2 Without Promoting The Default Channel

Decision (2026-09-06): following explicit owner approval to start release/publication, squash-merge preparation PR #276 and publish `1.0.0-beta.2` from `75ae521d5d34a80d40d397cdd0a52ba68e7d0646`. Publish to npm under `beta`, matching Official MCP Registry metadata, and a GitHub prerelease/tag at that exact commit. Keep npm `latest` on `0.3.0`; do not add `next`, promote Dart, enable generation, or approve RC/stable.

Evidence: the final commit passed local release/strict metadata gates and the [manually dispatched three-OS release matrix](https://github.com/RepoAssay/repo-test-architect/actions/runs/34026826589), with 1,435 tests per OS. Official publisher 1.8.1 validated the manifest. The checked tarball was published with lifecycle scripts disabled; public-registry clean install and beta.1 upgrade passed on macOS with matching integrity, three binaries, diagnostics, MCP initialization, 19 tools, and Dart fixture analysis. The exact Registry version is active. See the [publication ledger](distribution-metrics.md#beta2-publication--2026-09-06) for timestamps and downstream limitations.

Observation: start the fourteen-day clean window at npm publication, September 6 at 10:20 UTC. Continue Linux/Windows public-registry installation and upgrade checks and real-repository feedback. The conditional September 20–22 RC review remains evidence-gated; the default six-week beta period reaches September 22. This publication does not establish external adoption or waive the external-feedback requirement.

Operational note: Registry browser OAuth granted only the personal namespace despite verified public RepoAssay owner membership. Re-authentication using the existing GitHub CLI credential with `read:org` through the official publisher's token-login route succeeded. No new token, organization-permission change, or publishing workflow was introduced; see [Registry login troubleshooting](distribution.md#registry-login-troubleshooting).

# Prepare Beta.2 And An Evidence-Gated RC Review

Decision (2026-09-06): prepare `1.0.0-beta.2` after merging experimental Dart/Flutter support, cross-adapter trust repairs, security dependency updates and the contributor documentation correction. Align npm, runtime MCP, diagnostics and Registry manifest versions. Publication remains a separate owner-approved action under `beta`; do not move `latest`, promote Dart, add another language, or enable native generation.

Rationale: beta.1 was published on August 11, earlier than the old planning windows. The new capability and supported-boundary fixes need a fresh published beta for validation. The merged baseline passes local release checks and PR portability checks, and the repaired ownership cases preserve eighteen pinned audit digests. These facts justify another beta candidate, not a waiver of external feedback or exact-publication-commit verification.

Plan: allow at least fourteen clean days of active beta.2 installation, upgrade, CLI/MCP and real-repository validation from its publication date, with an RC readiness review around September 20–22 if timing and evidence permit. September 22 reaches the default six weeks since beta.1. This updates the old November/December calendar targets without weakening promotion gates. Seek the external cohort or explicitly review comparable evidence; no such waiver is granted by this preparation. A blocker fix resets the clean window, and the formal RC requires at least seven clean days before a separate stable-release approval.

Revisit when: the versioned candidate passes the manually dispatched three-OS release matrix, publication and Registry-channel choices are approved, beta feedback identifies a blocker, or the RC readiness review is due. If the candidate is squash-merged, its publication SHA must receive its own exact-commit checks.

# Prepare The First Beta Candidate Without Pre-Approving Publication

Decision: prepare `1.0.0-beta.1` with aligned npm, runtime MCP, diagnostic, and Official MCP Registry manifest versions; freeze the existing CLI names, 19 MCP tool names, versioned artifact schemas, configuration behavior, and bounded adapter support promises for candidate review. Keep publication under the `beta` tag as a separate owner-approved action after the remaining promotion evidence and exact-commit checks are recorded.

Rationale: the candidate adds protocol-standard MCP output schemas and structured content while preserving serialized JSON text, and it improves the weakest tool-routing contracts without changing deterministic audit behavior. The complete local suite passes 1,362 tests, but candidate preparation is not evidence that the external-feedback alternative, 14-day clean period, exact-commit three-operating-system matrix, registry validation, or irreversible publication steps have passed.

Revisit when: a pre-publication contract change requires a new candidate, the remaining beta gates produce a go/no-go decision, or `1.0.0-beta.1` is approved for npm and matching MCP Registry publication.

# Executor Evaluation Does Not Enable Product Generation

Decision: add one dependency-free, non-shipping JavaScript executor evaluation that consumes a selected stable plan item and its execution hint. Give two replaceable checked-in profiles the same frozen context; allow the evaluator to write exactly one intended test file in a temporary copy, run the exact adapter-owned command, permit at most one repair, and require a controlled source fault to produce a meaningful failure. Keep `generate_selected_test` returning `generation-deferred/v1`.

Rationale: the direct profile passes immediately, while the repair profile produces a classified assertion failure and succeeds on its only repair. Both preserve the selected audit identity and source signals, follow six repository conventions, touch no unrelated path, and catch the controlled fault. The versioned fixture/result contracts and alpha/release gate make that evidence repeatable without treating trusted profile modules as an arbitrary-code sandbox or claiming cross-adapter generation readiness.

Revisit when: adapter-specific generation policy and compile/assertion/skipped fixtures broaden the matrix, a real model profile can be evaluated without weakening the write boundary, or product enablement is proposed through the full generation-readiness gate.

# Python Test/Support Facts Are Cached Without Caching Visibility Or Route Decisions

Decision: derive one frozen adapter-local record per Python test/support file and store it in an immutable normalized-path index. Reuse masked content, the top-level function-block mask, parsed functions, and resolved imports across runnable-test, pytest-fixture, and framework-client consumers. Continue evaluating fixture visibility, source-layout ownership, Django URL ownership, client/route matches, and evidence strength in their existing consumers.

Rationale: the exact Django profile attributed 2,488 ms of a 3,823 ms median to test parsing/indexing because unchanged support files were repeatedly masked and parsed. The index lowers the five-run median to 2,129 ms and the test-parsing phase to 844 ms while preserving canonical SHA `541ccfb9779cdd34a9d9d2c338d97117770160f2ff456646b6b625d5d496e222`, `104 / 400 / 197` target counts, and 4,935 relationships. Thirteen checked-in Python example audits remain byte-identical, and a focused mixed-consumer regression proves triple-quoted decoy imports remain inert.

Revisit when: another Python lexical fact is proven immutable and repeatedly derived, the Django exact pin materially regresses, or a proposed cache entry depends on fixture visibility, runtime ownership, or source-specific route/evidence interpretation.

# Swift Test Facts Are Cached Without Caching Evidence Decisions

Decision: derive one frozen adapter-local record per Swift test containing normalized imports and declared ownership facts, masked content, distinct local top-symbol and receiver-symbol declarations, assertion bodies, and identifier positions. Continue evaluating source-owner eligibility, source-symbol uniqueness, member-call shape, and final evidence strength for each source/test pair.

Rationale: the exact-pin profile attributed 14,187 ms to evidence/classification because immutable test text was repeatedly scanned for every source. The cache lowers the Swift Package Index Server five-run median from 14,443 ms to 725 ms and the evidence phase to 407 ms while preserving canonical SHA `73578ce9b98f0e1f3d688c0159bc7969d235cb27f73a8bc2be0f4bdccb7b5db8`, `86 / 96 / 168` target counts, and 265 relationships. A live comparison caught and fixed the important distinction between extending an imported source type and declaring a test-local shadow before the baseline was accepted.

Revisit when: another Swift fact is proven immutable and repeatedly derived, the exact pin materially regresses, or a source/test ownership rule would tempt the cache to make a source-specific evidence decision.

# Exact-Pin Profiles Select Adapter-Local Test Fact Reuse

Decision: optimize Swift before Python. Build immutable per-test Swift facts for import ownership, masked code, assertion regions, and reusable symbol-search inputs, then handle Python separately with parsed test/support-file reuse across runnable tests, fixtures, imports, and framework-client analysis. Do not treat shared traversal or a universal parser as a latency optimization for either adapter.

Rationale: at the exact Swift Package Index Server pin, evidence/classification accounts for a 14,187 ms phase median within a 14,443 ms audit, and CPU samples are dominated by repeated test import scans, Swift masking, and symbol usage. At the exact Django pin, test parsing/indexing accounts for 2,488 ms within a 3,823 ms audit, with repeated Python masking, function parsing, and import binding spread across consumers. Traversal medians are only 17 ms and 154 ms. Both five-run profiles preserve the existing canonical audit SHA and artifact counts.

Revisit when: either completed adapter-local index regresses at its exact pin, or another adapter demonstrates the same repeated immutable-fact shape without requiring shared language semantics.

# PHP And Elixir Prove The First Shared Traversal Boundary

Decision: migrate only PHP and Elixir to a private shared module for portable repository paths, changed-path normalization, deterministic UTF-8 traversal, explicit symbolic-link skipping, and path ordering. Require each adapter to supply its own ignored names, nested-owner callback, and file inclusion policy. Defer a shared file index because neither migration needs one.

Rationale: the two readers had identical traversal control flow and output records but different Composer/Mix ownership and file policies. Keeping those differences as callbacks removes duplicated mechanics without moving ecosystem proof into the kernel. Focused regressions lock nested roots, ignored/generated directories, symlinks, Windows-style changes, UTF-8 content, and ordering; profiled Swift/Python work remains independent.

Revisit when: another adapter has matching traversal semantics plus its own symlink and nested-owner regressions, or a concrete migration demonstrates that a derived normalized file index reduces repeated work without changing ambiguity or record order.

# Audit Phase Timings Stay Development-Only

Decision: let direct Swift and Python audits emit five ordered phase events only when an internal callback is supplied. Collect five-run samples and medians through exact-pin corpus measurement, while keeping timings out of `audit/v1`, canonical digests, CLI/MCP audit output, and local MCP diagnostics.

Rationale: the 14,484 ms Swift Package Index Server median and 3,786 ms Django median establish latency pressure but cannot identify whether traversal, ownership parsing, source indexing, test parsing, or evidence assembly dominates. Callback-only instrumentation measures the production algorithm without adding public schema fields or ambient telemetry. Ordinary registry calls pass no callback, so disabled audits create no timing events; profiled corpus runs still prove one canonical digest across every sample.

Revisit when: five-run profiles at both exact pins identify the first adapter-local repeated-scan hotspot, or another adapter becomes a measured latency outlier that justifies opting into the same internal hook.

# The First Shared Kernel Owns Mechanics, Not Ecosystem Proof

Decision: limit the first shared audit kernel to portable repository paths and deterministic UTF-8 text-file traversal behind adapter-supplied ignore, prune, inclusion, and symbolic-link policies. Migrate PHP and Elixir first. Keep lexical masking, balanced parsing, build ownership, source/test discovery, command selection, classification, blockers, and evidence inference inside each adapter.

Rationale: all ten primary adapter entrypoints independently implement repository reading, path normalization, changed-path normalization, risk ordering, and regex escaping. PHP and Elixir have the closest existing reader control flow and the same sorted record shape, while their nested Composer/Mix boundaries remain expressible as separate policies. Similar delimiter loops and evidence helpers do not share one semantic contract. The exact Swift Package Index Server and Django medians remain 14,484 ms and 3,786 ms, but those totals do not identify a hotspot; five development-only phase timings must precede optimization.

Revisit when: the PHP/Elixir migration preserves every corpus digest and portable ownership regression, or phase evidence identifies another behavior-identical primitive or adapter-local repeated scan worth changing.

# Elixir Promotes At Its Bounded Mix/ExUnit Matrix

Decision: promote `elixir` from experimental to supported without adding ownership, command, evidence, or framework semantics. Keep future experimental cohorts valid only when they satisfy the existing complete three-role corpus contract.

Rationale: exact Jason, Plug, and Absinthe pins fill the conventional-library, framework-heavy, and difficult-ownership roles. Five clean standardized audits per pin preserve their canonical digests, all 21 Elixir scorecard areas pass, and unchanged native commands pass 445, 688, and 1,501 checks respectively. Shared conformance, implementation coverage, the generated 400-source/200-test gate, native fixture, golden/model-consistency artifacts, packaging, alpha, and release checks provide the same promotion infrastructure as every other supported adapter. Promotion closes an administrative maturity gap; it does not imply Mix evaluation, framework reachability, general macro expansion, or any other excluded behavior.

Revisit when: a supported-boundary repository produces a false ownership, command, or evidence claim, or a new Elixir shape has exact positive and negative live proof strong enough to widen the matrix.

# Elixir Corpus Review Passes Without Semantic Widening

Decision: mark detection, ownership, command, evidence, ranking, stability, and performance as passing for the exact Jason, Plug, and Absinthe corpus pins. Keep Elixir experimental until a separate PR changes the registry and public support claim.

Rationale: five clean standardized audits per pin retained the reviewed semantic splits and the prior canonical digests: Jason `3 / 7 / 0`, 10 relationships, and a 10 ms median; Plug `9 / 33 / 0`, 44 relationships, and a 181 ms median; Absinthe `135 / 80 / 50`, 121 relationships, and an 865 ms median. The unchanged `mix test` command passed 445, 688, and 1,501 checks respectively, dependency installation left tracked files clean, and post-native audits retained every digest. All 210 corpus cells now pass without adding adapter behavior.

Revisit when: a pin or supported boundary changes, a reviewed false-confidence result appears, or the separate Elixir promotion slice evaluates the registry and public documentation claim.

# Experimental Corpus Cohorts Stay Pending Until Standardized Review

Decision: every supported adapter remains mandatory in `validation-corpus/v1`; a registered experimental adapter may join only as a complete conventional, framework-heavy, and difficult-ownership cohort. Historical observations may seed required semantic counts and the reviewed command, but every scorecard area stays pending until the exact pin is freshly measured and reviewed through the standard process. Corpus presence does not change registry maturity.

Rationale: Jason, Plug, and Absinthe already supply exact pins and bounded live reports, but copying their historical timings or digests directly into passing promotion records would bypass the shared measurement gate. Staging all three together keeps role completeness enforceable, exposes 189/210 review completeness and 21 pending areas honestly, and lets the measurement tool address each case without widening Elixir behavior.

Revisit when: a second experimental adapter needs staging, the corpus schema must carry lifecycle metadata independently of the registry, or Elixir reaches 21 of 21 reviewed passes and is ready for a separate promotion decision.

# Portfolio Review Prioritizes Elixir Promotion And Shared Trust Over Immediate Breadth

Decision: promote Elixir through the existing three-role/21-area corpus gate before semantic expansion; then extract only behavior-identical shared audit primitives and profile the largest Swift/Python pins. Evaluate one bounded executor loop without enabling product generation. Do not select an eleventh adapter until explicit user/request evidence exists; retain C++/CMake and Dart/Flutter as discovery candidates rather than a committed order.

Rationale: at the time of the review, nine supported adapters held 189 of 189 reviewed corpus passes, while Elixir had equivalent Jason, Plug, and Absinthe live roles but no standardized corpus entry. The ten primary runtime implementations and audit tests total 28,777 lines before helper modules and the JavaScript TypeScript mirror, and exact corpus observations expose interactive latency pressure at 14.5 seconds for Swift and 3.8 seconds for Python. The issue tracker contained no adapter requests, so popularity alone could not establish product demand. The staged plan closes the only maturity inconsistency, reduces portfolio-wide maintenance/performance risk, preserves the audit-first trust boundary around generation, and collects better demand before accepting permanent ecosystem cost.

Revisit when: a false high-confidence result, security/release regression, repeated adapter requests, large-repository performance regression, or executor evaluation changes the relative risk and leverage.

# Elixir Resolves Literal Local ExUnit Wrappers And Conventional Mix Tasks

Decision: recognize `test/support` only through a literal test-environment `elixirc_paths` declaration, then resolve exact app-owned `__using__/1` chains to one `use ExUnit.Case`. Own conventional `Mix.Tasks.*` source/test pairs, repeated conventional declarations only when every match has the same exact FQN, and one terminal all-uppercase acronym namespace whose concatenated terminal matches the snake-case path. Keep helper imports, framework execution, and general macro expansion outside direct evidence.

Rationale: the blind difficult-ownership audit pinned `absinthe-graphql/absinthe` at `de0e411f3ca4f31ad8cf5e31921c735aa3b0f986`. It found 215 runtime candidates but only 5 covered targets and 6 relationships, and withheld the command because six exact source files were unresolved. The correction owns all 265 source files, resolves Absinthe's exact local ExUnit wrapper chains, returns high confidence with 135 untested and 80 covered candidates, records 121 relationships, emits `mix test`, and produces one canonical digest across five runs. Native `mix test` passes 1,501 tests with three excluded. The remaining candidates stay uncredited where coverage depends on imports, helpers, generated schemas, or macro-expanded runtime behavior.

Revisit when: portfolio analysis identifies Elixir promotion as the next investment, or another pinned repository demonstrates a distinct bounded Mix/ExUnit rule without requiring general project evaluation.

# Elixir Preserves Exact Acronyms And Static ExUnit Startup Without Framework Inference

Decision: permit case-normalized exact source-path segments, one terminal singular protocol for an otherwise exact plural path, and direct `ExUnit.start(...)` with bounded static scalar keyword options. Retain exactly one app-owned primary declaration, collision blocking, and test-body-scoped direct evidence; do not infer Plug, behaviour, protocol-implementation, or OTP reachability.

Rationale: the blind framework-heavy audit pinned `elixir-plug/plug` at `2463704245eccacb2c528d7651cf86120b9f0543`. It found 26 covered modules and 34 relationships but withheld the command because ten exact sources preserve acronyms or singular protocol ownership and the helper supplies a static receive timeout. The correction returns high confidence, 9 untested and 33 covered candidates, 44 relationships, no blockers, and one canonical digest across five runs. Native `mix test` passes 612 tests and 76 doctests, while the remaining compatibility, internal, parser, behaviour, and OTP modules stay uncredited without exact test-body calls.

Revisit when: a difficult-ownership repository demonstrates a distinct static project or command graph, or a representative corpus justifies a separately bounded framework-evidence rule.

# Elixir's First Live Expansion Stays App-Owned And Test-Body-Scoped

Decision: accept exact `App.MixProject` or legacy `App.Mixfile`, conventional or app-prefixed flat-path primary modules and protocols, app-owned primary `*Test` modules with nested fixtures, and exact grouped aliases. Attribute direct calls only inside extracted test bodies; block duplicate source FQNs and multiple primary test modules. Ignore `_build/` and `deps/` in shared detection and source statistics.

Rationale: the blind audit pinned `michalmuskala/jason` at `4ede42858eb19f80ec9e863aab52df466eab8608`. The foundation returned 10 untested candidates, zero evidence, low confidence, and no command despite a native `mix test` run passing 410 tests, 26 doctests, and 9 properties. The bounded correction returns high confidence, 3 untested and 7 covered candidates, 10 relationships, no blockers, and one stable canonical digest across five runs. Scoping evidence to literal test bodies removed a false call originating in a nested protocol implementation, while explicit doctest, helper-flow, and protocol-implementation exclusions keep the remaining gaps honest.

Revisit when: a distinct framework-heavy or difficult-ownership repository demonstrates another exact ownership, command, or evidence shape without requiring general Mix evaluation or framework inference.

# Elixir Starts Experimental At A Conventional Mix/ExUnit Boundary

Decision: register `elixir` as experimental for one conventional Mix application with one literal app, matching MixProject and path-owned `lib/` modules; recognize conventional runnable ExUnit modules and direct exact module calls; emit `mix test` only when the complete foundation is proven.

Rationale: this establishes the full shared adapter contract and a native executable fixture without claiming Mix evaluation or dynamic Elixir semantics. The generated 400-source/200-test audit records exactly 200 covered and 200 untested targets with 200 direct relationships inside the five-second cross-platform ceiling. Umbrellas, Phoenix/Ecto, doctests, custom paths, macros, protocols, helper reachability, and dynamic project metadata remain explicit exclusions until live repositories justify bounded support.

Revisit when: the first blind public-repository audits expose a conventional ownership, ExUnit discovery, evidence, or command shape that can be added without general Mix evaluation.

# PHP Source-Owned Test Bases And Same-Namespace References Stay Exact

Decision: allow one conventional PHPUnit test to inherit through one uniquely PSR-4-owned repository base below either the literal source or test mappings when that base directly resolves to `PHPUnit\Framework\TestCase`. Resolve an unqualified class reference to one unique owned source in the runnable test's exact namespace only when no direct import shadows that short name.

Rationale: the blind post-promotion audit pinned `Seldaek/monolog` at `57eb1028342134e701e77c617565d51b6e5a2a53`. Its 88 conventional tests inherit from source-owned `Monolog\Test\MonologTestCase`, and its mirrored namespaces use unqualified owned classes extensively. The installed-package baseline was stable at 104 untested, 4 covered, 13 skipped, and 4 relationships. The bounded correction is stable at 25 untested, 83 covered, 13 skipped, and 125 relationships across 81 test files. Five corrected process-level audits share digest `ad21f9a5825e5bd16a6ec6553f291ae5eca5a9418e1a92f3ef468ba91025b1f9`. Duplicate cross-root FQNs and explicit alias shadows remain negative controls.

The exact `composer test` command executes but the pinned repository currently has two formatter errors and one `ErrorHandlerTest` failure locally, alongside environment-dependent skips; upstream CI for the same commit also fails. Audit confidence continues to describe static ownership and command proof, not a promise that an upstream test suite is green or locally provisioned.

Revisit when: a pinned repository proves a deeper unique test-base chain, inheritance-as-evidence, or another PHP namespace form without requiring general Composer loading or arbitrary name resolution.

# PHP Promotes To Supported At Its Bounded Composer Boundary

Decision: promote PHP from experimental to supported while retaining the exact Composer/PSR-4/PHPUnit ownership, command, evidence, and blocker boundaries in the PHP support matrix. Extend `validation-corpus/v1` so `observed.testCommand` may be `null` when command review proves that execution must be withheld.

Rationale: brick/math, Guzzle, and Ramsey UUID now fill the conventional-library/service, framework-heavy, and difficult-ownership corpus roles. Fresh five-run measurements are digest-stable at `7 / 14 / 1` with 34 relationships and a 32 ms median, `12 / 39 / 17` with 112 relationships and an 83 ms median, and `29 / 54 / 31` with 168 relationships and a 32 ms median. All 21 PHP detection, ownership, command, evidence, ranking, stability, and performance areas pass. The command score correctly represents two negative controls: brick/math withholds a bootstrap-dependent command and Guzzle withholds bare PHPUnit that omits service orchestration; Ramsey UUID selects its proven `composer test` graph. Their repository-native workflows pass, and the generated 400-source/200-test gate, native fixture, shared conformance, implementation coverage, golden/model-consistency artifacts, packaging, and cross-platform checks match the existing supported adapters.

Revisit when: a supported-boundary repository produces a false ownership, command, or evidence claim, or when another bounded Composer, PHPUnit, Pest, or framework shape has exact live proof strong enough to widen the matrix.

# Minitest Spec Discovery And Custom Suite Commands Stay Coupled

Decision: keep Minitest's bare `describe`/`it` spec DSL and repository-specific setup-partitioned suite commands outside the Ruby supported boundary until both can be owned together. Do not remove the runnable-test blocker merely because a `test/**/*_test.rb` file contains spec-like syntax.

Rationale: the first blind post-promotion audit pinned `licensee/licensed` at `2db4c2a2743e159e9bf1931c9c3b2df2de8ff4bf`. Its 51 test files contain 235 `describe` declarations and 631 `it` declarations but zero supported `test_*` methods. Five audits stay stable at 48 untested, zero covered, five skipped, zero relationships, and a 20 ms median. The default `bundle exec rake test` executes but fails because the repository's source suites require separate setup jobs; the custom `script/test core` command passes 330 runs and 1,063 assertions. Adding DSL discovery alone would turn an accurate blocker into false command confidence.

Revisit when: exact helper-owned Minitest activation, bounded nested spec execution, assertion evidence, and one statically owned safe suite command can be proven together against Licensed plus a simpler positive control.

# Ruby Promotes To Supported At Its Bounded Bundler Boundary

Decision: promote Ruby from experimental to supported while retaining the exact Bundler/Minitest/RSpec ownership, command, evidence, and blocker boundaries in the Ruby support matrix.

Rationale: rubyzip, Faraday, and Diplomat now fill the conventional-library/service, framework-heavy, and difficult-ownership corpus roles. Their exact pinned checkouts are blocker-free and stable across fresh five-run standardized measurements, all 21 Ruby detection, ownership, command, evidence, ranking, stability, and performance areas pass review, and their selected native suites pass 412 Minitest runs, 639 Faraday RSpec examples, and 281 Diplomat RSpec examples. The generated 400-source/200-test gate, shared conformance, implementation coverage, golden/model-consistency artifacts, package verification, and cross-platform checks supply the same promotion infrastructure as the existing supported adapters.

Revisit when: Rails, partial/path gemspec graphs, broader RSpec execution semantics, or another Ruby repository shape has exact live evidence strong enough to widen the supported matrix.

# Ruby Shared Examples Require Exact Same-File Literal Inclusion

Decision: treat an RSpec shared `it` or `specify` body as runnable only when an earlier same-file `shared_examples` or `shared_examples_for` declaration has one exact literal name, no parameters, and exactly one nearest visible declaration selected by a direct constant-owned literal `it_behaves_like` or `include_examples`. Bind the inclusion owner's `described_class` and reuse the existing direct call, stable local, and assertion rules. Dormant shared bodies contribute no usage. Reject cross-file, parameterized, dynamic, block-bearing, shared-context, duplicate-nearest, nested-chain, legacy-alias, shared-memo, and shared-helper forms.

Rationale: pinned Faraday passes 639 examples with 95.04% line coverage while exercising exact same-file literal declarations and inclusions. Its existing 8/22/3 candidate split and 45 relationships remain stable at 6 asserted, 1 called, 25 exact reference-only, and 13 naming because the recovered bodies either reinforce an existing assertion or cross unsupported subject/memo/generated-reader flow. Factory Bot passes 764 examples with 98.51% line coverage and remains stable at 21/28/4 with 56 relationships because its prominent shared examples require parameters, inclusion blocks, a legacy alias, memos, or implicit matchers. Focused regressions prove both exact binding and removal of dormant-body false positives.

Revisit when: a pinned repository justifies cross-file registry ownership, parameter binding, exact inclusion-block overrides, shared memo/helper execution, or a legacy inclusion alias without executing arbitrary RSpec DSL.

# Ruby Helper And Factory Returns Require One Exact Constructor Expression

Decision: retain receiver identity through one direct source singleton factory only when its entire body is `new(...)` or `self.new(...)`, and through one same-file RSpec group helper only when its entire body is `Constant.new(...)` or exact group-owned `described_class.new(...)`. Require the existing direct initializer, non-overridden `.new`, direct instance method, stable receiver local, and assertion boundaries. Reject shared, cross-file, Minitest, chained, wrapped, multi-statement, overridden, cross-owner, lexically unqualified, and deeper flow.

Rationale: pinned `dinie-tech/sdk-ruby` at `11048303d772928775ca35e05465749dada24f78` uses exact same-group `described_class` constructor helpers for `HttpClient` and `TokenManager`. The rule preserves its 26 untested, 19 covered, 11 skipped, and 47 relationships while moving three reviewed links to asserted usage; 579 native RSpec examples pass. Five clean audits share digest `6d89b3608d2f4d8d330a61721082430e91a036ebf3d6fb10f8f001db70c744d6` with a 180.239 ms median. CGRateS passes 27 examples but remains audit-identical because its helpers use unqualified lexical constants, providing a useful negative control.

Revisit when: a pinned repository justifies Minitest or cross-file helper ownership, unqualified lexical constant resolution, direct helper-call chaining, or another return shape without executing arbitrary Ruby.

## Ruby Per-File RSpec Helper Loading Requires The Exact Conventional Path

Decision: in a runnable `spec/**/*_spec.rb` file, resolve an exact zero-indented literal `require "spec_helper"` or `require("spec_helper")` specifically to the repository-owned `spec/spec_helper.rb`. Give that helper priority over a same-named `lib/spec_helper.rb`, matching RSpec's project load-path order, and count it as the first edge in the existing three-edge graph. Keep nested, computed, interpolated, alternate-name, explicit `spec/`-path, missing-helper, and non-RSpec forms uncredited.

Rationale: RSpec adds its conventional `spec/` default path to `$LOAD_PATH`, and 23 runnable files in pinned Diplomat explicitly load `spec_helper`; the root `.rspec` does not. The helper's exact `require "diplomat"` makes `lib/diplomat.rb` reachable without proving its dynamic `require_libs` fan-out. Diplomat moves from 9/20/3 to 8/21/3 with six exact referenced relationships plus the existing 20 naming links: one exact relationship is asserted, one called, and four reference-only. Its 281 native examples pass, five audits share one digest, and rubyzip, Faraday, and Factory Bot retain their prior counts.

Revisit when: another pinned repository justifies a different RSpec default path, another finite conventional helper name, syntactic nesting analysis, or exact static expansion of a helper-owned source fan-out.

## Ruby Multi-Gemspec Ownership Requires A Complete Exact Named Set

Decision: treat multiple root gemspecs as one conventional Bundler gem project only when the root `Gemfile` contains exactly one top-level literal `gemspec name: "NAME"` or `gemspec(name: "NAME")` declaration for every root gemspec and no other gemspec declaration. Each selected name must match one unique exact static gem name declared by `spec.name = "NAME"` or the first literal argument to `Gem::Specification.new`. Admit all root gemspecs as setup, test-dependency, command, and `lib/` load-path ownership together. Keep partial, duplicate, unknown, nested, computed, path-based, hash-rocket, extra-option, or dynamically named sets blocked.

Rationale: pinned Diplomat contains `diplomat.gemspec` and `diplomatic_bag.gemspec`, selects both by exact name, and passes 281 RSpec examples. The rule removes its only blocker, changes confidence from medium to high, classifies it as a Ruby gem, and selects `bundle exec rspec` while preserving the 9 untested, 20 covered, 3 skipped, and 20 naming-only relationship graph. Five before and after audits are independently digest-stable. Database Cleaner deliberately selects only one of its two root gemspecs and therefore remains blocked until per-gem source ownership can be proven.

Revisit when: a pinned repository justifies exact `development_group` or hash-rocket syntax, path-owned gemspecs, partial root selection with statically separable source ownership, or a broader Bundler aggregate without executing gemspec code.

## Ruby RSpec Memoized Receivers Require Exact One-Line Constructors

Decision: inside a runnable RSpec `it` or `specify` body, allow a receiver declared by exact one-line `let(:name) { Constant.new(...) }`, `let(:name) { described_class.new(...) }`, named `subject(:name) { ... }`, or unnamed `subject { ... }` to gain the existing direct instance-method and assertion usage. The declaration and example must share a normal `describe` or `context` scope; the nearest declaration wins, including an unsupported inner declaration that blocks an outer exact binding. Named subjects expose both their declared helper and `subject`. Preserve direct `initialize` and instance-method ownership, `.new` override rejection, example-local reassignment or block-shadow rejection, and exact `described_class` group ownership. Do not credit eager, multiline, chained, block-bearing, aliased, computed, shared-example, or implicit-matcher forms.

Rationale: the exact Faraday pin retains its 8/22 candidate split and 45-link graph while upgrading three reviewed relationships: `Faraday::Connection` from called to asserted and `Faraday::Error` plus `Faraday::Response` from reference-only to asserted. The resulting split is 6 asserted, 1 called, 25 exact reference-only, and 13 naming relationships. Factory Bot remains unchanged at 21 asserted, 2 called, 20 exact reference-only, and 13 naming relationships because its remaining memoized shapes cross generated or inherited methods, constructor blocks, shared examples, or implicit matchers. Both native RSpec suites pass, and five audits of each exact pin are digest-stable.

Revisit when: another exact pin justifies multiline or eager memo declarations, implicit matchers, shared-example parameter binding, or generated and inherited method ownership without executing RSpec.

## Ruby RSpec `described_class` Requires An Exact Group Owner

Decision: inside a runnable RSpec `it` or `specify` body, allow `described_class` to stand in for the nearest enclosing static constant-first `describe` owner. A nested string-labelled `describe` or `context` inherits that owner and a nearer exact constant group replaces it. Apply the existing source-method, immutable constructor-local, and assertion rules unchanged. Do not resolve string, variable, derived, parenthesized, multiline, or otherwise dynamic group expressions, and do not derive group identity through hooks, aliases, helpers, or shared examples.

Rationale: the exact Factory Bot pin contains widespread class-oriented specs whose source identity is explicit in the group declaration. The bounded rule leaves its 21/28 candidate split and 56-link graph unchanged while upgrading four reviewed relationships: two from called to asserted and two from reference-only to asserted. The resulting split is 21 asserted, 2 called, 20 exact reference-only, and 13 naming; 764 adapter-selected RSpec examples and the broader upstream RSpec/Cucumber task pass, and five audits are digest-stable.

Revisit when: another exact pin justifies metadata-bearing or multiline group syntax, dynamic shared-example names, or deeper helper-mediated identity without executing RSpec.

## Ruby Instance Usage Requires Direct Immutable Constructor Receivers

Decision: allow an existing exact `ruby-constant-reference` to gain instance-method usage only when a runnable Minitest method or RSpec example binds one local directly from `Constant.new` or an exact group-owned `described_class.new`, that reachable class directly declares `initialize` and the called instance method, the class does not directly override `.new`, and the receiver is neither reassigned nor block-shadowed. Preserve the existing inline or one-stable-result assertion rule. Do not infer identity through helpers, factories, wrapping/chaining, RSpec `let`/`subject` memoization, generated readers/delegators, inheritance, mixins, or dynamic dispatch.

Rationale: the pinned rubyzip audit recovers a real `Zip::File#find_entry` assertion while downgrading two constructor-only claims whose asserted values came through generated `entries` and `size` readers. Its unchanged 19/23 candidate split and 80-link graph now separate into 15 asserted, 24 called, 38 reference-only, and 3 naming relationships. Faraday keeps its unchanged 8/22 split and 45-link graph while downgrading `Faraday::Connection` from asserted to called because `proxy` is generated rather than directly owned. Both exact pins pass their native suites, and five audits of each are digest-stable.

Revisit when: a pinned repository justifies exact `let` or `subject` identity, a direct helper/factory return, generated method ownership, or deeper receiver/result flow without executing Ruby.

## Ruby RSpec Configuration Is One Owned Load Edge

Decision: accept a safe literal `--require NAME` or `--require=NAME` only from the root `.rspec` when it resolves uniquely to one repository-owned root or `spec/` Ruby helper. Seed that helper at depth one in the existing three-edge graph and report `.rspec` as setup; do not execute options or follow dynamic helper loads.

Rationale: pinned Faraday configures `spec_helper` once in `.rspec`, and that helper literally requires the library entrypoint. Ignoring the runner-owned edge left 22 naming-only links despite 639 passing RSpec examples. The bounded edge preserves the unchanged 8/22 candidate split while producing 32 exact and 13 naming relationships, including only five usage upgrades already proven by runnable-body rules. Interpolated, escaping, nested, ambiguous, or dynamic configuration remains uncredited.

Revisit when: multiple public RSpec repositories require another literal option form, an alternate helper load path, or a different finite depth without admitting ambient or executable configuration.

## Ruby Usage Requires Owned Singleton Declarations And Runnable Assertions

Decision: upgrade an existing `ruby-constant-reference` only when a conventional runnable Minitest method or RSpec example contains an exact constant-qualified call to a method declared directly by that uniquely reachable constant. Admit `def self.name`, a direct `class << self` method, and `.new` only when the class directly declares `initialize`. Mark the relationship `asserted` only for a same-line selected Minitest assertion or RSpec `expect`, or one unique unreassigned local result consumed by one of those assertions; otherwise mark it `called`.

Rationale: rubyzip contains exact constructor and class-method calls inside runnable test methods without requiring instance-receiver inference. At the pinned commit, the unchanged 19/23 candidate split and 80-link graph now separate into 16 asserted, 23 called, 38 reference-only, and 3 naming relationships. Setup/helper bodies, wrapped results, instance methods called on constants, `public_send`, custom assertion names, deferred lambdas, and reassigned results remain uncredited or reference-only.

Revisit when: broader RSpec pressure or another pinned gem justifies instance receiver identity, helper calls, multiline assertion flow, `extend self`, delegated/generated methods, or deeper result flow without weakening runnable-body ownership.

## Ruby Constant Evidence Requires Exact Bounded Load Reachability

Decision: emit `ruby-constant-reference` only when a runnable test visibly references one space-indented class/module constant with a unique owner among source files reached through at most three literal repository-owned `require` or `require_relative` edges. Bare requires resolve through `lib/` only when one root gemspec, or one complete exact named root-gemspec set, is statically included by the root Gemfile; relative requires resolve from their owning file. A direct source require is `direct`; helper or entrypoint reachability is `referenced`; no call/assertion usage is inferred.

Rationale: the pinned rubyzip load path is explicit—tests require `test_helper`, the helper requires `zip`, and the entrypoint requires owned source files. Combining that finite graph with exact constant text recovers `lib/zip/file.rb` despite a duplicate basename while keeping the internal `lib/zip/filesystem/file.rb` uncredited because tests do not reference its owned constant. Five runs move the audit from 23/19 to 19/23 untested/covered with 80 relationships and one canonical digest; multiple reachable reopenings, computed loads, partial names, and a fourth edge remain rejected.

Revisit when: a broader require graph is justified by another pinned repository without weakening constant ownership.

## Ruby Begins As An Experimental Conventional-Bundler Adapter

Decision: register Ruby experimentally with one root `Gemfile`, `lib/` source ownership, bounded Minitest/RSpec discovery and commands, and naming-only evidence before attempting Rails or parser-complete Ruby semantics.

Rationale: Ruby's dynamic constant lookup and metaprogramming make broad static evidence easy to overstate. The first exact-pin rubyzip audit proves useful detection, command selection, native verification, candidate classification, and conservative basename attribution while keeping direct calls, ambiguous basenames, custom tasks, alternate test naming, and Rails explicit. Live pressure added only exact `Minitest::TestTask.create` and root-gemspec runner declarations.

Revisit when: a new repository shape justifies widening the now-supported bounded matrix without weakening exact load and constant ownership.

## Audit Graph First

Decision: build a deterministic audit graph before asking a model to explain, prioritize, or generate.

Rationale: repository facts, framework signals, test commands, source classifications, blockers, and risk scores should be repeatable. Model output can vary in wording, but core recommendations should not drift without new evidence.

Revisit when: deterministic adapters can no longer express useful repository evidence without excessive complexity.

## JavaScript And TypeScript First

Decision: use JavaScript and TypeScript as the first supported adapter.

Rationale: the PC environment can run Node locally, fixtures are cheap to build, and the same adapter contract can later support Kotlin, Swift, and other ecosystems.

Revisit when: the JS/TS adapter contract is stable enough to make a second supported adapter cheaper than more JS/TS fixture work.

## Swift As The Second Supported Adapter

Decision: promote Swift to supported alpha maturity alongside JavaScript/TypeScript, bounded by the checked-in Swift alpha support matrix.

Rationale: Swift now exercises the full shared audit pipeline with deterministic SwiftPM, Xcode, Bazel, Vapor, reactive, and framework fixtures; golden audit and plan artifacts; model-consistency locks; blocker behavior; target-qualified symbol evidence; and pinned maintained-repository validation. RxSwift and SwiftNIO exposed and verified ownership boundaries that synthetic fixtures alone did not cover. This is enough to support popular inspectable patterns without claiming manifest execution, native Objective-C classification, or universal Xcode graph resolution.

Revisit when: common supported Swift shapes produce repeatable false ownership or coverage claims, or compiler/build-tool integration can replace conservative static evidence without weakening deterministic local operation.

## Polyglot Detection Before Universal Adapters

Decision: detect project roots and assign adapters per project instead of assuming one repository has one language.

Rationale: real repositories commonly mix frontend, backend, mobile, tooling, generated clients, and package-specific test commands. Project detection lets adapters stay isolated while the core layer handles repository-level ranking.

Revisit when: cross-project dependency analysis becomes necessary for recommendations that cannot be made from isolated project audits.

## Shared Audit Semantics, Adapter-Owned Proof

Decision: keep evidence collection ecosystem-specific while normalizing proven repository facts into shared audit semantics and shared downstream artifacts.

Rationale: languages differ materially in module resolution, build targets, symbol systems, test frameworks, and available compiler tooling. Reusing JavaScript heuristics would create weak or misleading adapters. The reusable product value lives above that boundary: evidence vocabulary, scoring, explanations, ranking, planning, placement, reporting, stats, model-consistency, CLI/MCP transport, and readiness gates.

Planning assumption: approximately 70-80% of the product architecture should remain shared and approximately 20-30% should be adapter-specific. This is directional and must be validated when another adapter reaches supported maturity.

Revisit when: a supported non-JavaScript adapter demonstrates that shared semantics prevent accurate ecosystem-specific evidence, or measured implementation effort differs materially from the planning assumption.

## Harden Supported Adapters Before Adding Ecosystems

Decision: after the first public alpha, prioritize deeper validation and conservative evidence for JavaScript/TypeScript, Python, Swift, and bounded Kotlin/JVM before adding another language adapter.

Rationale: the current four adapters cover a broad share of likely repositories. Improving project ownership, command accuracy, source-to-test evidence, blocker behavior, real-repository validation, and performance now creates more user trust than adding a shallow fifth adapter. The [Adapter Hardening Plan](adapter-hardening-plan.md) defines the corpus, scorecard, bounded slices, and pull-request routine.

Revisit when: all four adapters meet the hardening definition of done, or repeated user demand identifies an unsupported ecosystem whose value clearly exceeds the remaining trust work.

## Go As The Fifth Adapter Spike

Decision: begin the next ecosystem with a bounded experimental Go adapter for conventional single-module `go.mod` projects and standard-library tests.

Rationale: Go has strong static project, package, test-file, runnable-test, and command conventions. It exercises package-colocated tests and external `_test` packages while keeping the first build/test matrix smaller than .NET, Rust, or dynamic framework ecosystems. The first slice can therefore prove a useful `go-symbol-reference` relationship without executing repository code or weakening the shared evidence contract. The checked-in fixture subsequently passed native `go test ./...`, `go test -race ./...`, and `gofmt` validation with Go 1.26.5 on Darwin arm64.

Revisit when: common Go repositories show that alternate execution models must enter the bounded support claim.

## Preserve Go Workspace Module Ownership

Decision: parse bounded literal `go.work` `use` directives but continue auditing each declared `go.mod` as an independent project with its own module-local `go test ./...` command.

Rationale: Go workspaces activate multiple main modules without turning the workspace directory into one module. Preserving module roots keeps candidate paths, evidence, changed-file filtering, blockers, and commands attached to the source they own. Repository-contained single and block declarations are deterministic; omitted modules, escaping or absolute paths, missing module markers, and malformed declarations suppress commands instead of guessing.

Revisit when: pinned repositories show that repository-external workspace members, workspace `replace` effects, or an explicit aggregate execution strategy can be modeled without weakening ownership or portability.

## Promote Bounded Go To Supported Alpha

Decision: promote the bounded Go adapter from experimental to supported alpha maturity.

Rationale: the conventional-library, HTTP/service, and difficult-workspace roles are pinned and pass all 21 shared validation-corpus areas. Those reviews corrected real ownership and evidence gaps without leaving an unresolved command or direct-evidence upgrade. A generated 400-source/200-test module additionally locks 200 covered candidates, 200 untested candidates, zero skipped candidates, 200 evidence links, and a broad 5-second regression ceiling. The package, CLI, MCP, schema, documentation, conformance, coverage, and release checks now treat Go as a supported adapter while retaining the explicit exclusions in [Go Alpha Support](go-alpha-support.md).

Revisit when: repeated audits inside the documented boundary produce false ownership, verification-command, or direct-evidence claims, or when enough evidence supports expanding beyond static standard-library tests and bounded source relationships.

## Readiness-Gated Release Lifecycle

Decision: use flexible planning windows for public alpha, beta, release candidates, and `1.0`, while making readiness evidence—not a promised calendar date—the promotion authority. Keep the current `0.x` line as public alpha, target `1.0.0-beta.N` and `1.0.0-rc.N` as formal prerelease channels, and promote `1.0.0` to npm `latest` only after its stable gates pass.

Rationale: the product is owner-operated and can develop faster or slower than an initial estimate. Directional dates make sequencing visible, while adapter trust, real-user feedback, compatibility freezes, clean observation periods, and exact-commit distribution checks prevent a date from forcing an immature release. The release owners may accelerate when equivalent evidence already exists and the rationale is recorded, or delay without exception when more confidence is useful.

Revisit when: real release history shows that the planning windows, feedback thresholds, npm tags, or stable cadence in the [Release Lifecycle](release-lifecycle.md) no longer fit the product or its users.

## Local Stdio MCP First

Decision: start with local stdio MCP distribution rather than hosted remote MCP.

Rationale: repository audit needs local source, Git, and test execution context. Keeping repo access local reduces security risk and avoids uploading private source by default.

Revisit when: hosted features are limited to aggregate reporting, evals, policy packs, or model-consistency comparisons with authentication and least-privilege tool access.

## SDK Stdio Wrapper Over Deterministic Tools

Decision: mount the existing dependency-free tool descriptors and dispatcher through `@modelcontextprotocol/sdk` for local stdio transport.

Rationale: the deterministic tool surface should remain testable without transport dependencies, while the shipped MCP binary should use the official SDK protocol implementation.

Revisit when: SDK transport behavior conflicts with required client compatibility or a hosted transport is added.

## Host-Owned Model And Subagent Orchestration

Decision: keep model routing, token and cost budgets, permissions, context management, and subagent lifecycle in the MCP client or agent host. Repo Test Architect emits deterministic advisory `plan-execution-hints/v1` metadata, but its MCP tools do not silently invoke paid models or spawn opaque workers.

Rationale: Codex, Claude Code, Cursor, local agents, and future clients already have different orchestration and permission systems. Duplicating that control inside the MCP server would create double orchestration, hidden cost, provider coupling, and harder-to-reproduce behavior. The audit graph can reduce cost more effectively by proving repository facts before any model is selected and by describing task complexity, minimal context, parallel safety, and review needs in a provider-neutral form.

The companion hint artifact is derived from existing plan fields and leaves `plan/v1` and `project-test-plan/v1` unchanged. It describes bounded complexity, known context, parallel safety, a provider-neutral role, and repository-reasoning need. Clients may ignore it without changing audit or plan semantics.

Revisit when: multiple MCP hosts provide evidence that the current hint vocabulary is insufficient, or a separately authorized executor service is introduced with explicit budgets and observable model calls.

## Kotlin Multiplatform JVM As A Bounded Module-Graph Slice

Decision: own Kotlin Multiplatform when the audited root is one Gradle module, or a settings-owned aggregate whose complete set of conventional child modules are KMP modules, with conventional `commonMain`/`commonTest` and target-derived main/test layouts plus exactly one literal `jvm()` or `jvm("name")` declaration per source module. Aggregate verification uses module-qualified target tasks. Cross-module evidence starts from direct test-source-set dependencies or the test module's explicitly exported main dependencies, then follows cycle-safe literal `api(project(":module"))` edges within the common or JVM visibility graph.

Rationale: a literal JVM target provides a deterministic `<targetName>Test` task and a small source-set graph: `commonTest` reaches only `commonMain`, while the target-derived test source set reaches both common and target-specific production code. Kotlin's documented common-source-set propagation selects the dependency module's JVM variant for target tests, and its source-set DSL defines `api` as exposed while `implementation` remains internal. Complete settings ownership plus literal, source-set-qualified export traversal keeps the graph deterministic without treating mixed, remapped, computed, exclusion-bearing, or custom-hierarchy builds as generic multiplatform support.

Revisit when: representative public repositories justify deterministic support for computed or multiple JVM targets, custom source-set hierarchies, mixed aggregates, type-safe project accessors, or non-literal dependency declarations.

## Native Generation Deferred

Decision: keep `generate_selected_test` as a deferred artifact until adapter-specific generation rules and repair-loop coverage exist.

Rationale: useful test strategy is the differentiator. Generating tests before the audit is trustworthy risks producing meaningless tests, invented infrastructure, or false confidence.

Revisit when: a fixture proves generation, exact test command execution, failure parsing, and repair for one adapter without editing production code.

## Audit Contract Before Executors

Decision: treat the deterministic audit artifacts as the stable product contract and keep every test-writing workflow as a replaceable downstream consumer.

Rationale: humans, coding agents, language models, CI policies, and external test tools should be able to trust the same repository evidence and choose independently how to act on it. Model-specific prompting, implementation style, and repair behavior belong in executor profiles; they must not redefine repository facts, risk classifications, or the selected audit target.

Future generation should be layered:

1. stable audit evidence and findings
2. framework-neutral test behavior and acceptance criteria
3. adapter-owned repository conventions, placement, and verification commands
4. model- or agent-specific executor instructions
5. an evidence-producing verification and repair loop

Revisit when: executor evaluations show that the audit contract lacks information required by multiple independent test-writing consumers. Extend the evidence contract before coupling it to one model's preferred prompt shape.

## Public Demo Before Package Release

Decision: prepare a public demo path before publishing an npm package.

Rationale: the tool can be useful as an audit and planning prototype before package metadata, final repository links, and ownership confirmation are ready.

Revisit when: the public repository URL, package metadata, install docs, and release-readiness checks are all final.

## Local-First Stats Before Telemetry

Decision: derive stats from local artifacts before considering external telemetry.

Rationale: stats are useful for audit coverage, fixture quality, model-consistency drift, and later repair-loop trends, but repository source and proprietary artifacts should not leave the local environment by default.

Revisit when: opt-in telemetry has clear source-content exclusions, aggregate-only defaults, and documented retention boundaries.

## Local Diagnostics Without Automatic Reporting

Decision: keep MCP operational diagnostics disabled by default and local-only. When explicitly enabled, record only allowlisted tool name, status, duration, stable error kind, server version, event ID, timestamp, internal-error report ID, and a truncated SHA-256 fingerprint for grouping repeated internal errors. Exclude tool arguments, repository paths, source content, prompts, stack traces, credentials, environment values, model usage, and subagent activity.

Rationale: operators need enough evidence to correlate failures and latency without turning a local repository tool into an undeclared analytics or source-exfiltration surface. Stderr and bounded local JSONL preserve stdio protocol integrity and give users control of the diagnostic record. Sanitized bundles are rebuilt from the allowlist and remain inspectable before sharing.

Revisit when: a real alpha support loop demonstrates that opt-in external reporting is necessary and can provide an exact payload preview plus documented endpoint, retention, deletion, and ownership.

## One Canonical Repository Analysis Entrypoint

Decision: make `analyze` in the CLI and `analyze_repository` in MCP the recommended start for an unfamiliar repository or a general test-architecture review. The operation audits detected project roots once and derives a versioned `repository-analysis/v1` bundle containing the summary, findings, ranking, plan, execution hints, stats, and verification commands. Keep specialist commands available for focused requests and saved artifacts.

Rationale: the focused artifact surface is valuable for advanced users and deterministic model workflows, but requiring humans or models to discover and sequence many similarly weighted commands creates avoidable routing errors. A canonical complete artifact preserves the audit-first boundary while giving both audiences one reliable entrypoint.

Revisit when: measured usage shows that the complete artifact is too large for common clients, or a different small set of entrypoints produces more reliable human and model outcomes without hiding unsupported projects or rescanning repositories.

## Explicit Go Build Targets Without Host Leakage

Decision: make Go build-target ownership opt-in through an explicit `GOOS`, `GOARCH`, and custom-tag object shared by direct audits, project audits, repository analysis, CLI flags, and MCP. Evaluate bounded boolean `//go:build` expressions and standard filename suffix constraints statically. Keep nonmatching sources visible as excluded plan items, and block legacy-only, malformed, unsupported-pair, cgo, release, compiler, or architecture-feature constraints.

Rationale: silently inheriting the machine running the audit would make artifacts vary by host and could incorrectly connect tests to source that is not part of the selected build. Explicit target context keeps commands and evidence reproducible while covering the common platform and custom-tag cases without executing `go list` or repository code.

Revisit when: a pinned live corpus demonstrates a deterministic need for cgo/toolchain/release-tag evaluation or multi-target aggregation with an artifact shape that preserves per-target ownership.

## One-Hop Go Source Dependency Evidence

Decision: allow one indirect `go-source-dependency` relationship from a runnable test's directly called source file to another selected file in the same package directory when the caller makes an unqualified call to a uniquely owned top-level function. Preserve `viaUsage: called`, reject visible local shadows and selectors, and never propagate from naming/type evidence or an existing indirect relationship.

Rationale: the first pinned Go audit showed heavily exercised parser, type-cache, and TOML-type files as untested because tests call public decode and encode entrypoints one file away. A single explicit file dependency recovers useful coverage context while keeping receiver methods, dynamic dispatch, deeper graphs, cross-package calls, and assertion completeness outside the claim.

Revisit when: the remaining pinned Go roles show that function-level call ownership or a deeper graph can be proven without turning a direct entrypoint call into package-wide coverage.

## Go-Aware Lexical Masking

Decision: mask Go comments, interpreted strings, raw strings, runes, and escapes with one stateful lexical scan before static symbol matching. Preserve source positions and newlines, keep literal contents available when parsing imports, and do not change the package, uniqueness, or call-shape requirements for evidence.

Rationale: the pinned HTTP probe contained wildcard route strings with `/*` and `*/`. A comment regular expression interpreted those literal characters as a block comment and hid a real top-level function call between them, producing a false untested result for fully exercised code. Lexical states remove that ambiguity without treating text inside comments or strings as executable evidence.

Revisit when: live Go syntax demonstrates a construct the bounded scanner cannot distinguish safely, or adopting a parser can improve correctness without executing repository code or introducing host-dependent behavior.

## Explicitly Typed Go Receiver-Method Evidence

Decision: emit direct `go-symbol-reference` evidence for a unique receiver-type/method pair only when a runnable test calls it through one unique explicitly typed short or `var` binding. Support value and pointer receivers plus exact external-package aliases; reject constructor inference, reassignment, duplicate or shadowed bindings, parameter inference, interfaces, embedding, and generic receivers.

Rationale: receiver methods are ordinary Go behavior and were the largest repeated evidence gap after promotion. Requiring both the source receiver type and a concrete test binding recovers calls such as `client := PaymentClient{...}; client.Authorize(...)` without guessing what `NewClient()`, an interface value, or a reassigned variable contains. The checked-in client fixture validates the call with native `httptest`, race testing, and formatting.

Revisit when: pinned live cases demonstrate a safe static constructor-return or typed-parameter rule that materially improves evidence without turning inferred or dynamic dispatch into direct coverage.

## Exact Go Dot-Import Evidence

Decision: treat `.` as an exact external-package import mode when an external `_test` package imports its own module-local package path. Resolve only exported, uniquely owned symbols and preserve the existing shadow, call-shape, explicit receiver-binding, and one-hop dependency boundaries. Blank imports and unrelated paths remain ineligible.

Rationale: the pinned Zap pressure pass reported seven files as untested despite 92.5% module statement coverage because its external tests deliberately dot-import `zapcore` and `zaptest/observer`. The adapter already had exact package ownership but discarded the dot alias. Retaining the unqualified import mode recovers 69 evidence relationships without constructor inference, interface dispatch, or package-wide coverage claims; the two remaining untested internal helper files both have zero native coverage.

Revisit when: another pinned repository demonstrates that dot-import ambiguity survives the exact package, exported identifier, unique symbol, and test-local shadow checks.

## Exact Go Constructor-Result Receiver Evidence

Decision: allow direct receiver-method evidence when a runnable test binds an exact result position from a unique, simple, non-generic top-level function declaration with `:=`. Support single results and entirely named or entirely unnamed simple result lists, including pointer results, through same-package and exact default, named, or dot external imports. Preserve unique binding, reassignment, shadow, package ownership, and exported external symbol checks.

Rationale: pinned Resty pressure showed ordinary client methods hidden behind declarations such as `func New() *Client` and `client := New()`. The source declaration supplies the concrete type without runtime inference. Position-aware tuple matching also covers `(client *Client, err error)` without treating interface, alias, helper, chained-call, or dynamic results as concrete receivers. Resty gained three reviewed relationships and lost one stale relationship after tuple reassignment detection was corrected; TOML and Chi gained bounded corpus evidence while River stayed stable.

Revisit when: a pinned case justifies a parser-backed grouped-result, generic-constructor, helper-return, or typed-parameter rule without expanding into interface dispatch or flow-sensitive type inference.

## Bounded Go Cross-Package Source Evidence

Decision: allow one indirect `go-source-dependency` hop from a directly called source file to an exported, uniquely owned function in another package of the same module only when the caller file has exactly one callable declaration and uses an exact default, named, or dot import. Reject blank or external imports, visible alias shadows, ambiguous multi-callable caller files, uncalled files, nested modules, and all second-hop propagation.

Rationale: the initial broad file-level rule inflated River from 572 to 1,199 relationships because a large source file's many test paths were copied across every imported call. Requiring a single callable makes the file-to-function relationship unambiguous without parsing full function bodies. The bounded rule adds only four reviewed River relationships from `MetadataSet` to `MetadataUpdatesFromWorkContext` and one Zap relationship from `LoggedEntry.ContextMap` to `NewMapObjectEncoder`, with no candidate reclassification.

Revisit when: a parser-backed function-body map can prove which callable owns an imported call and preserve direct test-to-symbol provenance in multi-callable files.

## Bounded Go Assertion Usage

Decision: upgrade a direct Go call from `called` to `asserted` only when the call appears in the final condition of an `if` whose top-level branch invokes a failure method on an exact `*testing.T` or `*testing.F` parameter, or inside a supported function from an exact Testify `assert`/`require` import. Also allow one unique, unreassigned `:=` result binding consumed by those bodies. Preserve that strength as `viaUsage` across one bounded source hop and let asserted evidence win over called evidence for the same relationship.

Rationale: every other mature adapter distinguishes execution from an observed result. TOML and Chi provide conservative standard-library examples, while River and Zap provide exact Testify pressure. The retained rule upgrades 3, 2, 12, and 56 relationships respectively without changing any candidate or relationship count; Resty's unchanged 119-link audit is the negative control. Indexing result bindings once per test file keeps River's three-run median at 899 ms instead of the initial repeated-scan result near 1.43 seconds.

Revisit when: parser-backed scopes can prove helper assertions, Example output checks, composite-literal initializers, or deeper result flow without treating an unrelated failure call as observation of a source result.

## Parser-Scoped Go Shadow Resolution

Decision: retain the Go-aware lexical matcher for call and construction shapes, but resolve an ambiguous parameter or local short, `var`, `const`, or `type` binding with lazy parser-backed function and block scopes. Parse and cache only functions containing both a possible binding and a candidate use. A binding in another function or an exited nested block no longer suppresses same-package, imported, Testify, constructor, or module-local dependency evidence; a binding visible at the call still does. Syntax errors keep the conservative file-wide rejection.

Rationale: file-wide suppression prevented false positives but discarded valid relationships in large conventional test files. River's `client_test.go` and `producer_test.go` contain four local variables named `require`; those bindings are unrelated to valid Testify calls in other tests. The bounded scope index upgrades 14 existing River relationships without changing its 576-link graph or any candidate classification. TOML, Chi, Zap, and Resty retain their canonical semantics. A pure-JavaScript parser avoids native addons, external assets, Go toolchain execution, and target-repository code execution.

Revisit when: parser-backed receiver-binding identity, callable-body ownership, or helper flow can be added without turning local syntax into type or control-flow inference.

## Parser-Owned Go Receivers And Callable Bodies

Decision: attach each supported concrete receiver candidate to its declaration position and require the parser to resolve that exact declaration at the method call. Preserve reassigned concrete bindings because Go fixes their static type, but keep interfaces, aliases, parameters, helper returns, and chained constructors excluded. Retain direct test evidence per unique function or method, map that callable to its parser-owned body, and emit a same-package or module-local `go-source-dependency` only when the call occurs inside that directly exercised body.

Rationale: the former file-wide receiver-name count discarded valid calls whenever a nested block or unrelated test reused the same variable name. The former one-hop rule also copied every direct test path on a source file to dependencies called by unrelated sibling functions. Exact-pin review removes those leaked links while recovering concrete method calls across all five pressure repositories. River keeps every candidate classification while moving from 576 to 284 relationships; the bounded TOML, Chi, Zap, and Resty candidate transitions are explained in the [Go Receiver And Callable Ownership Validation Report](go-callable-ownership-validation-report.md). Parser errors withhold receiver and body ownership rather than guessing.

Revisit when: a pinned case justifies parameter/field type identity, interface dispatch, helper-return inference, or a second dependency hop with equally exact provenance.

## Statically Typed Go Test-Helper Receivers

Decision: accept a concrete receiver binding from a unique, non-generic test helper only when its simple named or unnamed return list contains the exact source receiver type and a direct `:=` call maps that result position to the local binding. Allow shared helpers across same-package `_test.go` files; require an external-package helper and its import-qualified return type to be in the calling file. Resolve same-file helper identity and every receiver call with the parser, reject visible local shadows for shared helpers, and keep complex, chained, aliased, interface, parameter, and field flow excluded.

Rationale: Resty's conventional tests centralize `*Client` construction in `dcnl` and `dcldb`, then bind those statically typed results across many test files. The retained rule adds five exact direct `client.go` relationships without changing any candidate classification or upgrading Resty's custom assertion helpers. TOML, Chi, River, and Zap retain their canonical graphs. Indexing helper declarations, result bindings, and receiver calls once keeps the exact Resty audit near its prior performance envelope.

Revisit when: parameter or field receiver identity, cross-file external-package helpers, helper assertions, or deeper helper flow can be proven with the same static ownership guarantees.

## Experimental Single-Package Rust Baseline

Decision: register an experimental `rust` adapter for one conventional Cargo package with a static `[package].name`, the built-in `#[test]` harness, source files under `src/`, inline `#[cfg(test)]` modules, and integration tests under `tests/`. Emit direct `rust-symbol-reference` evidence only for a unique source function called from its inline test module or through an exact package-name and module-qualified `use` binding; built-in assertion macros upgrade the usage to `asserted`.

Rationale: Cargo already had deterministic project detection, and the built-in harness provides a small native command surface. Exact crate/module imports and same-file inline ownership produce useful audit evidence without executing target code during analysis or claiming coverage from an unused import, comment, string, ambiguous module, foreign crate, workspace, or custom harness. The checked-in fixture verifies meaningful covered, untested, and deferred source categories through the shared artifact pipeline and native Cargo commands.

Revisit when: real repositories justify module re-exports, `crate`/`super` paths, receiver-method identity, feature/target selection, doctests, async runtimes, or property-based test frameworks.

## Preserve Cargo Workspace Package Ownership

Decision: parse bounded literal Cargo `workspace.members` and optional `default-members`, keep every declared package as an independently detected project, and select `cargo test -p <package>` instead of an aggregate workspace command. Treat complete virtual roots as aggregate-only and retain root packages as exact workspace members.

Rationale: Cargo workspaces coordinate packages without merging their source, tests, candidate paths, or package identities. Exact repository-contained paths with existing manifests provide deterministic ownership; package-qualified commands also avoid `default-members` changing which package a root-directory invocation exercises. Globs, missing or external paths, excluded members, invalid defaults, and omitted packages suppress commands rather than widening the claim.

Revisit when: a pinned repository justifies safe glob expansion, inherited manifest ownership, workspace-level feature selection, or an aggregate execution strategy without weakening package-local provenance.

## Recognize Static Cargo Test Targets Without Inventing Evidence

Decision: treat a static repository-contained `[[test]]` target as built-in Rust harness evidence when its file exists, it is enabled, it uses Cargo's default harness, and it has no required feature selection. Use that fact for framework and command selection only; do not attach source evidence unless literal runnable test bodies prove exact calls.

Rationale: ripgrep disables automatic integration-test discovery and routes 323 integration tests through one explicit target whose local macro expands to `#[test]`. The manifest proves that `cargo test -p ripgrep` owns a built-in test executable, while macro expansion is outside the deterministic source matcher. Separating command proof from relationship proof recovers a native command without claiming coverage that static analysis did not observe.

Revisit when: parser-backed macro invocation ownership or Cargo metadata can prove generated test bodies, required-feature selection, custom harness semantics, or nonstandard target layouts without executing target code.

## Preserve Static Cargo Lib And Bin Source Paths

Decision: extend package source ownership with existing repository-contained `.rs` files named by static `[lib].path` and `[[bin]].path` declarations. Keep conventional `src/` ownership, reject unresolved declared paths with a command blocker, and do not infer ownership for neighboring files that Cargo does not name directly.

Rationale: ripgrep's root package declares `crates/core/main.rs` as its binary crate root, so limiting ownership to `src/` hid a real high-risk runtime file even after the exact test command was recovered. The manifest proves ownership of that file without directory heuristics. The follow-up live audit adds one root candidate while leaving every existing project, command, and evidence relationship stable.

Revisit when: a pinned repository justifies auto-discovered binaries, examples, benches, proc macros, or build-script source ownership without sweeping unrelated files into a crate.

## Traverse Literal Rust Module Graphs From Cargo Roots

Decision: recursively follow top-level `mod name;` declarations from conventional and manifest-declared Cargo crate roots when exactly one native `name.rs` or `name/mod.rs` file exists. Also follow one static repository-contained `#[path = "..."]` or raw-string path attribute. Resolve crate roots, ordinary module files, and `mod.rs` with their native relative bases; stop at missing, ambiguous, escaping, unsupported, nested-package, inline-module, and macro-body edges.

Rationale: owning only ripgrep's manifest-named `crates/core/main.rs` recovered one real candidate but hid the 22 files that its literal module graph compiles. The bounded traversal resolves all 23 files in that binary tree, including mutually exclusive static path modules, without treating directory proximity as ownership. It adds 19 untested candidates, one inline-tested candidate, two deferred wiring files, and one direct relationship while every project, command, blocker, and pre-existing relationship remains stable.

Revisit when: a pinned repository justifies parser-backed inline-module directory contexts, `cfg_attr(path = ...)`, identifier macros, `include!`, generated modules, or target-configuration pruning without executing repository code.

## Preserve Logical Rust Modules In Direct Test Evidence

Decision: retain the logical module name discovered at each literal `mod` edge and use it for direct function evidence. A runnable inline unit test may claim one source file through an exact `crate::` or parent-relative `super::` import when the binding is called, the target module resolves to one owned file, and that file uniquely declares the imported top-level function. Package-name integration imports use the same logical index, including custom Cargo roots outside `src/`.

Rationale: physical paths are not Rust module identities. A custom `[lib].path` can declare `validator` from `code/validator.rs`, while a static `#[path]` can place the same logical shape elsewhere. Recording the declaration edge lets unit and integration tests prove those functions without falling back to directory guesses. Wildcards, unused or shadowed bindings, `self::` test ownership, types, methods, re-exports, ambiguous modules, and deeper source propagation remain uncredited.

Revisit when: receiver construction, module re-exports, direct qualified calls, or one-hop source dependencies can be proven without weakening callable identity.

## Credit Exact Rust Inherent Associated Calls

Decision: extend named logical-module imports with direct evidence for `Type::method(...)` when one owned source file uniquely declares the imported struct, enum, or union and one inherent implementation method with that name. Preserve call/assertion usage and reject local shadows, duplicate types or methods, wildcard imports, and trait implementations.

Rationale: Rust builders and constructors are commonly exercised through associated calls before any instance receiver exists. The named import plus unique logical module, type declaration, and inherent method provides a complete static ownership chain. On pinned ripgrep this moves `globset/src/glob.rs` into covered-but-risky through `Glob`/`GlobBuilder` calls in `src/lib.rs` and adds two exact `searcher/testutil.rs` relationships without claiming macro-generated tests or trait dispatch.

Revisit when: a direct constructor result can be bound to one local variable and an instance method can be proven without receiver reassignment, field flow, deref coercion, or trait ambiguity.

## C# As The Seventh Adapter Spike

Decision: register an experimental `csharp` adapter for exactly one root SDK-style test `.csproj` with one static target framework, default compile ownership, `Microsoft.NET.Test.Sdk`, and bounded xUnit, NUnit, or MSTest attributed tests. Select `dotnet test <project>.csproj` only when every ownership and runner check is complete.

Rationale: `.csproj` detection already provides a strong project marker, and the SDK default compile graph plus conventional attributed tests creates a small first command surface. A unique source class, record, or struct used through `Type.Method(...)` or `new Type(...)` produces useful direct evidence without invoking MSBuild or claiming solution semantics. The checked fixture passes natively on .NET 10.0.302 while the ordinary audit remains static.

### 2026-07-28: admit one literal C# production/test project pair

Decision: extend the experimental C# adapter to exactly two static SDK-style projects when one is a production project, one is a supported test project, both use the same literal target framework and default compile ownership, and the test project has exactly one literal relative `ProjectReference` resolving to the production project. Select the test-project command, source candidates only from the production project, and test evidence only from the test project.

Rationale: the conventional `src/<name>` plus `tests/<name>.Tests` shape is the smallest useful cross-project .NET boundary. Requiring the literal edge and equal static frameworks provides deterministic ownership without evaluating MSBuild. Dynamic, escaping, extra, reverse, and transitive edges remain blockers, as do solution-level and central-property semantics.

Revisit when: a repository-contained production/test project pair can be joined through a literal `ProjectReference` without evaluating arbitrary MSBuild, then when pinned repositories justify solution ownership, central properties, multi-targeting, Microsoft.Testing.Platform, or deeper receiver and result-flow evidence.

### 2026-07-28: validate the literal C# pair before widening ownership

Decision: pin `aelassas/tdd` at `aa81c10a1f251ed7f4c7fa3a64a79780a9f3f4fe` as the first C# live probe and keep the adapter experimental. Preserve the exact test-project command and the existing external-boundary recommendation even though the upstream loader tests expose a Darwin portability failure.

Rationale: the repository exercises the intended two-project boundary without inherited MSBuild semantics. Detection produces one supported root, five repeated audits are digest-stable with a 70.4 ms median, the solution builds cleanly, and the native test command reaches all 26 tests. The four failures all come from Windows-style fixture paths in the file-loader tests; the audit already keeps that loader prominent as a high-risk integration boundary. This supports deeper receiver/result-flow evidence next, not broader solution ownership.

Revisit when: exact concrete local bindings and their instance calls can retain type identity through one assignment and into a recognized assertion without accepting reassignment, member flow, interface dispatch, or helper indirection.

### 2026-07-28: credit stable concrete C# receivers and one assertion result

Decision: inside a runnable attributed test body, bind a uniquely owned source type through exact `var value = new Type(...)` or `Type value = new Type(...)`, credit direct `value.Method(...)`, and upgrade usage when that call or one stable local result reaches `Assert.*` or `.Should(...)`.

Rationale: the pinned `aelassas/tdd` tests use this conventional shape throughout. The bounded flow upgrades `Translator`, `TranslatorLoader`, and `TranslatorParser` from called to asserted while keeping four covered candidates, two deferred contracts, and five direct relationships unchanged. Five follow-up audits share one digest with a 72.0 ms median. Receiver/result reassignment, `ref`/`out`, interfaces, fields, properties, helpers, nested local functions, and deferred lambdas remain rejected.

Revisit when: another pinned repository shows that target-typed construction, inherited build/package metadata, or one excluded receiver source creates a larger practical gap than the others.

### 2026-07-28: select one unique C# test edge amid unrelated projects

Decision: when a larger SDK-style repository contains exactly one statically identified test project with one literal repository-contained `ProjectReference` to one production project, collapse and audit only that pair. Preserve every unrelated project as a separate detected root, and block selection when two valid test edges exist.

Rationale: pinned `jjosh102/sharp-cast` contains a converter library and its xUnit project alongside an unrelated Blazor application and benchmark executable. The unique edge selects an exact command that passes 165/165 upstream tests, while no UI or benchmark source enters the pair's candidates or evidence. Five static audits retain one digest with a 14.4 ms median. This widens practical repository coverage without interpreting the solution file, evaluating MSBuild, or merging the entire graph.

Revisit when: exact test-class field receivers initialized through target-typed construction can recover the two reviewed Sharp Cast converter gaps without allowing mutable, inherited, interface-typed, or helper-created fields.

### 2026-07-30: credit exact immutable C# test-field receivers

Decision: inside one test class, bind a uniquely owned concrete source type through an exact `private readonly Type field` initialized with `new()`/`new Type(...)`, or through exactly one such assignment in the class's sole parameterless constructor. Credit only body-local calls from runnable attributed tests, retain the existing one-hop result assertion upgrade, and reject mutable, static, interface-typed, property, inherited, helper-created, cross-partial, multiply constructed, reassigned, shadowed, local-function, and deferred-lambda shapes.

Rationale: pinned Sharp Cast uses both supported initialization forms. The bounded rule moves `JsonToCSharpConverter` and `TypeScriptToCSharpConverter` from untested to covered, changing the audit from `7 / 4 / 1` candidates and five relationships to `5 / 6 / 1` and eight without absorbing UI or benchmark source. `TypeScriptToCSharpConverter` is asserted; the two JSON relationships remain called because their asserted output is carried through `out`. Five audits share digest `f3806a31ad40af325eaeb51710daa91bb9725e2d5a552959259a19dd373f2c07` with a 22.9 ms median, and the exact native command still passes 165/165 tests.

Revisit when: bounded `out`-argument identity can prove the two reviewed JSON assertion flows without accepting ref/out mutation generally, or when inherited MSBuild/package metadata creates the larger practical gap.

### 2026-07-30: credit one stable inline C# out result

Decision: for an already-supported concrete local or exact immutable test-field receiver, recognize exactly one top-level `out var name` declared by its direct call and upgrade usage when that local remains stable until a direct `Assert.*` or `.Should(...)` statement. Keep predeclared, explicitly typed, multiple, nested helper-owned, mutated, `ref`/`out`-forwarded, local-function, and lambda assertion flows call-only.

Rationale: pinned Sharp Cast repeatedly uses the exact inline declaration. The rule preserves `5 / 6 / 1` candidates and eight direct relationships while upgrading both `JsonToCSharpConverter` relationships and `CSharpToTypeScriptConverter`, changing usage from three asserted/five called to six asserted/two called. Five audits share digest `285810a7191b41e52b66cbbd7a68c44435424d5dc68e4227031e67265f1d743e` with a 28.3 ms median, and the exact native command still passes 165/165 tests.

Revisit when: a pinned repository shows that explicitly typed or multi-output flow provides a larger practical gain than inherited build/package metadata, without requiring general alias analysis.

### 2026-07-30: admit bounded nearest-file C# build props

Decision: for each selected SDK-style project, read only the nearest exact-cased, non-symbolic, repository-local `Directory.Build.props`. Admit literal unconditional `<TargetFramework>`, `<IsTestProject>`, and supported test-package `Include` declarations, with project-local property precedence. Block imports, conditions around relevant metadata, property-expanded values, multiple frameworks, inherited project or compile items, and symbolic paths instead of evaluating MSBuild.

Rationale: pinned `kthompson/glob` at `719a8593b7c7c085c832e5580f753355ce7ded85` has five projects and one exact library/test edge whose `net8.0` framework comes from root props. The props file also contains a conditional Nerdbank.GitVersioning package, proving unrelated metadata must not invalidate the static framework. Detection preserves the Blazor app and benchmark separately; the selected audit has no blockers, reports `19 / 8 / 1` candidates with ten evidence links, and stays digest-stable across five runs at a 22.5 ms median. After full Git history was restored, all 179 tests passed under the local .NET 10 runtime's explicit major-version roll-forward.

Revisit when: central package management, a chained props hierarchy, or another evaluated MSBuild feature can be bounded without imports, arbitrary property execution, or solution ownership.

### 2026-07-30: admit bounded C# central package versions

Decision: for each selected SDK-style project, read only the nearest exact-cased, non-symbolic, repository-local `Directory.Packages.props`. Admit literal unconditional central enablement from the project, `Directory.Build.props`, or `Directory.Packages.props`; require every selected-project package ID to have one matching static `PackageVersion`; and resolve only an exact one-level version property declared literally and unconditionally in that same central file. Block imports, conditional or repeated central declarations, unresolved or chained properties, local `Version`/`VersionOverride`, global package references, dynamic package IDs, and symbolic paths.

Rationale: pinned `efcore/EFCore.CheckConstraints` at `20f0df70cbde15df054dd9f3633b3b974051dc54` is a two-project repository whose versionless references resolve through central metadata enabled in `Directory.Build.props`. Its central file combines literal versions with a same-file `$(EFCoreVersion)` alias. The selected audit emits the exact test-project command with no blockers, reports `10 / 3 / 0` candidates with three direct relationships, and stays digest-stable across five runs at a 12.5 ms median. The unchanged native command restored, built, and passed all 118 tests.

Revisit when: a pinned repository demonstrates that conditional framework-specific versions, safe `VersionOverride`, or a chained central props hierarchy provides enough practical gain to justify a larger static evaluator.

### 2026-07-30: admit literal C# multi-target ownership

Decision: admit one literal unconditional local or nearest-props `TargetFrameworks` declaration containing at least two unique static target monikers. For a production/test pair, require every test target to occur literally in the production target list, case-insensitively. Emit the unchanged test-project `dotnet test` command; do not select one target or infer compatibility between different monikers.

Rationale: pinned `matthewrosse/ErrorOrAspNetCoreExtensions` at `b4244dd08bf5f3dd7b9ce1bea71a5abceb5a94bf` targets `net8.0;net9.0;net10.0` in production and `net10.0` in its xUnit project. The rule composes with its central package metadata, removes the two former multi-target blockers, records both target lists, and emits an unchanged command that passes 49/49 tests. Five audits share digest `5fb277f14deec2bfdba0a679b22d8011b5142691601550b6b487b653dea16067` with a 2.4 ms median. The checked production/test fixture locks the same superset shape and passes 2/2 native tests. A compatibility-shaped `net462` versus `netstandard2.0` case remains blocked, as do conditions, property expansion, repeated declarations, and invalid or duplicate lists.

Revisit when: a pinned repository demonstrates that exact target-framework compatibility mapping or bounded target-conditioned package references provide enough practical gain to justify additional static semantics.

### 2026-07-30: admit finite C# target-conditioned package references

Decision: admit one project-local condition on either a `PackageReference` or its containing `ItemGroup` when it is a finite predicate over the project's already validated literal target list. Each atom compares `$(TargetFramework)` with one declared literal using one shared comparison kind (`==` or `!=`); multiple atoms use one shared `And` or `Or`; and the result must select a non-empty proper subset. Keep test infrastructure packages unconditional, and block inherited, nested, mixed, functional, parenthesized, undeclared-target, or other MSBuild expressions.

Rationale: pinned `S7NetPlus/s7netplus` at `534d9fd69dedb6db1a61f0ce13b94ab8e7f98f26` uses three literal inequalities joined by `And` to include `System.Memory` on four of seven production targets. Its MSTest project targets a literal production subset through one exact edge. The zero-blocker audit reports `35 / 13 / 1` candidates and 19 relationships; five runs share digest `4d873dc46f7baed53e0a8ba83816b6e3d109e4b85fa0d160a8425157c64879e1` at an 88 ms median. The probe also locked package-tag parsing when a child-metadata reference precedes self-closing test packages. The exact command restores and builds all targets, then records expected local host failures for x64 .NET, Mono, and the unavailable macOS Snap7 native library rather than changing the emitted command.

Revisit when: conditional test infrastructure, target compatibility, or a richer boolean grammar can be proven from a pinned repository without invoking general MSBuild evaluation.

### 2026-07-30: credit one stable direct C# type-call result

Decision: inside a runnable attributed test body, upgrade an already recognized direct `Type.Method(...)` or `new Type(...)` call when its complete top-level expression is assigned to one stable local that later reaches a direct `Assert.*` or `.Should(...)` statement. Accept `var` or an explicit result type for static calls, but require `var` or the exact concrete source type for construction. Reject mutation, interface-typed construction, helper indirection, nested local functions, deferred lambdas, and deeper expression flow.

Rationale: pinned S7.Net assigns results from `DataItem.FromAddress(...)`, `TPKT.Read(...)`, and two `Conversion` calls before asserting their values. The rule preserves 35 untested, 13 covered, 1 deferred, and 19 relationships while moving usage from 10 asserted/9 called to 14 asserted/5 called. Five audits share digest `0d1c131f69be3229cb6f431c6905ee7ffc6e5ed56c94c0bd2f79d241cec3da80` with a 101 ms median.

Revisit when: a pinned repository demonstrates that property chains, tuple/deconstruction results, helper returns, or deeper result flow can be proven without general data-flow inference.

### 2026-07-30: require runnable-body ownership for basic C# calls

Decision: emit basic direct `Type.Method(...)` and `new Type(...)` evidence only for top-level calls inside a runnable attributed test body. Do not treat calls in test-class constructors, field initializers, ordinary helpers, nested local functions, or deferred lambdas as direct test evidence. Preserve exact immutable field-receiver evidence only when the runnable body itself invokes that receiver.

Rationale: the former file-wide scan made helper-owned calls look direct and could inherit helper-owned assertions. On pinned S7.Net, the tighter rule preserves 35 untested, 13 covered, 1 deferred, and 19 relationship slots while changing the honest evidence mix to 9 asserted direct, 7 called direct, and 3 naming. Five audits share digest `681b34f64d18bb4019550c871a3d43b4d573df826d4ef3275ea8cc6eb8e5c5ff` with a 103 ms median.

Revisit when: helper declarations, exact call sites, parameters/results, and assertion ownership can be joined without file-wide or name-only reachability.

### 2026-07-30: credit one sole-call MSTest expected exception

Decision: when MSTest is the selected framework, treat `[ExpectedException]` or `[ExpectedExceptionAttribute]` as asserted usage only if its runnable method body is exactly one statement containing exactly one direct top-level source `Type.Method(...)` or `new Type(...)` call. Keep multiple calls, preceding setup, wrappers, helpers, nested local functions, deferred lambdas, and non-MSTest attributes called or uncredited under the existing rules.

Rationale: pinned S7.Net contains exact expected-exception methods for `DateTime` and `DateTimeLong`. The rule upgrades only those two relationships, preserving 35 untested, 13 covered, 1 deferred, and 19 total relationships while producing 11 asserted direct, 5 called direct, and 3 naming links. Five audits share digest `2fbaecbad8128b75d36447257589943c851ef4da42ee69f9d540c65a3d3c5ce7` with a 104 ms median.

Revisit when: NUnit/xUnit exception constructs or multi-statement MSTest methods can identify the throwing call without general control-flow or exception analysis.

### 2026-07-30: credit exact framework exception assertion lambdas

Decision: for the selected xUnit, NUnit, or MSTest framework, credit one direct source call inside an exact top-level single-expression lambda passed to the framework's static exception assertion method. Admit synchronous and async/await forms plus a trailing assertion message. Reject block lambdas, multiple or wrapped source calls, captured assertion results, nested control flow, custom assertion owners, and wrong-framework method names.

Rationale: pinned S7.Net directly calls `S7String` and `S7WString` inside MSTest `Assert.ThrowsException(...)` lambdas. The rule moves those two relationships from naming to asserted direct evidence while preserving all 35 untested, 13 covered, 1 deferred, and 19 relationship slots. Five audits share digest `bb035df93e749bfec265b13e1801e25ab4946a50a0cb36e6a853640926f7791d` with a 106 ms median and produce 13 asserted direct, 5 called direct, and 1 naming relationship.

Revisit when: a pinned repository justifies captured exception results, exact block-lambda ownership, or framework-specific assertion overloads without general lambda/control-flow inference.

### 2026-07-30: emit bounded indirect C# test-helper evidence

Decision: follow one unique same-class `private static` helper when a runnable test calls it directly and its top-level block body contains exactly one source `Type.Method(...)` or `new Type(...)` call. Emit `csharp-test-helper` with indirect strength and called/asserted `viaUsage`; suppress it when the same test file already proves direct evidence for that source.

Rationale: pinned S7.Net's `StringTests` exercises `String.ToByteArray(...)` only through one directly invoked assertion helper. The new relationship replaces its filename convention without changing any candidate or relationship count, producing 13 asserted direct, 5 called direct, and 1 called indirect link. Five audits share digest `7eb1d36f04368c7ca4dc845cde920870a809a2294cba81ae3fb14af192a5cf0e` with a 115 ms median.

Revisit when: collection assertions can upgrade the helper's entrypoint usage, or a pinned repository justifies cross-file helpers, receiver identity, helper returns, or a second helper hop without name-only reachability.

### 2026-07-30: recognize selected C# collection and string assertion owners

Decision: when NUnit or MSTest is selected, treat top-level static `CollectionAssert.*` and `StringAssert.*` statements as assertion usage across the existing direct-call, stable-result, receiver, inline-`out`, immutable-field, and one-hop-helper paths. Do not grant those specialized owner spellings assertion status in xUnit projects.

Rationale: pinned S7.Net uses MSTest `CollectionAssert.AreEqual(...)` around direct `ConnectionRequest` and `TsapPair` calls and around the bounded helper's sole `String.ToByteArray(...)` call. Exactly those three relationships move from called to asserted, retaining 35 untested, 13 covered, 1 deferred, and 19 relationships. Five audits share digest `fe016f99fc7ab972eb6048dcc9e7e7c0dabe190eed4ffb2a8f08964ecadbfc9e` with a 113 ms median.

Revisit when: a pinned repository justifies namespace/import provenance for assertion owners, constraint-based NUnit assertion forms, or another framework-owned assertion family without broad name-only inference.

### 2026-07-30: reject unqualified well-known System type collisions

Decision: when a C# test file contains `using System;`, do not treat an unqualified call or construction of a well-known root `System` type name as evidence for a same-named source type. Preserve dotted source qualifications and exact aliases whose right-hand side matches the unique source namespace/type, and reject explicit `System.Type` qualifications across every existing evidence path.

Rationale: pinned S7.Net's `DateTimeLongTests.cs` constructs `System.DateTime`, but name-only matching also attached that test file to `S7.Net.Types.DateTime`. The guard removes exactly that false called relationship while retaining the source class's real asserted tests and the explicit `Boolean = S7.Net.Types.Boolean` alias. Candidate counts remain 35 untested, 13 covered, and 1 deferred; relationships move from 19 to 18. Five audits share digest `616cefd4bb73e781157cc1182f0677153955b1fc720bdbf2c3bf529f0dd9c856` with a 141 ms median.

Revisit when: parser-backed namespace/import resolution can replace the bounded root-type collision set and distinguish every qualified type without compiling the target repository.

### 2026-07-30: preserve independent C# owners in repository-wide audits

Decision: keep collocated independent SDK test projects as separate detected owners with one exact command each, while passing the repository root into every project audit so bounded shared central package metadata remains available. Do not merge those projects through proximity, shared package props, or solution files.

Rationale: pinned official `nunit/nunit-csharp-samples` at `2058fb69939911d647b817e0d7a871ba9e4d34a6` contains six independent NUnit 5 test projects sharing one root `Directory.Packages.props`. Repository-wide auditing selects all six with no blockers or skipped projects, emits six project-local commands, and remains digest-stable across five runs at a 7.1 ms median. All 238 .NET 10 tests pass; the sole additional `net48` leg requires Mono on macOS. Framework-driven custom attributes remain untested or naming-only rather than gaining invented direct evidence.

Revisit when: an exact aggregate project, build file, or statically complete solution owner can prove one repository-level command without erasing project-local ownership or portability detail.

### 2026-07-30: recognize provenance-backed NUnit ClassicAssert

Decision: when NUnit is selected, treat `ClassicAssert.*` as assertion usage only if the test file has an exact `NUnit.Framework.Legacy` namespace import without a same-named source type, aliases `ClassicAssert` exactly to `NUnit.Framework.Legacy.ClassicAssert`, or uses that fully qualified owner. Apply it to the existing direct-call, stable-result, receiver, inline-`out`, immutable-field, and one-hop-helper paths. Reject local/source `ClassicAssert` collisions and non-NUnit lookalikes.

Rationale: pinned official NUnit samples use `using NUnit.Framework.Legacy;` and `ClassicAssert` throughout `MoneyTest.cs`. The exact owner proof distinguishes NUnit's compatibility API from a same-named helper without broad namespace inference. `Money.cs` and `MoneyBag.cs` were already asserted through `Assert.That`, so five follow-up audits intentionally retain the prior repository digest with an 8.5 ms median. Dedicated positive and near-miss fixtures prove direct, stable-result, helper, alias, qualification, local/source collisions, and wrong-framework behavior.

Revisit when: another pinned NUnit repository justifies static imports, non-default owner aliases, or additional legacy assertion owners without treating arbitrary assertion-shaped methods as framework proof.

### 2026-07-31: admit one root C# target-framework property alias

Decision: resolve an exact project-local `TargetFramework` or `TargetFrameworks` value of `$(PropertyName)` only when the nearest repository-owned `Directory.Build.props` declares that property exactly once, unconditionally, at top level, with a literal value that already satisfies the bounded target grammar. Reject local-only, missing, repeated, conditional, chained, nested, target-owned, item-expanded, or mixed-expression values.

Rationale: pinned `dorssel/usbipd-win` at `15e5f85663482d0698f080eeb41950ca839e8893` declares `MainTargetFramework=net10.0` once at the root and uses the exact alias in both its selected `Usbipd` and `UnitTests` projects. Resolving that one hop removes the framework-evaluation and missing-static-target blockers while preserving 27 untested, 14 covered, 3 deferred, and 15 evidence relationships. Five audits share digest `1183ee92d1a8edd8d3ec3b0edb5019bf46aaf590552e9769809cafbe05eb21b4` with a 179.5 ms median. The custom `Compile` graph remains the only command blocker.

Revisit when: a pinned repository proves a safe need for project-local aliases, chained props, conditional values, or other MSBuild evaluation without invoking the build engine.

### 2026-07-31: admit one contained C# compile include glob

Decision: add files from exactly one project-local, self-closing `Compile Include="relative/path/*.cs"` item when the direct directory resolves inside the audit root and every matched source is a regular non-symbolic file. Preserve default SDK ownership and reject multiple items, conditions, recursive/property/item expansion, explicit files, child metadata, `Remove`/`Update`, disabled defaults, and missing, empty, symbolic, or escaping directories.

Rationale: pinned usbipd-win links nine `Usbipd.Automation` sources into the selected production project through one exact sibling glob. Owning those files removes the audit's last blocker, emits `dotnet test UnitTests/UnitTests.csproj`, and exposes six covered, two untested, and one deferred linked files. The complete graph moves to 29 untested, 20 covered, 4 deferred, and 28 evidence relationships; five runs share digest `217512fa1b455feb2a9a464b706f3f06ef6ba2296e6c820c5f7aff89a2be1450` with a 200.4 ms median. The unchanged command reaches compilation locally but requires the repository's Windows/x64 host; its exact pinned upstream run passes all 3,037 tests.

Revisit when: a pinned repository justifies multiple includes, explicit file lists, linked sources outside the audit root, or `Remove`/`Update` semantics without general MSBuild item evaluation.

### 2026-07-31: add the C# promotion performance gate

Decision: run a generated 400-source/200-test SDK project pair through the C# adapter in both alpha and release readiness, requiring exactly 200 covered candidates, 200 untested candidates, zero skipped candidates, and 200 direct evidence relationships under a broad 5-second ceiling.

Rationale: the C# adapter now has extensive fixture and live-repository depth, but it lacked the synthetic semantic and timing guard carried by every supported adapter. The generated pair exercises project selection, source ownership, runnable xUnit discovery, direct asserted evidence, and candidate classification at useful scale. Its first local run completed in 880 ms without weakening the shared ceiling.

Revisit when: normal CI variance approaches the ceiling or a representative large C# ownership shape exposes a more useful deterministic scale fixture.

### 2026-07-31: promote bounded C# to supported alpha

Decision: promote the bounded C# adapter from experimental to supported alpha maturity without widening its documented MSBuild, project-graph, command, or evidence boundary.

Rationale: TDD, usbipd-win, and Sharp Cast now fill the shared conventional-library/service, framework-heavy application, and difficult-ownership corpus roles. Their exact pinned checkouts are blocker-free and digest-stable across fresh five-run standardized measurements, and all 21 C# detection, ownership, command, evidence, ranking, stability, and performance areas pass review. The generated 400-source/200-test gate, shared conformance, implementation coverage, golden/model-consistency artifacts, package verification, and Linux, Windows, and macOS alpha gates supply the same promotion infrastructure as the existing supported adapters.

Revisit when: a documented in-boundary repository produces false ownership, a guessed or missing verification command, direct-evidence inflation, or performance outside the recorded gates.

### 2026-07-31: add the Rust module-graph performance gate

Decision: run a generated Cargo library with 400 literal behavioral modules and 200 built-in integration tests through the Rust adapter in every alpha and release check. Require exactly 200 covered candidates, 200 untested candidates, 200 direct evidence relationships, and one skipped `src/lib.rs` module-wiring target under a broad 5-second ceiling.

Rationale: Rust already had fixture, shared-conformance, golden, model-consistency, native Cargo, and pinned ripgrep evidence, but lacked the generated semantic and timing pressure carried by the supported adapters. The fixture exercises literal module traversal, exact package-name integration imports, runnable `#[test]` ownership, asserted function evidence, and candidate classification at useful scale. Its first local audit completed in 59 ms. Keeping the mandatory crate root as an exact skipped invariant avoids pretending its declarations are independently testable behavior.

Revisit when: normal CI variance approaches the ceiling or a representative large Rust repository exposes a more useful deterministic module or evidence shape.

### 2026-07-31: exclude exact Rust test-only module graphs from production

Decision: when a literal Rust module declaration is guarded by exact `#[cfg(test)]`, exclude its resolved file and literal descendants from production candidate and evidence ownership unless the same physical file is also reached through an unguarded production module edge. Preserve broader `cfg` predicates, `cfg_attr`, feature/target conditions, and macro-generated declarations as conservative unknowns rather than test-only proof.

Rationale: pinned `starship/starship` at `7946f2d9fbb02a5be76856ed27ddb85da10af3da` declares `src/test/mod.rs` only through `#[cfg(test)] mod test;`. The initial audit treated that shared test fixture/renderer module as covered production behavior and attached 94 relationships from application tests. Excluding the exact test-only graph changes 51 covered candidates to 50 and 144 evidence relationships to 50 while preserving all 189 untested candidates and five production deferrals. Five corrected audits share digest `89da7c8cabf2f0ee23866dcedced4dd506322e866f616956c2017b2c51dcc3f0` with a 487 ms median. The native suite passes 1,230 tests with 39 ignored when current terminal and Git prerequisites are present.

Revisit when: a pinned repository proves a need to evaluate a broader static `cfg` predicate without excluding files that can enter a production build.

### 2026-07-31: promote the bounded Rust adapter to supported alpha

Decision: promote Rust from `experimental` to `supported` for the documented Cargo package/workspace-member boundary. As the final evidence slice, follow one exact unconditional library-root `pub use crate::<literal module>::<symbol>` re-export into an integration test's direct imported call. Preserve aliases, require unique module and callable ownership, and reject wildcard, conditional, relative, chained, trait, receiver, macro, helper, and doctest inference.

Rationale: pinned `serde-rs/json` at `a3e9758ffc88247ab82182cb2505867768a702e3` exposed zero evidence despite exact root re-exports used directly by built-in integration tests. The bounded link changes 29 untested and zero covered candidates to 26 untested and three covered candidates, with four relationships to `src/de.rs`, `src/ser.rs`, and `src/value/mod.rs`. Its unchanged native command passes 235 tests with one nightly-only UI test ignored. Five standardized audits share digest `23b8e4753067e977f149fb49ed2d31b51d58ee26493afeea8fc2fcd6e13786cc` with a 131 ms median. Together with Starship and ripgrep, Rust now fills all three corpus roles and passes all 21 reviewed scorecard areas; its generated semantic/performance gate, shared conformance, coverage, golden/model, native fixture, packaging, and cross-platform checks match the supported adapters.

Revisit when: a pinned supported-boundary repository produces a false high-confidence ownership, command, or coverage claim, or when another bounded evidence shape can be added without implying general Rust type or macro evaluation.

### 2026-08-01: start PHP with a literal Composer/PHPUnit boundary

Decision: register PHP as experimental for one root Composer project with repository-contained string-valued PSR-4 source and test mappings, a literal PHPUnit dev dependency, conventional runnable test classes, exact bounded commands, direct imported class evidence, and conservative naming fallback. Add native, generated-scale, conformance, coverage, golden, model-consistency, and packaging proof in the foundation slice.

Rationale: this establishes useful end-to-end PHP behavior without implying Composer evaluation, framework ownership, custom PHPUnit configuration, or dynamic PHP semantics. Ambiguous metadata remains a blocker. After PHP and Elixir reach meaningful comparison points, perform a portfolio-wide adapter analysis before choosing the next implementation direction.

Revisit when: live repositories expose a narrowly provable Composer, PHPUnit, Pest, or framework convention that improves useful coverage without guessing ownership or commands.

### 2026-08-01: block PHP defaults behind required PHPUnit bootstrap environments

Decision: when root `phpunit.xml` or `phpunit.xml.dist` names one repository-owned PHP bootstrap, withhold the default PHPUnit command if a literal environment read enters either a direct false branch or switch default that terminates non-zero. Report the exact variable names and bootstrap path, but do not choose values or emit platform-specific environment syntax.

Rationale: pinned `brick/math` at `b61d8e66c3ea05fa8784888575b719f48f76f515` looked like a conventional command-owned PHPUnit library, but bare `vendor/bin/phpunit` exits because `CALCULATOR` is required. `CALCULATOR=Native vendor/bin/phpunit` passes 22,160 tests and 89,659 assertions. The corrected audit withholds the command, excludes optional `BCMATH_DEFAULT_SCALE`, and is digest-stable across five clean runs.

Revisit when: a pinned repository proves another statically bounded required-bootstrap shape or a portable default value can be selected from repository-owned metadata without evaluating PHP.

### 2026-08-01: allow one unique local PHPUnit test-base edge

Decision: treat a conventional `*Test.php` class with a public `test*` method as runnable when its declared parent resolves through a direct import or its namespace to exactly one PSR-4-owned repository test class, and that local class directly resolves to `PHPUnit\Framework\TestCase`. Stop after that single local edge.

Rationale: five concrete brick/math test classes at the pinned live-validation commit extend its owned `AbstractTestCase`; four resolve in the same namespace and one imports it from a nested namespace. Recognizing this exact edge moves the audit from 2 covered sources and 2 relationships to 7 covered sources and 13 relationships without changing the required-`CALCULATOR` command blocker. Regression controls keep duplicate local FQNs and two-hop inheritance non-runnable.

Revisit when: a pinned repository demonstrates that another statically unique inheritance form adds material evidence without requiring Composer evaluation or arbitrary PHP name resolution.

### 2026-08-01: recognize exact PHP exception expectations and one asserted local result

Decision: emit direct asserted evidence when a runnable PHPUnit file passes an imported owned class literal to a same-line `expectException()`. Also upgrade an owned static-call relationship to asserted when its result is assigned to one local variable and that unchanged variable appears in a nearby `assert*` call before another method boundary. Stop at reassignment and bounded statement/window limits.

Rationale: brick/math directly expects seven owned exception classes across 21 test-file relationships that the adapter previously ignored because `Class::class` was not treated as runtime usage. The exact form moves the pinned audit from 14 untested, 7 covered, and 13 relationships to 7 untested, 14 covered, and 34 relationships. Same-line string masking prevents expectation-shaped text from becoming evidence; dynamic `NoInverseException` data-provider flow remains excluded.

Revisit when: a pinned repository proves a bounded data-provider or helper-return edge that can preserve unique class and variable ownership without general PHP evaluation.

### 2026-08-01: block bare PHPUnit behind exact Make prerequisites

Decision: when an exact root `Makefile` has a literal `test` target with simple literal prerequisites and its recipe contains exactly `vendor/bin/phpunit` or `./vendor/bin/phpunit`, withhold the bare PHPUnit fallback, retain `Makefile` as a setup signal, and name the prerequisites in a blocker. Do not evaluate broader Make syntax or emit `make test` as a portable command.

Rationale: pinned `guzzle/guzzle` at `9b200fc5805036b331d6031199880dadecae0275` initially received a high-confidence bare PHPUnit command. That command runs 2,928 tests but produces 50 integration connection errors because it omits the HTTP server owned by the Make `start-server` prerequisite. The unchanged native `make test` passes 2,928 tests and 8,445 assertions. The corrected medium-confidence audit withholds execution, preserves 12 untested, 39 covered, 17 skipped, and 112 relationships, and shares canonical digest `811dc21693ec59668391c4590d446ec7ebf13fd4dd08193b4d181c3813abfae1` across five runs.

Revisit when: a pinned repository proves a portable command can be selected from bounded orchestration metadata, or another exact prerequisite form prevents a false runnable default without requiring Make evaluation.

### 2026-08-01: recognize bounded Composer quality-script graphs

Decision: accept one root Composer `test` alias when its reachable graph contains only literal aliases, non-empty alias-only arrays, and shell-metacharacter-free terminal commands for PHPUnit, PHP Parallel Lint, PHP_CodeSniffer, PHPStan, or PHPBench. Require a PHPUnit terminal, reject missing aliases and cycles, and cap traversal at eight edges and 24 scripts. Continue supporting the three exact direct PHPUnit commands.

Rationale: pinned `ramsey/uuid` at `da5b521600a707d2dd097598464bd3090de850f5` declares `test: @dev:test`, which expands through linting, benchmarks, static analysis, and PHPUnit. Its committed-lock `composer test` workflow passes 190-file syntax and style checks, 46 benchmark subjects, PHPStan over 188 files, and 2,022 tests with 88,398 assertions. Five corrected audits preserve 29 untested, 54 covered, 31 skipped, and 168 relationships at canonical digest `0f21c9269c520156a1673b76ac87f91f667ff1764e687cfee52fee7db534a5ee`. The independent `src/functions.php` class-ownership blocker still withholds execution.

Revisit when: a pinned repository proves another finite quality-tool terminal or alias shape without requiring shell or Composer evaluation, or when the remaining Ramsey function-file ownership can be modeled independently.

### 2026-08-01: own literal namespaced Composer function files

Decision: treat a root Composer `autoload.files` entry as a production source only when the complete value is a non-empty unique array of literal repository-contained PHP files outside nested Composer roots. Require each accepted function file to live below an owned PSR-4 root, declare exactly one namespace within that mapping, contain a named function, and contain no class-like declaration. Do not infer function-call evidence.

Rationale: pinned `ramsey/uuid` at `da5b521600a707d2dd097598464bd3090de850f5` explicitly autoloads `src/functions.php`, whose eight namespaced UUID helpers caused the final ownership blocker after its Composer graph was proven. The bounded ownership change makes the audit high-confidence and blocker-free with the proven `composer test` command while preserving 29 untested, 54 covered, 31 skipped, and 168 relationships. Five runs share canonical digest `ecd0a9600b242d728580780853c2b4e64897c5cbff9d0686cb51e3370faba2f3` with a 28.019 ms median.

Revisit when: a pinned repository proves a safe need for global-namespace function files, autoloaded files outside PSR-4 roots, mixed declarations, or exact direct function-call evidence.

### 2026-11-09: bounded review entrypoint and repoRoot inputs for MCP clients

Decision: make `review_repository` (CLI `review`) the recommended MCP start. It derives `repository-review/v1` from the same single project-audit pass as `repository-analysis/v1` but omits the raw project audits, caps the ranked candidate and plan lists at `limit` (default 25, at most 500), keeps every blocker, and reduces per-target evidence to `existingTestCount` and `directEvidenceCount`. Keep `analyze_repository` as the complete bundle. Let every artifact-consuming tool accept `repoRoot` (plus `projectRoot` for single-project tools) instead of the saved artifact, so a model drills into one target with `explain_target` without echoing the audit back. Emit compact single-line MCP text and refuse results above a serialized-size budget (`result-too-large`, default 1,000,000 characters, `REPO_TEST_ARCHITECT_MAX_RESULT_CHARS`).

Rationale: the revisit condition of "One Canonical Repository Analysis Entrypoint" was met. On a client's monorepo with about 18 connected packages, `analyze_repository` produced a 21 MB tool result that crashed Claude Code repeatedly, after which the model retried tools in a loop because every specialist tool required the whole artifact as an argument (136,000 output tokens on this repository alone). Measured here, the complete bundle is 1.6 MB compact and 4.4 MB on the wire because the derived views copy each target's evidence and the text copy was indented; the bounded review of the same repository is about 100 KB and the example workspace review is 11 KB. Re-auditing on `repoRoot` is deterministic and sub-second, so the drill-down path needs no server state or files. `tools/list` grows from about 26k to about 40k characters because twelve descriptors gain the alternative inputs.

Revisit when: a client supports MCP resources or paged tool results well enough to serve the complete bundle incrementally, when the 200,000-character inline hint or the 25-item default proves wrong for real model workflows, or when re-auditing on `repoRoot` becomes too slow on validation repositories.

# Publish 1.2.0 Minor Release

Decision (2026-11-09): following owner approval, prepare and publish `1.2.0` as a compatible minor release under npm `latest`, with matching Official MCP Registry metadata and a stable GitHub release from the same verified commit.

Rationale: #306 and #307 resolve the oversized-result failure recorded in "bounded review entrypoint and repoRoot inputs for MCP clients". The new `review_repository` tool, `repository-review/v1` schema, CLI `review` command, and the optional `repoRoot` and `projectRoot` inputs are additions; `analyze_repository` and every existing artifact schema are unchanged, so 1.1.x artifacts remain valid. The compact text content, the `result-too-large` budget, the larger `tools/list`, and the changed routing guidance are behavior changes that are compatible under the post-1.0 semantic versioning policy, so a minor release with compatibility notes is appropriate rather than a major release.

Scope: no CLI command, MCP tool name, input, or artifact field is removed or renamed. The exact-commit release checklist and three-OS release matrix remain mandatory.

### 2026-11-10: nested Swift packages belong to their own project audit

Decision: multi-project audits pass each adapter the detected projects inside the project being audited, together with the adapter that audits each one and the detector's marker files (`nestedProjects`). The Swift adapter drops the sources of nested SwiftPM package roots that receive their own Swift audit, except roots inside the parent's test targets (a `path` declared in any root manifest or a conventional test directory), because fixture packages there carry the parent's test evidence; the adapter's existing exclusion of example, demo and sample directories with project markers still applies first. Nested Xcode projects and workspaces are never dropped, even with a manifest beside them, because a root workspace may own them and workspace membership is not interpreted. Direct single-project audits receive no nested projects and keep every source.

Rationale: a work monorepo with an Xcode app at the root and many local packages (#309) showed every package source audited twice, once under the root and once under its package, which duplicated the top candidates, findings and plan items of the bounded review. The Swift support matrix already listed nested project markers as a dependency boundary; the implementation only applied it to example, demo and sample directories. Letting the auditor name the nested roots keeps the adapter aligned with the detector's exact rules, so a directory the detector skipped, a symlinked or mis-cased manifest, or a mixed `package.json` plus `Package.swift` directory that the JavaScript adapter audits first is never dropped without a replacement audit. Repository statistics already excluded nested roots; golden snapshots are unchanged.

Revisit when: workspace membership can be read from `contents.xcworkspacedata` so that nested Xcode projects owned by a root workspace are distinguished from independent apps, when a mixed package should receive both adapters' audits, or when a validation repository shows a package that must be audited as part of its parent.

### 2026-11-13: withhold swift test for packages that cannot build on the macOS host

Decision: when a SwiftPM package's compiled Swift sources or tests import UIKit, WatchKit or TVUIKit, withhold `swift test` and emit a blocker that names the matching simulator destination shape (`platform=iOS Simulator`, `watchOS Simulator` or `tvOS Simulator`, `name=<device>`) without selecting a device. Only files the manifest compiles count (owned sources and test sources, minus files an `exclude` or an explicit `sources` list leaves out, for test targets too), import attributes, access levels and kinds are recognised, and an import inside a `#if` branch that is provably inactive on macOS does not count: conditions are evaluated three-valued (active, inactive, unresolved) with `!`, `&&`, `||` and parentheses over `os(...)`, `canImport(...)` and `targetEnvironment(...)` predicates, negation keeps its polarity (`!os(iOS)` is active on macOS), a later `#elseif` or `#else` branch is unreachable once an earlier branch was provably active (so `#if os(macOS) … #else import UIKit #endif` keeps the command), and anything unresolved, such as `#if DEBUG` or its `#else`, keeps the import. A `platforms:` list that names only iOS, watchOS, tvOS or visionOS does not by itself withhold the command, because SwiftPM platform entries declare minimum deployment versions rather than the set of buildable platforms, and such a package still builds for macOS unless its code needs a host-unavailable framework.

Rationale: the work monorepo (#311) received `swift test` at high confidence for UIKit-dependent packages, where the command fails at build time. Import detection is exact and local, and the project's standing rule is to withhold a command that cannot run rather than guess an argument such as a device name. The audit of sources and evidence is unchanged; only command selection and confidence move.

Revisit when: a bounded way to select a simulator destination without host inspection is proven on a validation repository, or when `#if canImport(UIKit)`-guarded sources show that import detection withholds commands that would in fact build.

### 2026-11-13: Swift extension members through constructor-bound locals and labeled initializers

Decision: credit a source-file-unique Swift extension instance member when a test calls it on a local that was bound directly to a constructor result (`let url = URL(string: "…")!` then `url.adding(queryItem:)`), in addition to direct constructor receivers, which now include `Type(...)!.member()` and `Type(...)?.member()`. Bindings are file-wide, so a name binds only when the test file declares it exactly once by that constructor binding, never reassigns it, and never uses it as a parameter, closure parameter, loop variable or tuple element; the binding is also dropped when the constructor result is chained on the same or the next line or when a type annotation names a different type. Credit a unique extension initializer whose first parameter carries an external label through its labeled call (`Activity(deepLink:)`); because calls are matched on the first label, uniqueness is judged on receiver plus first label across type bodies and extensions. Match `Type+Feature.swift` to `TypeFeatureTests.swift` by removing `+` from both file-name keys, with an exact basename match always winning and the normalized match counting only when it identifies one source file in the owning module. Parameters, properties, chained results, inferred receivers, unlabeled or backtick-labeled initializers and computed properties remain uncredited.

Rationale: the work monorepo (#317) keeps idiomatic `URL+Utils.swift`, `Activity+DeepLink.swift` and `URL+DebugWebViewHost.swift` extension files whose tests call the added members on a local, through a labeled initializer, or are linked only by file name, and all three were reported untested. The previous rule credited instance extension members only through `Type(...).member()`, and its recorded revisit condition was exactly a constructor result bound to one local. Binding through one explicit constructor keeps receiver identity exact without type inference, mirrors the Ruby `Constant.new` local-binding rule, and the reassignment, chaining and annotation guards keep ambiguous locals out. Initializer labels are part of the Swift call signature, so `Activity(deepLink:)` cannot be confused with the type's other initializers.

Revisit when: a validation repository shows a false credit through a reassigned or shadowed local that these guards miss, or when a bounded rule for extension computed properties or receivers passed as parameters can be stated without inference.

### 2026-11-13: Android instrumented tests count as instrumented evidence

Decision: treat `src/androidTest` as a conventional test source set over `src/main`, so a symbol reference from an instrumented test yields `android-instrumented-symbol-reference` evidence with the same strength and usage rules as `jvm-symbol-reference`. Keep the Android blocker, but state what it means: unit tests under `src/test` are audited, instrumented tests supply instrumented evidence, build variants, flavors, Robolectric semantics and device execution are not modeled, and the suggested command runs unit tests only.

Rationale: on a multi-module Android app (#316) the blocker claimed unit tests were unsupported while they were in fact linked, and a class tested only from `src/androidTest` was reported as `missing-coverage` with no hint that its test had been dropped. Naming the evidence kind lets consumers tell device-only coverage apart; the `audit/v1` schema enum and the TypeScript evidence union gain the value, which is additive, so existing artifacts stay valid. Instrumented tests compile against the module's `api`, `implementation` and `compileOnly` project dependencies plus `androidTestImplementation`, `androidTestApi` and `androidTestCompileOnly`, not against `testImplementation`, so cross-module visibility is resolved separately for the two test sets. Whether such a bounded gap should outrank real findings is the open cross-adapter question tracked with #312.

Revisit when: the finding model distinguishes audit blockers from bounded coverage gaps, or when a validation repository shows that `androidTest` references need variant-aware source-set resolution.

### 2026-11-13: a product-monorepo validation role for every adapter

Decision: add a fourth live-validation role, "product monorepo", beside the conventional library or service, framework-heavy application and difficult ownership graph roles, and run a hunt pass per adapter against an open-source repository of that shape before the next adapter promotion or the next minor release that touches the adapter. Candidate repositories, the selection criteria and the triage procedure are in [Product-Monorepo Validation](product-monorepo-validation.md). The role is accepted by `validation-corpus/v1` for every adapter and enforced adapter by adapter as pins land, so the corpus check never demands a case that no hunt has produced yet.

Rationale: two private product monorepos (a Swift application with about eighteen local packages and a multi-module Android application) produced eight adapter issues (#309–#312, #315–#318) and the oversized-result failure behind #306 and #307 within two runs, on adapters whose live validation had passed. Every one is a shape problem the public corpus does not contain: nested packages, platform-only targets, multiple shared schemes, Android source sets, cross-package tests, team naming conventions reached through bound locals, and scale. The pinned corpus repositories are public libraries and frameworks chosen because the adapter could explain them, so they confirmed the heuristics the adapters already had rather than hunting for shapes they did not model. The other adapters were validated to the same depth, so comparable results are expected on their first product monorepo. Most of the failures were conservative (missing evidence or a blocker); #311 was a false high-confidence command, which is the class that erodes trust fastest.

Revisit when: every adapter has a pinned product-monorepo case with a passing scorecard, or when a user-reported issue from a real repository is not explained by a missing corpus shape.

# Publish 1.3.0 Minor Release

Decision (2026-11-13): following owner approval, prepare and publish `1.3.0` as a compatible minor release under npm `latest`, with matching Official MCP Registry metadata and a stable GitHub release from the same verified commit.

Rationale: #320, #321, #323 and #324 fix the Swift and Kotlin/JVM findings from the first product-monorepo runs (#311, #315, #316, #317). They change audit results on affected repositories (a command withheld, candidates and evidence added, a blocker reworded) and add one value, `android-instrumented-symbol-reference`, to the `audit/v1` evidence-kind enum. No field is removed or renamed and 1.2.x artifacts remain valid, so a minor release with compatibility notes is appropriate. #310, #312 and #318 remain open design questions and are not part of this release.

Scope: no CLI command, MCP tool name, input, or artifact field is removed or renamed. The exact-commit release checklist and three-OS release matrix remain mandatory.

### 2026-11-13: audit diagnostics separate bounded audits, withheld commands and missing test infrastructure

Decision: adapters describe what limits an audit with structured `profile.diagnostics` entries (`code`, `scope`, `severity`, `message`) in three scopes: `audit` for a bounded (medium) or untrustworthy (high) source or evidence audit, `command` for a withheld test command, and `test-infrastructure` for a project with no test target, framework or runnable tests. `profile.blockers` stays the string projection of the audit and command scopes. Findings map audit diagnostics to `blocked-project` with the diagnostic's severity, command diagnostics to the new `command-withheld` category (medium), and a project's test-infrastructure diagnostics to one `missing-coverage` finding (medium; low on auxiliary roots) with a `code` such as `missing-test-target`. `profile.confidence` means confidence in the source and evidence audit and is lowered only by audit diagnostics. The Swift, Kotlin/JVM and JavaScript/TypeScript adapters emit diagnostics now and follow the new confidence rule; the other adapters keep their blocker strings and confidence rules until migrated, and they, like artifacts saved before this change, are classified for findings from their known blocker strings by a finite table in `src/core/audit-diagnostics.js` read together with the profile's recognised frameworks and test locations (a framework message with tests present bounds the audit; a command message with a framework or tests present withholds the command), with unknown messages kept as high-severity audit blockers. The schema changes are additive: `diagnostics` is optional, `command-withheld` is an added category value, its `categoryCounts` key is optional, and `code` is optional on findings.

Rationale: #312 (a Swift package with no test target reported "cannot be fully audited" at low confidence through two blockers), #316 (the Android boundary outranking real coverage gaps) and the first public product-monorepo hunt (cal.com: 107 of 119 workspace packages blocked twice over for having no package-local runner, 452 high-severity findings, most of them blockers) all mix three different statements into one high-severity blocker: the audit is bounded, the command is withheld, or there is nothing to run. Consumers need to tell those apart to act: a bounded audit needs review of what was excluded, a withheld command needs a destination or a build, and missing infrastructure needs a test target. A withheld command says nothing about the sources, so it no longer lowers confidence; #311's UIKit withholding is the canonical command case. Severity for the audit scope follows the existing boundary language: a supported subset or a known limit is medium, unresolved attribution is high.

Revisit when: every adapter emits diagnostics natively and the legacy table can go, when a consumer needs the diagnostics in the bounded review beyond `blockers` and findings, or when a validation repository shows that a medium audit diagnostic hides an excluded part that a reviewer needed to see first.

### 2026-11-14: Xcode scheme selection reads test actions and accepts an explicit selection

Decision: for Xcode containers, only shared schemes whose `TestAction` is statically runnable are eligible for `xcodebuild test -scheme`: when the action references test plans, at least one plan file must be checked in (Xcode keeps the testables beside the plans and runs the plans); otherwise it must list an enabled testable. Among eligible schemes a unique workspace-name match wins, then a unique project-name match, then the sole eligible scheme; anything else withholds the command as a `command` diagnostic that lists the candidates. `swiftSchemes` (MCP, keyed by detected project root with `"."` for a lone root; CLI `--swift-scheme <root>=<scheme>`) names a scheme explicitly; a selection that is not a shared scheme, declares no test action, or exists in several containers withholds the command instead of being replaced, and a key that names no detected project is a usage error. The explicit selection is recorded as the setup signal `xcode scheme selected by input`.

Rationale: on the work monorepo (#310) the root application shares many schemes (app, extensions, a companion platform app, UI tests, variants), so the previous rule, which accepted several shared schemes only when one was named after the container, withheld the command for most real iOS applications. Reading the test action is static and exact: a scheme with no enabled testables and no test plan cannot run `xcodebuild test`, and listing those schemes as candidates would present unrunnable commands. Guessing the "main" scheme from target names is not provable, so the remaining ambiguity is resolved by the caller, following the `goTarget` precedent, and never by falling back. A scheme file that lacks a test action altogether was previously accepted; it now withholds the command, which is the conservative direction.

Revisit when: a validation repository shows a provable rule for ranking several test-capable schemes (for example identical testable sets), or when workspace membership read from `contents.xcworkspacedata` can tie schemes to the application target.

### 2026-11-14: tests in sibling Swift packages count as evidence and are reported as misplaced coverage

Decision: after a repository scan has audited every project, the Swift adapter links tests that live in another detected Swift project to the targets they exercise: the test must import a module that exactly one scanned project declares and use a symbol of the target's source file, and the evidence keeps `swift-symbol-reference` with the usual strength and usage and a `testPath` relative to the audited project root that escapes it (`../B/Tests/BTests/FooTests.swift`). Targets covered only this way move from `untestedCandidates` to `coveredButRisky`; the existing placement analysis then reports the test as `misplaced-coverage` owned by the other project with the audited project as suggested owner, and the findings builder omits the redundant weak-coverage finding for external-only coverage. The pass runs in `auditDetectedProjects` through an adapter hook that receives only that adapter's audits from the same scan and reads in-memory facts the audit kept (no re-parsing, nothing serialized). A symbol name the test's own project declares (in sources or tests) or qualifies with another module is never credited. A module name declared by several scanned projects is not linked; when a project that does not declare it has a test importing it, each declaring project records the medium `audit` diagnostic `ambiguous-cross-project-module`, and a project whose own tests import its own module records nothing. The pass computes all links first and applies them second, and the core hook contains a failure of the pass, so a defect leaves every audit exactly as produced. A lone-root `audit_repo` never looks outside its root, and saved artifacts replay the same findings without the filesystem.

Rationale: on the work monorepo (#318) the `Tracker` package has no test target while `Mobile/Tests/MobileTests/.../KilkayaTrackerTests.swift` does `@testable import Tracker` and asserts on `KilkayaTracker`; the audit reported the class untested and planned a duplicate test. Import plus symbol use is the same bounded rule the adapter applies inside a project, extended across project roots that the scan already knows; it needs no new artifact field because evidence paths were always project-relative strings and placement analysis already handled paths that escape the root. Reading sibling facts from the scan avoids quadratic re-reads and keeps lone-root audits deterministic. The missing local test target stays visible as a test-infrastructure gap because the linked test does not change that `swift test` has nothing to run in `Tracker`.

Revisit when: a validation repository shows cross-package tests that are intentional integration coverage (the placement advice must stay reviewable), when the root project of a workspace is tested from nested packages (today that yields linked evidence but no placement finding), or when the dependency declaration between the packages should gate the link.

### 2026-11-15: cross-package Swift evidence requires a call or an assertion

Decision: a test in another package is linked to a target only when its usage of the target's symbol is `called` or `asserted`; a `referenced` (type-position) mention, which still counts inside a package, does not link across packages.

Rationale: on IceCubesApp (#338) 21 of the 40 cross-package links produced by the #318 rule were `referenced` only. `EditorStoreTests` in StatusKit mentions `Theme`, `CurrentInstance`, `StreamWatcher` and `UserPreferences` as dependencies of the store it tests, and that alone marked a DesignSystem source and three Env sources as covered and advised moving the test closer to those packages. Inside a package a type mention is weak but attributable, because the test target exists for that module; across packages the same mention is usually a fixture, so the claim and the placement advice are wrong more often than right. Requiring a call or an assertion keeps the links that showed real exercise on the same repository (`HTMLString`, `ServerDate`, `Account` through `AutocompleteServiceTests` and `PostingServiceTests`).

Revisit when: a validation repository shows cross-package tests whose only interaction with a target is a static member access or a factory call through the type (`Theme.shared`, `MediaAttachment.imageWith(url:)`), which today counts as `referenced`, and that interaction deserves credit, or when the in-package `referenced` rule is revisited as well.

# Publish 1.4.0 Minor Release

Decision (2026-11-15): following owner approval of the post-1.3.0 plan, which includes this release, prepare and publish `1.4.0` as a compatible minor release under npm `latest`, with matching Official MCP Registry metadata and a stable GitHub release from the same verified commit.

Rationale: #333, #334, #335 and #339 close the three design questions left open by 1.3.0 (#312 structured diagnostics, #310 Xcode scheme selection, #318 cross-package Swift evidence, with the #338 tightening found by the Ice Cubes hunt). They change audit results on affected repositories (projects without tests are no longer blocked, withheld commands become `command-withheld` findings and stop lowering confidence, Xcode commands change on multi-scheme containers, Swift evidence and placement findings cross package roots) and add only optional fields (`profile.diagnostics`, finding `code`, `categoryCounts.command-withheld`), one category value (`command-withheld`) and one optional scan input (`swiftSchemes`, CLI `--swift-scheme`). No field is removed or renamed and 1.3.x artifacts remain valid, so a minor release with compatibility notes is appropriate. The Swift and Kotlin/JVM changes were gated on public product-monorepo hunts (Ice Cubes, Now in Android) whose reports ship with the release; the JavaScript/TypeScript (#329, #330, #331) and Kotlin/JVM (#336, #337, #341) issues those hunts filed are not part of this release.

Scope: no CLI command, MCP tool name, input, or artifact field is removed or renamed. The exact-commit release checklist and three-OS release matrix remain mandatory.

### 2026-11-15: JavaScript packages without a conventional source root are audited from the package root

Decision: when no `src/`, `source/` or `lib/` directory of a JavaScript/TypeScript package holds a module file other than declarations and tooling configuration, the adapter owns the package's module files from the package root, excluding tooling configuration by basename (configuration files, tooling prefixes followed by a further segment, test setup files, build-tool files, test doubles and stories), top-level support folders (`scripts/`, `docs/`, `examples/`, `e2e/`, `playwright/`, `cypress/`, `testing/`, `test-utils/`, `storybook/`) and, at any depth, test-double folders and dot-directories, and reports the `package-root sources` convention. A bare tooling name such as `i18n.ts` or `vite.ts` is a module like any other. Packages with a conventional root are unchanged.

Rationale: on cal.com (#331) `packages/lib` keeps 149 TypeScript sources beside their tests at the package root and `packages/features`, `packages/trpc` and `packages/app-store` are laid out the same way; each reported zero targets, so the most tested parts of the repository contributed nothing to the review. The conventional-root rule exists to keep configuration and tooling out of the candidate set; an explicit exclusion list does that job for root-owned packages while the classification, evidence and skip rules stay the same, so the candidate quality is the one the conventional rule already produces. With the rule, `packages/lib` reports 102 untested, 45 covered and 89 skipped targets, and `packages/features` 267, 199 and 276, in 0.4 s and 3.1 s.

Revisit when: a validation repository shows a root-owned package whose production code lives under a top-level folder the exclusion list names, where a configuration naming convention not in the list produces candidates, or where a package with a conventional root also keeps production modules at its root (cal.com's `apps/web` and `packages/emails` do, and stay bounded to their conventional roots).

### 2026-11-15: workspace packages inherit the root test runner, and stale runner configuration does not select a command

Decision: a JavaScript/TypeScript workspace package with no runner evidence and no test script of its own is run by the owning workspace's root `test` script when that script selects Vitest or Jest, the root depends on the runner, and the package's test files provably belong to it (a root with literal include patterns decides through them and their excludes; otherwise a test file must import the runner). The package reports the runner, the `workspace-inherited runner` convention and a command that runs the root script from the package directory with the package path as a filter, in the owning package manager's documented form (`npm --prefix`, `pnpm -C`, `yarn --cwd` for Yarn 1, `yarn run -T` for Yarn 2+); Bun inherits the runner but not the command. Separately, a runner configuration file alone no longer selects a runner when the package's tests import a different unit runner: the imported runner is reported, the configuration is marked ignored, and the bare command is withheld with the `conflicting-runner-config` command diagnostic unless a script or inherited command applies. Unit runners are also recognised from test-file imports (comments ignored), which turns a package with such tests from a bounded audit into a command-only gap; runners known only from imports never produce a bare `npx <runner>` command.

Rationale: on cal.com (#329) 107 of 119 workspace packages were reported without a framework or command although the root `TZ=UTC vitest run` script runs their 319 test files, and `packages/lib` (#330) reported `npx jest` at high confidence from a `jest.config.json` left behind after a migration to Vitest, which is the false-high-confidence-command class. Inheritance stays bounded to facts the reader can check statically: the root script's runner, the root dependency, and the root's literal include patterns with their excludes when it has them, otherwise an import in the package's own tests; a computed configuration without runner imports, an orchestrator script, or a package with its own runner evidence keeps the previous behavior. The command form per manager follows each manager's documentation rather than a shell `cd`, and Bun is withheld because its documented `--cwd` takes an absolute path.

Revisit when: a validation repository runs packages through a root Jest `projects` array or a Vitest `projects` glob that the literal reader cannot see and whose tests import nothing runner-specific, when a Vitest 4 root keeps a `vitest.workspace.*` file that Vitest no longer reads while its active `vitest.config.*` computes its patterns (the literal reader then trusts a dead file; cal.com's packages qualify through imports regardless), when Bun documents a relative working-directory form, or when a root script wraps the runner in a tool other than `cross-env`.

### 2026-11-15: Android flavor source sets are audited and the flavored unit-test task replaces the aggregate test task

Decision: the Kotlin/JVM adapter knows an Android product flavor statically when a module's own build file declares it at depth 0 of a literal `productFlavors` block or when an Android module (an applied Android plugin or an `src/androidTest*` directory, read from the module's own build file) keeps a `src/test<Flavor>/` or `src/androidTest<Flavor>/` set (one capitalised segment that is neither `Fixtures` nor a default or literally declared build type). Known flavors are shared across the module graph: `src/<flavor>/kotlin|java` become production sources of every Android module, flavor test sets become unit or instrumented test sets of their module with the existing evidence kinds, and the profile reports the flavors. With known flavors the aggregate `test` task is not suggested at any confidence: with one flavor dimension the command is the debug unit-test task of the single flavor that has unit tests (`testDemoDebugUnitTest`), and otherwise (several flavors with tests, none with tests, or several literal dimensions) it is withheld with the `ambiguous-android-variant` command diagnostic that lists the candidate tasks or the dimensions.

Rationale: on Now in Android (#336) `app/src/testDemo/.../NiaAppStateTest.kt` exercises `NiaAppState.kt`, which the audit reported as missing coverage, and (#341) the suggested `./gradlew test` is the command the repository's README says not to run because it executes every variant and fails; CI runs `testDemoDebug`. Flavor test sets follow Android Gradle Plugin conventions, and with a single flavor dimension `test<Flavor>DebugUnitTest` is the debug variant's unit-test task (Gradle's camel-case abbreviation is why Now in Android's documented `testDemoDebug` resolves to it); with several dimensions the task name combines one flavor per dimension, so the command is withheld rather than guessed. Variant-specific build configuration remains outside the model and the boundary diagnostic says so. Sharing flavors across the graph matches how convention plugins declare them once for every module; the alternative, a sibling `src/<flavor>/` directory in the same module, misses Now in Android's own `app`, which keeps `src/testDemo` beside `src/prod`. Suggesting one flavor's task leaves modules without that variant (JVM-only modules, unflavored Android libraries) out of that command, which the boundary text states; withholding instead would drop a command the repository documents. Reading only the module's own build file matters: the root build file of a real Android repository declares every Android plugin with `apply false`, which would otherwise make every module Android.

Revisit when: a validation repository declares flavors only through convention-plugin code and keeps its tests in `src/test`, when a repository's documented variant is a release or custom build type, when flavors span several dimensions and the documented variant could be derived from CI configuration, when build types declared only in convention-plugin code collide with flavor test-set inference, or when `src/sharedTest`-style custom source sets configured through `sourceSets {}` need to count as test sources.

### 2026-11-15: product-monorepo corpus cases measure the repository scan

Decision: a corpus case may declare `measurement: "repository"`; the measurement command then runs the repository scan from the case's project root, keeps the projects the case's adapter owns, and records their summed candidate counts and evidence relationships, the number of projects, the single distinct command among the projects that have one (or `null` when several remain), the scan durations and one canonical digest over every project's audit in project-root order. The checker requires `observed.projectCount` for such cases and rejects it elsewhere. Ice Cubes is pinned this way as `swift-icecubesapp`, and `product-monorepo` becomes a required role for the Swift adapter.

Rationale: the corpus has measured one adapter audit per case, which is what a library or framework case is. A product monorepo is the repository scan: project detection, per-root ownership, withheld commands beside runnable ones, and the cross-project passes that #335 and #339 added exist only there, so a single-root measurement of Ice Cubes (the Xcode root alone, with no tests) would pin none of what the hunt validated. Summing across projects keeps the existing observation fields meaningful; the digest over the ordered scan keeps the stability check honest; the command field names the one command the projects with a command use, without inventing an aggregate, and is `null` when they disagree; projects without a command are visible through their own diagnostics, not through this field. A scan in which one of the adapter's projects failed is refused, so a pin never silently covers fewer projects. The schema change is additive and the single-project measurement is unchanged.

Revisit when: a product-monorepo case needs per-project numbers in the manifest, when a scan's duration should be split per adapter, or when a repository-scan pin should also record the detected roots the adapter does not own.

### 2026-11-15: Kotlin test-support modules are skipped, not planned

Decision: a Gradle module whose own build file applies the `com.android.test` plugin (by id, Groovy form or an `*android.test` alias, not with `apply false`), or whose name is a test-support name corroborated by a main-configuration dependency on a test library (a catalog accessor with a test keyword at a segment or camel-case boundary, `kotlin("test")`, or a known literal coordinate) or by a `src/main` import of a test framework outside comments, is a test-support module: its `src/main` sources are skipped with the kind `test-support` and kept out of the symbol index, the module stays in the graph for dependency resolution, and the profile names the modules in a setup signal. Test source-set dependency blocks, including `by registering(JvmTestSuite::class)` suites, are removed before the dependency check; test configurations never match; the root build file is not consulted; Maven reactor modules, the root module and a directly audited single module are never recognised. `java-test-fixtures` and `jvm-test-suite` are production-module plugins and are not signals.

Rationale: on Now in Android (#337) `core/testing`, `core/data-test`, `core/datastore-test`, `core/screenshot-testing`, `sync/sync-test` and the Macrobenchmark module `benchmarks` contributed 48 fake repositories, test rules and benchmark definitions as production candidates with add-test plan items. The corroboration requirement keeps the rule conservative: a module named `token-tests` that only declares `testImplementation(kotlin("test"))`, a production module that injects a `TestDispatcher` through `kotlinx-coroutines-test` or ships fixtures through `java-test-fixtures`, and an application whose instrumentation runner string names `com.android.test` all stay production, while `ui-test-hilt-manifest`, which carries no dependency or import signal, also stays production and is reported as such. With the rule, Now in Android reports 32 untested, 34 covered and 147 skipped targets (48 of them `test-support`) instead of 48, 34 and 131 with the six modules audited as production.

Revisit when: a validation repository keeps fixtures in a module whose name carries no test-support segment and whose build declares them only through a convention plugin, or when a product module legitimately ships a test library at runtime under a test-support name.

### 2026-11-18: Swift nested-type extensions keep their qualified receiver, and test doubles in Sources are test support

Decision: the Swift adapter indexes members of `extension Outer.Inner` under the full dotted receiver and credits them only through qualified calls (`Outer.Inner(label:)`, `Outer.Inner.member(`), with the outer name as the shadowing key (#349). Sources that are test doubles (a test-double folder below the module root, a prefixed test-support-named SwiftPM target that a test target of the same manifest depends on and no production target of that manifest depends on by target or product name, or a `…Mock`/`…Fake`/`…Stub`/`…Spy` type named after its file whose declaration or same-file extension conforms to a project protocol) are skipped with the kind `test-support` (#350). Nested types' own initializers join the extension-initializer ambiguity key, and the cross-project shadowing check uses the outer name.

Rationale: both came from a 1.4.0 run on a large Swift monorepo. The container pattern stopped at the first dot, so `extension Order.Line { init(product:) }` was keyed on `Order` and never matched `Order.Line(product:)`; the target fell back to filename evidence and a high-severity weak-coverage finding although every branch was tested. Mocks in `Sources/Mocks` (about forty `*RepositoryMock` types there) were classified as services because they conform to async protocols, ranked beside the implementations they replace, and reported as weak coverage whenever a test used them. The three signals are static and each is corroborated: a folder name that is never product code, a target whose only dependents are tests, or a suffix plus conformance to a protocol the project declares (so a `NetworkStub: Codable` stays production).

Revisit when: production code in another detected Swift project or package imports a test-support-named target (the target rule reads one manifest at a time, so that consumer is not visible and the target is skipped), when a repository keeps test doubles in a target that only an Xcode app consumes, when test doubles are declared without a suffix in an ordinary folder, or when constructor-bound locals need to carry nested receivers.

### 2026-11-18: Android plugin aliases count only when they name a module kind

Decision: a version-catalog plugin alias marks a Kotlin/JVM module as Android only when its accessor names an Android module kind (an `android` segment followed by `application`, `library`, `test`, `feature` or `dynamicFeature`, or a camel-case segment such as `androidApplication`); add-on plugins such as `android.lint` or `android.room` do not.

Rationale: #346 widened alias detection to any segment starting with `android`. On Now in Android `build-logic` applies `alias(libs.plugins.android.lint)`, so the convention-plugin build was flagged as an Android module and gained a false `android-jvm-conventions` blocker and a blocked-project finding, found by the independent review of the corpus pin (#352). Module kinds are what the boundary is about; add-on plugins are applied beside one of them in real Android modules.

Revisit when: a repository applies an Android module plugin through an alias whose accessor names no module kind.

### 2026-11-18: cal.com and Now in Android are pinned as product-monorepo cases

Decision: after the fixes for their hunt issues (#344, #345 for cal.com; #346, #347 for Now in Android), both repositories are pinned with repository-scan measurements, `javascript-calcom` and `kotlin-nowinandroid`, and `product-monorepo` becomes a required corpus role for the JavaScript/TypeScript and Kotlin/JVM adapters beside Swift.

Rationale: the re-runs from fresh clones at the hunt commits show every scorecard area passing: cal.com's blockers fall from 214 to 1 with 18 packages on the inherited root runner and 62 audited from the package root, and Now in Android suggests the CI's `testDemoDebugUnitTest` with flavor sets audited and test-support modules skipped. Enforcing the role for an adapter only once its pin passes keeps the staged rule from the 2026-11-13 entry.

Revisit when: a later adapter change moves either digest without a reviewed reason, or the remaining adapters gain their own product-monorepo pins.

# Publish 1.5.0 Minor Release

Decision (2026-11-18): prepare `1.5.0` as a compatible minor release under npm `latest`, with matching Official MCP Registry metadata and a stable GitHub release from the same verified commit, and hold publication until the owner approves it. Outcome: the owner approved on 2026-11-18 and the release was published that day; see the [publication ledger](distribution-metrics.md#minor-150-publication--2026-11-18).

Rationale: #344, #345, #346, #347, #351 and #353 fix the eight adapter issues (#329, #330, #331, #336, #337, #341, #349, #350) and the regression found while pinning; #348 and #352 add repository-scan corpus measurement and pin three product monorepos. Audit results change on affected repositories, the `validation-corpus/v1` schema gains two optional fields, and new diagnostic codes and a `test-support` skipped kind appear; no field is removed or renamed, so a minor release with compatibility notes is appropriate.

Scope: no CLI command, MCP tool name, input, or artifact field is removed or renamed. The exact-commit release checklist and three-OS release matrix remain mandatory.

### 2026-12-14: Django projects run by pytest-django get the pytest command

Decision: the Python adapter selects Django's `manage.py test` only when the project shows no pytest-django evidence. A `DJANGO_SETTINGS_MODULE` setting in the selected pytest configuration section (`pytest.ini`, `[tool.pytest.ini_options]`, `[tool:pytest]` and the other recognised sections, local or inherited) or an uncommented `pytest-django` dependency in the project's own `pyproject.toml`, `requirements.txt`, `setup.cfg` or `setup.py` (not a nox session, a tox environment or an inherited ancestor file) makes the pytest command win (`pytest`, `uv run pytest`, `poetry run pytest`, `hatch test`), whether the tests are Django `TestCase` classes or pytest functions (#360).

Rationale: on PostHog (#325) the adapter chose `uv run python manage.py test` at high confidence because test modules import `django.test` and `manage.py` exists, while the repository runs `pytest` with pytest-django configured in `pytest.ini`. Django's runner would skip the pytest-style tests, the 103 `conftest.py` files and the `pytest.ini` options. pytest-django runs Django test cases too, so its evidence decides the runner; a Django project with plain pytest and no pytest-django keeps `manage.py test`, because pytest alone cannot configure Django settings.

Revisit when: a repository configures pytest-django only through `--ds` in `addopts` or an environment variable outside the scanned configuration, or declares pytest-django while a `TEST_RUNNER` setting routes `manage.py test` through pytest.

### 2026-12-14: Roots that several adapters match are audited by each of them

Decision: `auditDetectedProjects` audits a detected root with every adapter its markers match, in registry order, instead of only the first (#358). An adapter audits such a root only when it owns it, meaning the root holds at least one source file of the adapter's languages outside nested projects (JavaScript tooling configuration files, matched by the adapter's package-root configuration pattern, do not count); if no matching adapter owns the root, the first one audits it as before. Ownership is read from the files on disk, not from what an audit reports or from changed paths, so blocked audits (a Rails application the Ruby adapter cannot model) stay visible and a changed-paths scan keeps the full scan's entries and ids. A root with one resulting entry (audit or failure) keeps its detected `projectId`; with several, each entry's `projectId` is `<projectRoot>#<adapterId>` and `projectRoot` is unchanged. Enclosing audits receive one `nestedProjects` entry per matching adapter of a nested root, so an adapter that excludes nested projects of its own kind sees them. Single-project MCP tools take an optional `adapterId` and reject a root that several adapters audit when it is missing.

Rationale: on PostHog (#325) the repository root (`package.json` + `pyproject.toml`) is the Django application, yet only the JavaScript adapter ran on it, and two pure Python uv workspace members whose `package.json` only registers them with turbo were audited as JavaScript with no targets and `complete` coverage; two maturin crates (`Cargo.toml` + `pyproject.toml`) went to Python and their Rust was never audited. Application monorepos in other ecosystems (Rails, Laravel, Phoenix) keep a root `package.json` too. Auditing per adapter is the complete answer; requiring source files of the adapter's languages keeps a marker that only registers a package with a task runner from adding a profile, generic blockers or a missing-framework finding. A first version dropped audits without targets; review showed that made ids depend on changed paths and hid a blocked Rails audit beside a JavaScript one, and audit-reported blockers are no better signal because some adapters report generic missing-framework blockers on any root. Suffixing ids only on such roots keeps every single-adapter artifact, and every saved artifact, unchanged and valid.

Revisit when: a root owns sources of an adapter's language only in files that adapter ignores (generated or vendored code), an adapter's audit of a mixed root has targets that belong to another adapter's language, or a consumer needs one merged view per root rather than one entry per adapter.

### 2026-12-14: Python applications own every top-level package

Decision: when `pyproject.toml` declares a project name that matches a top-level package, the Python adapter keeps that package as its only source root unless the project is an application: a Django `manage.py` or a `uv.lock` at the project root, and nothing that makes it buildable (no `[build-system]`, no `setup.py` or `setup.cfg`, which pip and uv build with the legacy setuptools backend, and no `[tool.uv] package = true`). An application owns every top-level package with an `__init__.py` except test, sample, vendored and tooling names (`tests`, `test_utils`, `testproject`, `sandbox`, `fixtures`, `vendor`, `third_party`, `scripts`, `tools`, `docs`, `examples` and the others in the adapter's application list); unlike a library's package selection, `util` and `utils` stay in scope. The application's packages share one import owner, so imports, URLconfs and framework wiring between them are evidence (#361).

Rationale: on PostHog (#325) the name `posthog` selected `posthog/` alone, and 16,889 files were skipped as outside the selected source roots, among them `products/` (15,823 sources, 5,726 test files) and `ee/`, although the root `pytest.ini` runs their tests and the project has no build backend. The name identifies what a buildable project distributes; an application distributes nothing and runs all its packages. A missing `[build-system]` alone is too weak a signal, since library fixtures omit it and setuptools projects build without it, so a Django entry point or a uv lockfile is required as well. A first version gave each package its own import owner; review showed that a test of `billing` lost its evidence for `shop/pricing.py` imported from it and for a `billing` view routed from `shop/urls.py`, which is how PostHog wires `products/` from `posthog/urls.py`. Nested Python projects need no extra handling: traversal already prunes directories with their own `pyproject.toml` or `requirements.txt`; a nested package marked only by `setup.py` or `setup.cfg` is not pruned and is audited with the application.

Revisit when: an application without `manage.py` or `uv.lock` (Poetry `package-mode = false`, a plain `requirements.txt` service) keeps first-party packages beside the name-matched one, an application keeps vendored or generated code (`*_pb2.py`) in a package with an ordinary name, or a nested `setup.py`-only package should be audited on its own.

### 2026-12-14: Colocated pytest modules are tests when pytest configuration declares no discovery rules

Decision: when the Python adapter finds a pytest configuration (local or inherited) that declares neither `testpaths` nor `python_files`, files named by pytest's defaults (`test_*.py`, `*_test.py`) that define a test (a `test` function or a `Test` class) are tests wherever they sit in the project, in addition to the existing rule (Django `tests.py`, and default names inside a test directory). Declared `testpaths` or `python_files` keep their exact meaning, and projects without pytest configuration keep the test-directory rule (#362).

Rationale: pytest collects its default file names anywhere under the rootdir. On PostHog (#325) 134 colocated test modules under `posthog/` (such as `posthog/personhog_client/test_converters.py` beside `converters.py`) were audited as sources, 95 of them ranked untested, and never credited to the module beside them. A pytest configuration is the evidence that pytest is the collector; without one, a `test_*.py` outside a test directory may be a helper module and the stricter rule stays. Such colocated modules are pytest evidence only: a colocated `*_test.py` does not add `unittest` to the frameworks, which would otherwise switch a Django project to `manage.py test`, a runner that neither collects `*_test.py` nor runs plain test functions; and a module named like a test that defines none (`test_mode.py`) stays a source, as review of the first version showed.

Revisit when: a project without pytest configuration colocates tests, or literal `--ignore` options in `addopts` need to remove collected directories from the test set.

### 2026-12-14: Python database migrations are skipped

Decision: the Python adapter skips database migrations with the kind `migration` before any other classification, reading code with comments and strings masked. It skips files in a `migrations/` directory that define a module-level `class Migration(...)` with any bases (Django) or assign a module-level `operations` (infi.clickhouse_orm and similar: a list, a conditional tuple or an annotated list), an Alembic `env.py` there that uses `alembic.context`, and Alembic revision files below a `versions/` directory that declare both `revision` and `down_revision` (#363). Masking matters: Django's own `MigrationWriter` keeps a migration template in a string and stays audited.

Rationale: on PostHog (#325) 161 of the root's 621 untested candidates were `posthog/migrations/*.py` (223 counting the ClickHouse and other migration directories), and a migration was the first-ranked untested candidate. Migrations are generated or one-shot schema and data changes that are verified by migration tests, migration checks in CI or the deployment pipeline, not unit tested file by file; ranking them pushes real candidates down. Helper modules inside `migrations/` and look-alikes outside such directories stay audited.

Revisit when: a migration framework uses another shape (yoyo, Peewee migrate, raw SQL runners), or a project keeps substantial reusable logic inside migration modules.

### 2026-12-14: Inherited pytest configuration needs a test to collect

Decision: the Python adapter adds a repository-owned ancestor pytest configuration to a project's framework evidence only when pytest would collect a test in the project with that configuration: a module matching its `python_files` (or the defaults `test_*.py`, `*_test.py`) inside its `testpaths` (or anywhere) that defines a test function or `Test` class. Django's `tests.py` and test-named modules without tests do not count. An inherited configuration that already carries a blocker (testpaths that cannot be bounded to the project) keeps its evidence, so that blocker is not replaced by a false missing-framework one. A project without tests below a repository-wide `pytest.ini` no longer gets `pytest` as framework and command; it reports its missing test infrastructure like any project without tests (#365).

Rationale: on PostHog (#325) `rust/hogql/parser`, a maturin crate with one helper script and no Python tests, inherited the root `pytest.ini` and reported `testCommand: "pytest"`; pytest would collect nothing there and exit with status 5. A command that cannot run a test is not a verification command. Projects with tests keep the inherited configuration, so `rust/deltalite/python`, `tools/hogli` and `services/stripe-mock` are unchanged.

Revisit when: a project's tests are collected only through `testpaths` that point outside it, or the Python adapter moves missing test infrastructure from blockers to diagnostics as the JavaScript, Swift and Kotlin adapters did (#312).

### 2026-12-15: Python generated modules are skipped

Decision: the Python adapter skips generated modules with the kind `generated`, after migrations and before any other classification: protocol buffer output by name (`*_pb2.py`, `*_pb2_grpc.py`), and modules whose leading header, the comments and module docstring before the first line of code, says "Generated by the protocol buffer compiler", "@generated", or both, on a header line that starts a sentence and states it ("Generated by …", "Auto-generated …", "This file is automatically generated from …", "Code generated …"), that the file is generated and, anywhere in the header, that it must not be edited (#377). "DO NOT EDIT" alone is not enough, and only the header counts: a code generator that emits such a header from a string template, as PostHog's event-definition generators do, stays audited, as does a hand-maintained module that was once generated by `django-admin startproject` and a hand-written module whose docstring mentions generated output and "do not edit" in other sentences, as review of the first version showed.

Rationale: on PostHog (#325) the uv workspace member `packages/personhog-proto` holds only protobuf output and reported 14 untested candidates, and the root audit ranked four more protobuf modules. The header rule also skips PostHog's generated warehouse-source configurations, credential kinds and crawler IP ranges (1,462 modules on the root, 8 of them untested candidates and 4 covered-but-risky). Generated code is verified through its generator and the behavior that consumes it, not edited or unit tested file by file.

Revisit when: generators mark output another way (a header without "do not edit", such as datamodel-codegen's `# generated by datamodel-codegen:`, ANTLR's `# Generated from X.g4 by ANTLR` or PostHog's `posthog/schema.py` and `common/hogvm/python/stl/bytecode.py`, which stay candidates; a `generated/` directory alone), or a project hand-edits files that still carry a generated header.

### 2026-12-15: PostHog is pinned as the Python product-monorepo case with performance pending

Decision: `PostHog/posthog` at `91bf421` is pinned as `python-posthog`, the Python adapter's `product-monorepo` corpus case, with a repository-scan measurement, and `product-monorepo` is required for the Python adapter from this pin on. Six scorecard areas pass; performance is `pending`, with the 335 s scan median recorded as a baseline.

Rationale: the hunt's defects are fixed (#358–#363, #365, #377), and three scans gave one canonical digest. Two Python enhancements stay open and do not block a pass. #378 (Django REST Framework router routes) lies outside the documented client-evidence boundary, so the affected candidates are not false claims under the adapter's rules. #369 (conflicting proven runners) is not exercised by PostHog. The scan time is dominated by the JavaScript adapter (#364), not the Python adapter (median 91 s on the root), so a `pass` would hide a known cost and a `fail` would misattribute it. Holding the pin until #364 is fixed would leave the Python role unenforced against the fixes it validates.

Revisit when: #364 lands, to re-measure and score performance, or when #378 adds router evidence and the evidence counts change.

# Publish 1.6.0 Minor Release

Decision (2026-12-15): prepare `1.6.0` as a compatible minor release under npm `latest`, with matching Official MCP Registry metadata and a stable GitHub release from the same verified commit, and hold publication until the owner approves it. Outcome: the owner approved on 2026-12-15 and the release was published that day; see the [publication ledger](distribution-metrics.md#minor-160-publication--2026-12-15).

Rationale: the following changes go into this release:
- #370 audits roots that several adapters match with each owning adapter (#358).
- #367 fixes a JavaScript audit crash (#359).
- #368 and #373–#376 fix five Python issues from the PostHog hunt (#360–#363, #365), and #379 fixes a sixth (#377).
- #380 pins PostHog as the Python product-monorepo case.
- #371 and #372 update dependencies, including the `cross-spawn` advisories that failed `npm audit --omit=dev`.

Audit results change on affected repositories. Repository scans gain `<projectRoot>#<adapterId>` entries on roots that several adapters own, and single-project MCP tools gain an optional `adapterId`. A minor release fits because the only additions are optional (an MCP input, entry ids on multi-adapter roots, skipped kinds), and nothing is removed or renamed. The open issues #364 and #382 (JavaScript performance) and #369 and #378 (Python enhancements) do not block the release: none produces a false command or a false claim on the corpus.

Scope: no CLI command, MCP tool name, input, or artifact field is removed or renamed. The exact-commit release checklist and three-OS release matrix remain mandatory. The release also re-measures six corpus cases. All six records, from July 2026, had drifted before 1.5.0, and two of them (`python-django`, `python-fastapi-template-backend`) also change in 1.6.0 because migrations are skipped. The JavaScript slowdown found while re-measuring (`javascript-hono-bun`, `javascript-playwright-mcp`, `javascript-cypress-terminal-report`) predates 1.5.0 (#382).

### 2026-12-24: Conflicting Django and pytest-django runner evidence withholds the command

Decision: pytest-django evidence now also includes a settings module passed as `--ds=<module>` or `--ds <module>` in the selected pytest section's `addopts`. That covers an ini string (including indented continuation lines and quoted arguments), a TOML string or TOML list items. A commented-out `--ds`, a bare `--ds` and look-alikes such as `--dsn` do not count. A top-level literal `TEST_RUNNER = "<dotted.path>"` (optionally annotated `: str`) counts as explicit evidence for Django's runner unless the path names pytest. It must sit in one of the project's Django settings modules (`settings.py`, or a module of a `settings/` package), outside test, fixture, vendored and virtual-environment directories. When a Django project has unittest-style tests, pytest-django evidence and a non-pytest `TEST_RUNNER`, the Python adapter withholds the command with a `competing-test-commands` diagnostic naming both runners. Without unittest-style tests, Django's runner would collect nothing, so pytest stays. A `TEST_RUNNER` that names pytest, or a custom `TEST_RUNNER` without pytest-django, leaves command selection as it was before (#369).

Rationale: #360 asked that the adapter not guess when both runners have explicit evidence. A custom runner can do setup that pytest skips, and pytest-django runs fixtures and `conftest.py` files that Django's runner skips. Neither choice is safe, so the user has to pick. `--ds` is how many projects configure pytest-django without a `DJANGO_SETTINGS_MODULE` line. The PostHog pin is unaffected: no settings module at `91bf421` assigns `TEST_RUNNER`.

Revisit when: a repository computes `TEST_RUNNER` (for example from `os.environ`), assigns it inside a block, sets it in a settings module outside `settings.py` or `settings/`, or passes `--ds` or `DJANGO_SETTINGS_MODULE` only through the environment or CI configuration. None of these is recognised. The match is line-based, so a column-0 `TEST_RUNNER = "..."` example inside a docstring of a settings module also counts.
