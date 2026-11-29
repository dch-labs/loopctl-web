# `src/engine/bare/llm_turn.rs` — one model call

Request construction and the two turn paths.

**Key items**

- `build_turn_request(transient)` — extras first, then `machine.full_history()`; system prompt; tool schemas (`None` when the registry is empty). Since 0.4.1 the schema set is the **selection**: `turn_tool_schemas` consults the configured selector (sync or async) exactly once per turn, ahead of the payload estimate, so the request and the estimate share one selection. A `response_format` turn suppresses the schemas entirely, as before.
- `turn_request_options()` — your `request_options` + the fallback `routed_model()` override (which wins over your model field when routing is active).
- `do_turn` — the cancel guard, then `do_create_message` (biased select vs cancel + turn timeout) or `do_stream` (through the `StreamHandler`; `AttemptReset` wipes the accumulator; `Fallback` adopted wholesale).
- `routed_model()` / `routed_or_client_model()` — which model serves this turn.
- `record_turn_success` / `record_turn_failure` — the fallback-breaker glue (rate-limit escalations count as RateLimit; trips fire `on_fallback`; chain advance on failed fallbacks).

**Behavior notes**

- The user's input reaches the model only via the scratchpad — `turn_input` is for memory retrieval and observers, never the request.
- Overhead (system + schemas) is measured once with the configured counter; since 0.4.0 a `response_format` turn no longer reserves the tool schemas its request suppresses, and reported usage feeds the calibration ratio / anchor (see [context accounting](../02-engine/09-context-accounting.md)).
- Detection feeds only on terminal replies (no tool calls).

Deep dive: [The LLM turn](../02-engine/03-llm-turn.md).

## Changes in 0.7.0

`map_handler_error` maps the handler's `RepetitionDetected` outcome to the typed `LoopError::RepetitionDetected`. `guard_completed_response` runs the same detector over a completed non-streaming reply before it is recorded, reading the managers' configuration.
