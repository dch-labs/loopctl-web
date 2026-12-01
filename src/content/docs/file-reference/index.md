---
title: "File reference, one page per source file"
sidebar:
  order: 0
---

This section covers every file in `loopctl/src/`, the companion crates under `crates/`, and the supporting trees, all in plain words. Those companions are `derive`, `sqlite`, `hnsw`, `client`, and `vector`, which moved there in 0.4.0.

Each page tells you what the file is, lists its key items, records its behavior notes, and links to the deep-dive article.

You reach for this section when you sit in the code and want to know what the file in front of you does. It is also how you find where something lives.

You open a page here to learn what a file owns, which items it exports, and how it behaves. Each page follows the same shape, so you can skim two dozen of them and still know where you are.

Every page keeps the same three sections. The first section names what the file holds and what it sets up for you. The second records how it handles failures, cancel, and configuration, which is where the edge cases are.

Read those notes before you change the file. They tell you what the code assumes, and they mean what they say: a page that says a lock is never held across a call means the authors checked it.

The tables below gather those pages by area, and every row links to the deep dive that explains the reasoning.

## The crate root and foundations

| File | One line |
|---|---|
| [`lib.rs`](/file-reference/lib/) | Crate root: module wiring and the feature gates. |
| [`message.rs`](/file-reference/message/) | The conversation data model: `Message`, parts (incl. signed thinking), roles, tool content, retention. |
| [`error.rs`](/file-reference/error/) | `LoopError`: the one error enum, plus the lock-poison policy. |
| [`config.rs`](/file-reference/config/) | `SessionConfig`: system prompt, context window, compaction knobs. |
| [`cancel.rs`](/file-reference/cancel/) | `CancelSignal`: cooperative cancellation. |
| [`capabilities.rs`](/file-reference/capabilities/) | Small traits asking "does this bundle have X?" |
| [`contributor.rs`](/file-reference/contributor/) | `ContextContributor`: per-turn message injection. |
| [`attachment.rs`](/file-reference/attachment/) | Pinned per-turn context (file / memory / todo) that compaction cannot touch (0.4.1). |
| [`numeric.rs`](/file-reference/numeric/) | Internal safe-math helpers (not public). |
| [`managers.rs`](/file-reference/managers/) | `LoopManagers`: the bundle of optional components (ask resolver, clock/id seams). |
| [`presets.rs`](/file-reference/presets/) | Constrained/Frontier profiles + `GoalReminder` (Constrained is the default wiring since 0.4.0). |
| [`budget.rs`](/file-reference/budget/) | `BudgetGate`: soft/hard spend lines consulted before each request. |
| [`ask.rs`](/file-reference/ask/) | The external-approver channel: park a run at a hook's ask, resume on the answer. |
| [`determinism.rs`](/file-reference/determinism/) | `Clock`/`IdGen`/`Rng` seams: same run, same bytes. |
| [`manifest.rs`](/file-reference/manifest/) | The `loop.yaml` model: parse → merge → interpolate → validate → hash [feature: manifest]. |

## Talking to models

| File | One line |
|---|---|
| [`api.rs`](/file-reference/api/) | The `ApiClient` trait and request/response carriers. |
| [`api/error.rs`](/file-reference/api-error/) | `ApiError` + `ErrorCode`: provider errors classified. |
| [`api/probe.rs`](/file-reference/api-probe/) | Model-probe types: `ModelInfo`, `ModelMetadata`, `PingReport`, `ProbeClass` (0.5.0). |
| [`stream.rs`](/file-reference/stream/) | Stream events, deltas, stop reasons, the accumulator. |
| [`stream/handler.rs`](/file-reference/stream-handler/) | `StreamHandler`: retries, timeouts, fallback. |
| [`stream/rate_limit.rs`](/file-reference/stream-rate-limit/) | Token-bucket rate limiter. |
| [`stream/repetition.rs`](/file-reference/stream-repetition/) | The stream repetition guard: verbatim loop and one-character runaway detection. |
| [`structured.rs`](/file-reference/structured/) | Structured (JSON) output: trait, formats, constraints. |
| [`provider.rs`](/file-reference/provider/) | Provider profiles + shared HTTP plumbing. |
| [`provider/forensics.rs`](/file-reference/provider-forensics/) | Request ids and rate-limit snapshots captured at HTTP time (0.5.0). |
| [`provider/openai.rs`](/file-reference/provider-openai/) | OpenAI client (base of the compatible family). |
| [`provider/anthropic.rs`](/file-reference/provider-anthropic/) | Anthropic client (base of Z.ai path). |
| [`provider/gemini.rs`](/file-reference/provider-gemini/) | Gemini client. |
| [`provider/bedrock.rs`](/file-reference/provider-bedrock/) | AWS Bedrock client (signing, two wire paths). |
| [`provider/embeddings.rs`](/file-reference/provider-embeddings/) | `OllamaEmbedder` + `OpenAiEmbedder`: the real `EmbeddingProvider` backends. |
| [`provider/sse.rs`](/file-reference/provider-sse/) | The SSE reader shared by the clients. |
| [`provider/grammar.rs`](/file-reference/provider-grammar/) | Grammar constraints for local samplers. |

## Telemetry and cost

| File | One line |
|---|---|
| [`tracing_spans.rs`](/file-reference/tracing-spans/) | The `agent.run`/`agent.turn`/`agent.tool` span tree plus the signal events (0.5.0). |
| [`metrics.rs`](/file-reference/metrics/) | The metrics module root: wiring and re-exports (0.5.0) [feature: metrics]. |
| [`metrics/registry.rs`](/file-reference/metrics-registry/) | The 65-row metric catalog with closed label sets (0.5.0) [feature: metrics]. |
| [`metrics/session.rs`](/file-reference/metrics-session/) | `AgentMetrics` and its typed parts (0.5.0) [feature: metrics]. |
| [`metrics/store.rs`](/file-reference/metrics-store/) | The live value store and its snapshot (0.5.0) [feature: metrics]. |
| [`metrics/layer.rs`](/file-reference/metrics-layer/) | `MetricsLayer`: metric events into series (0.5.0) [feature: metrics]. |
| [`metrics/observer.rs`](/file-reference/metrics-observer/) | `MetricsObserver`: callbacks into a snapshot (0.5.0) [feature: metrics]. |
| [`pricing.rs`](/file-reference/pricing/) | The vendored price table and micro-dollar cost math (0.5.0). |

## The engine

| File | One line |
|---|---|
| [`engine.rs`](/file-reference/engine/) / [`engine/core.rs`](/file-reference/engine-core/) | Module roots (re-exports). |
| [`engine/core/machine.rs`](/file-reference/engine-machine/) | **The core**: the pure state machine. |
| [`engine/core/lifecycle.rs`](/file-reference/engine-lifecycle/) | `Loop` trait, `Run`/`Session`/`Turn`, `RunConfig`. |
| [`engine/core/outcome.rs`](/file-reference/engine-outcome/) | Outcome → error translation. |
| [`engine/bare.rs`](/file-reference/engine-bare/) | **The driver**: the driver loop and its handlers. |
| [`engine/bare/llm_turn.rs`](/file-reference/engine-bare-llm-turn/) | Building and sending one model request. |
| [`engine/bare/dispatch.rs`](/file-reference/engine-bare-dispatch/) | The tool-call pipeline and recovery. |
| [`engine/bare/compact.rs`](/file-reference/engine-bare-compact/) | The driver side of compaction. |
| [`engine/bare/prune.rs`](/file-reference/engine-bare-prune/) | The no-LLM tool-output reclamation pass (opt-in `PruneConfig`). |
| [`engine/bare/emission.rs`](/file-reference/engine-bare-emission/) | All observer/hook fan-out. |
| [`engine/bare/config.rs`](/file-reference/engine-bare-config/) | The `set_*`/`with_*` builders, temp dir. |
| [`engine/bare/model_switch.rs`](/file-reference/engine-bare-model-switch/) | Atomic mid-session model change. |
| [`engine/bare/steering.rs`](/file-reference/engine-bare-steering/) | The `Steering` slot: host guidance drained at turn boundaries (0.4.1). |
| [`engine/bare/tests.rs`](/file-reference/engine-bare-tests/) | The engine's own test suite (in-file). |

## Tools and safety

| File | One line |
|---|---|
| [`tool.rs`](/file-reference/tool/) | The `Tool` trait, outputs, errors, contexts, retention classes. |
| [`tool/builtin/read.rs`](/file-reference/tool-builtin-read/) | `ReadTool` + `ContentSource`: line-aware reads over any source [feature: builtin_tools]. |
| [`tool/builtin/fs.rs`](/file-reference/tool-builtin-fs/) | `Write`/`Edit`/`MultiEdit`/`FileViewer` + `FileSource` [feature: fs_tools]. |
| [`tool/builtin/search.rs`](/file-reference/tool-builtin-search/) | `Glob`/`Grep`/`CodeSearch`/`Tree` over a `SearchSource` [feature: search_tools]. |
| [`tool/builtin/shell.rs`](/file-reference/tool-builtin-shell/) | `Shell` + `Jobs` over a `ShellBackend` [feature: shell_tools]. |
| [`tool/builtin/think.rs`](/file-reference/tool-builtin-think/) | `ThinkTool`: the model's planning tool (`Think` since 0.4.0) [feature: builtin_tools]. |
| [`tool/registry.rs`](/file-reference/tool-registry/) | `ToolRegistry` + `FnTool` (runtime-mutable since 0.4.1). |
| [`tool/selector.rs`](/file-reference/tool-selector/) | The per-turn tool advertisement: `ToolSelector`, `KeywordSelector`, the async family (0.4.1). |
| [`tool/permission.rs`](/file-reference/tool-permission/) | `PermissionCheck` + `GateDecision`: the decision type and its audit record. |
| [`tool/grant.rs`](/file-reference/tool-grant/) | `GrantStore`: persisted approvals with narrow scopes [feature: file_grants]. |
| [`tool/health.rs`](/file-reference/tool-health/) | Per-tool stats and circuit breakers. |
| [`tool/shield.rs`](/file-reference/tool-shield/) | The safety shield trait + `UnixShield`. |
| [`middleware.rs`](/file-reference/middleware/) | The pipeline core: trait, context, builder. |
| [`middleware/tool_call.rs`](/file-reference/middleware-tool-call/) | The pipeline's innermost core (registry call). |
| [`middleware/timeout.rs`](/file-reference/middleware-timeout/) | Per-call deadline. |
| [`middleware/permission.rs`](/file-reference/middleware-permission/) | Policy enforcement layer. |
| [`middleware/output_limit.rs`](/file-reference/middleware-output-limit/) | Output size cap. |
| [`middleware/unknown_tool.rs`](/file-reference/middleware-unknown-tool/) | "Did you mean...?" suggestions. |
| [`middleware/memoize.rs`](/file-reference/middleware-memoize/) | The tool-result cache. |
| [`middleware/verify.rs`](/file-reference/middleware-verify/) | Post-write verification. |
| [`middleware/redaction.rs`](/file-reference/middleware-redaction/) | Secret scrubbing. |
| [`middleware/shield.rs`](/file-reference/middleware-shield/) | The shield's pipeline wiring. |
| [`detection/loop_detector.rs`](/file-reference/detection-loop-detector/) | Repeated-operation detection. |
| [`detection/convergence.rs`](/file-reference/detection-convergence/) | Repeated-answer detection. |
| [`detection/manager.rs`](/file-reference/detection-manager/) + [`detection.rs`](/file-reference/detection/) | The detection facade and the module-root re-exports. |
| [`fallback.rs`](/file-reference/fallback/) | Model-level circuit breaker + chain. |
| [`reflection.rs`](/file-reference/reflection/) | Reflector + RecoveryStrategy traits. |
| [`reflection/llm.rs`](/file-reference/reflection-llm/) | The model-powered reflector. |
| [`reflection/backoff.rs`](/file-reference/reflection-backoff/) | Exponential backoff strategy. |

## Watching and extending

| File | One line |
|---|---|
| [`observer.rs`](/file-reference/observer/) + [`observer/context.rs`](/file-reference/observer-context/) | The `LoopObserver` trait + event payloads. |
| [`observer/hub.rs`](/file-reference/observer-hub/) | `EventHub`: one observer feeding a broadcast `LoopEvent` stream. |
| [`hooks.rs`](/file-reference/hooks/) + [`hooks/context.rs`](/file-reference/hooks-context/) | The `Hook` trait + contexts. |
| [`hooks/executor.rs`](/file-reference/hooks-executor/) | First-block-wins execution. |
| [`hooks/builtin/*`](/file-reference/hooks-builtin/) | AutoCommit, Blocklist, Confirmation, Logging. |
| [`memory.rs`](/file-reference/memory/) + [`entry.rs`](/file-reference/memory-entry/) + [`builtin.rs`](/file-reference/memory-builtin/) + [`score.rs`](/file-reference/memory-builtin/) | The memory trait, entries, in-memory store, shared retrieval scorer. |
| [`memory/file.rs`](/file-reference/memory-file/) | `FileMemoryStore`: JSONL persistence that survives a restart (`file_memory`). |
| [`memory/trajectory.rs`](/file-reference/memory-trajectory/) + [`memory/trajectory/sink.rs`](/file-reference/memory-trajectory/) | `TrajectoryObserver`: each run as a serializable record (memory + JSONL ledger). |
| [`memory/consolidate.rs`](/file-reference/memory-consolidate/) | Quality scoring, category-weighted decay, duplicate merging: the consolidation primitives. |
| [`memory/extractor.rs`](/file-reference/memory-extractor/) | Mines learned memories from recorded runs (`extract`, `ExtractionStrategy`). |
| [`memory/vector.rs`](/file-reference/memory-vector/) | `EmbeddingProvider` + `VectorIndex` primitives and reference impls (`vector_index`). |
| [`memory/vector_memory.rs`](/file-reference/memory-vector-memory/) | `VectorMemoryStore`: the semantic `LoopMemory` backend + the golden-set bar (`vector_memory`). |
| [`memory/search_tool.rs`](/file-reference/memory-search-tool/) | `SearchMemoriesTool`: the model-callable memory search. |
| [`compact.rs`](/file-reference/compact/) + [`types.rs`](/file-reference/compact-types/) + [`truncating.rs`](/file-reference/compact-truncating/) | Compaction manager, outcome types, truncator. |
| [`compact/qa_summarizer.rs`](/file-reference/compact-qa-summarizer/) | `QaSummarizer`: the three-step LLM compactor. |
| [`compact/structured_summarizer.rs`](/file-reference/compact-structured-summarizer/) | `StructuredSummarizer`: sectioned summaries with stable headings. |
| [`compact/fallback.rs`](/file-reference/compact-fallback/) | `FallbackCompactor`: the never-fail chain with `TerminalCapture`. |
| [`compact/demote.rs`](/file-reference/compact-demote/) | `DemotionSink` + `MemoryDemotionSink` + `render_evicted`. |
| [`compact/rolling.rs`](/file-reference/compact-rolling/) | `RollingCompactor`: the maintenance-cadence compactor. |

## Integration and support

| File | One line |
|---|---|
| [`mcp.rs`](/file-reference/mcp/) | MCP client side (import foreign tools). |
| [`mcp/server.rs`](/file-reference/mcp-server/) | MCP server side (serve your registry). |
| [`mcp/convert.rs`](/file-reference/mcp-convert/) | The type conversion layer between worlds. |
| [`testing.rs`](/file-reference/testing/) | Mocks and fixtures. |
| [`testing/determinism.rs`](/file-reference/testing-determinism/) | `StepClock` + `CapturingObserver`: the determinism fixtures (0.5.0) [feature: testing]. |
| [`crates/derive/src/*`](/file-reference/derive-lib/) | The `#[derive(Tool)]` macro crate. |
| [`crates/sqlite/`](/file-reference/sqlite-crate/) | `loopctl-sqlite`: durable SQLite `LoopMemory` (WAL, FTS5, ranking parity). |
| [`crates/client/`](/file-reference/client-crate/) | `loopctl-client`: the shared daemon client (UDS REST + SSE, both modes). |
| [`crates/client/src/tls.rs`](/file-reference/client-tls/) | The TLS carrier for remote endpoints, behind the `tls` feature (0.6.0). |
| [`crates/hnsw/`](/file-reference/hnsw-crate/) | `loopctl-hnsw`: the HNSW `VectorIndex` companion. |
| [`crates/vector/`](/file-reference/vector-crate/) | `loopctl-vector`: Qdrant + pgvector backends (side workspace). |
| [`crates/otel/`](/file-reference/otel-crate/) | `loopctl-otel`: OTLP export for the span tree and metrics (0.5.0). |
| [`crates/langfuse/`](/file-reference/langfuse-crate/) | `loopctl-langfuse`: Langfuse traces, observations, and scores (0.5.0). |
| [`examples & tests`](/file-reference/examples-tests/) | The runnable tour. |
