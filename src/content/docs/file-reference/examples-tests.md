---
title: "examples and tests"
---

These two directories are executable knowledge. The examples show you how, and the integration tests show you what is guaranteed.

## Examples, run with the listed features

| Example | Features | What it shows |
|---|---|---|
| `hello-cli` | testing | A minimal single-turn agent plus the Ctrl-C wiring |
| `echo-tool-cli` | testing | The two-turn tool flow of call, result, and final answer |
| `derived-tool-cli` | derive, testing | `#[derive(Tool)]` side-by-side with the manual version |
| `repl-cli` | testing | An interactive loop with a fresh loop per line and an abortable Ctrl-C task |
| `chat` | testing, providers | A real-provider REPL with an env-selected provider, observers, three FnTools, streaming versus not through `NO_STREAM=1`, and token totals |
| `local-quickstart` | ollama | The smallest agent against your local Ollama: no API key, one `now` tool call, about seventy lines |
| `vector-index-demo` | vector_index | The embedding and nearest-neighbor layer with the hashing embedder |
| `vector-memory-cli` | vector_memory | The semantic memory store end-to-end |
| `file-memory-cli` | file_memory | `FileMemoryStore`, which is learned memory that survives a restart |
| `mcp-adapter` | mcp | Importing an in-process MCP server's tools and calling them |
| `mcp-stdio-server` | mcp | A minimal stdio MCP server subprocess |
| `mcp_server` | mcp | Serving a loopctl registry over MCP stdio, with a deliberately failing tool |
| `telemetry` | metrics, testing | One mock-backed run printed through both collectors: `MetricsLayer` and `MetricsObserver` (0.5.0) |
| `import_openrouter_prices` | none | Convert an OpenRouter models listing into a price table, or probe drift with `--check` (0.5.0) |

The `crates/sqlite/` companion crate adds `sqlite-memory-cli`, which you run with `cargo run -p loopctl-sqlite --example sqlite-memory-cli`. It is the same restart-survival demo over a WAL-mode database.

## Integration tests, each pinning a subsystem contract

Compaction is pinned from several sides. `compaction_noop` holds the engine-driven pass and its window policy, and `compaction_pairs` randomizes the pairing contracts of `TruncatingCompactor` and `TokenSplitter`.

`compaction_telemetry` checks what a pass reports, `demotion_sink` checks where your evicted turns go, and `context_window_probe` pins the denominator the trigger reads.

`qa_summarizer_metrics`, `structured_summarizer_metrics`, and `fallback_compactor_metrics` pin the pass and degradation counters of the three LLM-backed compactors. False positives belong to `detection_false_positives`, which holds the progressing-run patterns that must not flag.

`fallback_switch` covers routing, `engine_resilience` covers the small-model machinery at engine level, and `memoize_tool_call_id` covers id stamping. `redacting_middleware` covers scrubbing, `builtin_verifier` pins the shipped verifier and path extractor, and `provider_error_path` and `provider_survival` cover fail-fast versus retry.

Structured answers are pinned by `structured_output` and by `prompted_structured`, which is the schema-in-prompt fallback, and `constrained_decode` covers grammar against a live server.

MCP is covered by `mcp_tool_provider` and `mcp_transports`, lifecycle by `temp_dir_lifecycle`, and `default_profile` pins what a default-built loop wires for you. `unwired_subsystems` covers the breaker gate and shield middleware, and `derive_tool` covers the macro.

`gate_decisions` and `external_approver` cover the permission verdicts and the parked `ask` channel, `run_followup_hook` covers the hook follow-up, `event_hub` covers the hub over real runs, and `manifest_model` pins the v1 manifest.

The tool families each have a suite: `search_tools`, `search_memories_tool`, and the three file-tool suites `fs_golden`, `fs_streaming`, and `fs_conflict_stress`.

`trajectory_observer` pins whole-run records, and `vector_index`, `vector_memory`, `vector_memory_golden_set`, and `file_memory` pin the persistent-store contracts.

`census_pins` holds the cross-cutting behaviors that the review census flagged as tested nowhere. `examples_e2e`, `provider_e2e`, `structured_output`, `constrained_decode`, and `provider_survival` are live and gated behind `LOOPCTL_E2E=1`.

Since 0.4.0 the corpus also carries the harness suites. Cassette replay lives in `tests/cassettes/`, which you fill with recordings from real servers, and is your hermetic wire oracle.

Three suites serve it: `cassette` is the record/replay harness, `cassette_harness` holds its own pins, and `cassette_safety` is the committed-cassette safety meta-test. Golden request bytes live in `golden_requests` and are your engine-construction oracle.

0.5.0 added the behavioral and telemetry contracts. `provider_conformance` runs the five-family battery you care about per provider over the cassettes, with `tests/common/conformance.rs` as the one contract.

`providers` replays each provider's own suite, and `embeddings_wire` and `reasoning_roundtrip` pin the wire shapes you send and read back.

`registry_emission_audit` fails the build when a declared metric row has no emission site, and `emission_catalog_contract` pins the emission-side shape. `tracing_spans` pins the span tree and every signal event's names, fields, and levels. `tool_call_metrics` pins the per-tool-call counter, `embeddings_metrics` the embedders' per-batch events, and `low_water_events` the quota warning.

The rest pin their own surfaces. You get `metrics`, `metrics_observer`, and `metrics_layer_e2e` for the collectors, and `provider_forensics` and `provider_probes` for capture and probes.

`doctest_census` keeps the doctest count accurate for you, `source_hygiene` keeps planning metadata and comment dividers out of the shipped source, and `semver_hardening` pins every `#[non_exhaustive]` on the public surface.

`client` is the loopctl-client mock-daemon suite, and the minimal-graph probes are make-gated.

The `loopctl-sqlite` crate carries its own suite for restart survival, ranking parity, and WAL multi-writer behavior, and `loopctl-hnsw` and `loopctl-vector` likewise.

## Makefile targets

Run `make ci` for everything, `make test` for default plus all-features plus doctests, and `make lint` for format. Use `make examples` for the examples, `make conformance` for the provider battery (0.5.0), and `make e2e` for the live provider suites.

## Behavior notes

The examples double as documentation, so start at `hello-cli` and end at `chat`.

Test names are behavior sentences, so grep them for the guarantee you need.

For the deep dives, see [testing](/integration/testing/) and [recipes](/cookbook/recipes/).
