# `src/error.rs` — `LoopError` and the poison policy

The single error enum for every framework operation, `#[non_exhaustive]`, serde round-trippable, with retry answers built in.

**Key items**

- `LoopError` — 23 variants (0.4.0 adds `CompactionFailed`, `CompactionStalled`, `BudgetExhausted`); see [the errors page](../01-core-data/05-errors.md) for the full table with triggers.
- `is_recoverable()` — true for `ToolExecution`, `Api`, `ContextExceeded`, `Reflection`, `RateLimitEscalation`.
- `is_cancelled()` — true only for `Cancelled`.
- `LoopError::tool_not_found(tool, available)` — builds the capped availability list (10 names + "... (and N more)").
- `recover_guard(result)` — force-recover a poisoned mutex guard; only for single-operation data (String, Vec, HashMap...).
- `from_poison(what)` — map a lock error to `LockPoisoned { what }`; for multi-field state machines.

**Behavior notes**

- The poison policy is two-handed: simple data gets recovered and the show goes on; state machines (fallback, detection, rate-limit) fail closed as `LockPoisoned` with a fixed label.
- `Cancelled` is a clean stop, not a failure — partial results may exist.
- `ToolRecoveryExhausted.attempts` counts total calls (6 = original + 5 retries).

Deep dive: [Errors](../01-core-data/05-errors.md).

## Changes in 0.7.0

`LoopError` has 25 variants. 0.7.0 added `RepetitionDetected { period_bytes, repeats, usage }` and `LengthCutNoOutput { used, limit }`, both recoverable.
