# Termination — every way a run can end

A run ends in exactly one of five shapes (with a few new error faces inside them). This page is the complete map: what triggers each ending, the code path it takes, and what state is left behind.

---

## The five endings

| Ending | Triggered by | You receive |
|---|---|---|
| **Completed** | A model reply with no tool calls | `Ok(Run)` with `output` set |
| **MaxTurnsExceeded** | `turns_taken >= RunConfig::max_turns` (default 200) | `Err(LoopError::MaxTurnsExceeded { max })` |
| **Cancelled** | The cancel signal fired | `Err(LoopError::Cancelled)` — clean stop, not a failure |
| **ContextExceeded** | Compaction couldn't shrink enough | `Err(LoopError::ContextExceeded { used, limit })` |
| **Failed** | Any other error: provider dead, loop detected, recovery exhausted... | `Err(the matching LoopError)` |

Note the retention asymmetry (0.4.0): **`Completed` commits the whole scratchpad**; **`Cancelled` and ordinary failures salvage the coherent prefix** — completed turns commit, the in-flight exchange drops, so an interrupt costs one turn, not the run's conversation; **the `ContextExceeded` family discards the scratchpad whole** — an unshrinkable over-window history must not wedge every future run. One further exception cuts across: a run that compacted mid-run and *then* failed keeps the compacted history (compaction is a commit point; see [the big idea](../00-start-here/02-the-big-idea.md)).

---

## The code paths, one by one

### Completed

```text
model reply (no tool calls)
  → machine.model_response() sets Terminal(Completed { final_text })
  → next next_step() returns Done(Completed)
  → run() breaks the loop
  → finalize(None): commit_pending + memory.consolidate + on_run_end
  → Ok(Run { output: Some(final_text), ... })
```

### MaxTurnsExceeded

```text
next_step(): turns_taken >= policy.max_turns
  → machine sets Terminal(MaxTurnsExceeded) — checked BEFORE compaction and model call
  → Done arm → finalize(Some(err)) → discard_pending
  → Err(MaxTurnsExceeded { max })
```

The check is first in the decision order, so a run at its turn limit never starts one more model call — not even a compaction pass.

### Cancelled

```text
cancel fires → some biased select! returns Err(Cancelled)
  → driver: because it is Cancelled → machine.cancel() (NOT machine.fail())
  → next_step drives Terminal(Cancelled)
  → finalize(Some(err)) → salvage_pending → signal re-armed
  → Err(Cancelled)
```

Full story: [cancellation](05-cancellation.md). The distinction Cancelled-vs-Failed is deliberate — your code can treat a user stop as control flow (`err.is_cancelled()`).

### ContextExceeded

Several entrances, one family — and since 0.4.0, one rescue in front of them all:

```text
0) overflow salvage (first rejection only):
   provider rejects with an oversized-prompt error
   → the failed turn fires its turn-end, the machine is forced onto the
     emergency compaction path with a target strictly under the refused
     payload (CompactSizing::target_override)
   → the same turn is re-requested against the compacted history
   → a repeat rejection on the spent turn is a genuine misfit: ContextExceeded

0b) length-cut salvage (0.5.0, first cut only):
   a completion ends at max_tokens with no visible text and no tool calls
   → the truncated message is never recorded, the history compacts
     toward the salvage target, and the turn is reissued once
   → a second cut on the same turn, or one compaction cannot rescue,
     is a genuine misfit: ContextExceeded with the figure floored just
     above the window (or the machine's honest CompactionStalled when a
     forced pass can no longer make progress)

A) compactor overflow:
   ContextManager.compact_with_reason → Err(ContextOverflow)
   → handle_compact propagates → set_error_state → machine.fail(...)
   → finalize(Some(err)) → Err(CompactionFailed / ContextExceeded)

B) no-progress guard:
   compaction_result / compaction_noop sees tokens_after >= tokens_before
   → machine goes Terminal(Failed(CompactionStalled)) directly
   → Done arm → finalize(Some(err))
   (carve-out: a threshold-triggered stall whose payload still fits the
    window defers and serves instead — only emergency-line stalls die)
```

In all, the buffers are left as they were. Full story: [compaction](06-compaction.md) and [context accounting](09-context-accounting.md). Whatever still kills the run, the run-end carries `unfinished_input` so a host can offer one-click resubmission.

### Failed (everything else)

```text
a handler returns Err (provider, dispatch, loop detected, recovery exhausted,
                      budget exhausted — the hard line refuses BEFORE the request)
  → set_error_state: machine.fail(error)   [immediate Terminal(Failed)]
  → finalize(Some(err)) → salvage_pending → on_run_end(success=false)
  → Err(error)
```

The `Done` arm defends itself against future unknown outcomes too: a terminal outcome that maps to no error becomes `LoopError::Internal("unmapped terminal outcome")` rather than silently committing as success.

---

## What each ending leaves behind

| After the run | `machine.history` | `machine.pending` | `session.runs` | cancel signal |
|---|---|---|---|---|
| Completed | + this run's messages | empty | run recorded, `stop_reason: None` | re-armed |
| Cancelled / ordinary failure | + the run's completed turns (salvaged) | in-flight tail dropped | run recorded, `stop_reason: Some(err)` | re-armed |
| `ContextExceeded` family | unchanged | cleared whole | run recorded, `stop_reason: Some(err)` | re-armed |

The run record always survives — every ending writes its `Run` (with `stop_reason`) into the audit trail, and `on_run_end` always fires (observers see `success: false` and the error text on failures).

### What observers see, per ending

| Ending | `on_run_end` payload | Other events on the way out |
|---|---|---|
| Completed | `success: true` | `on_response` for the final reply; a `memory.consolidate()` if memory is installed |
| MaxTurnsExceeded | `success: false` + the error | usually none — the check fires *before* the next model call, so the run simply stops |
| Cancelled | `success: false` + `Cancelled` | whatever the interrupted phase already emitted (deltas, `on_tool_pre` without its `on_tool_post`, ...) |
| ContextExceeded | `success: false` + the error | `on_compaction` if a real pass ran before the failure |
| Failed | `success: false` + the error | failure-specific: `on_stream_failure`, `on_loop_detected`, `on_fallback`... |

The Cancelled row's "without its post" case is worth flagging for anyone pairing events: a cancellation mid-tool leaves an `on_tool_pre` orphaned by design — the tool was dropped, there is no result to report. Pair by id, and treat an orphaned pre as "cancelled," not "lost."

### Outcome → error → `stop_reason`, the complete mapping

| `MachineOutcome` | `to_loop_error()` | `Run::stop_reason` |
|---|---|---|
| `Completed { final_text }` | `None` | `None` — the only ending with no error at all |
| `MaxTurnsExceeded` | `MaxTurnsExceeded { max }` | that error |
| `Cancelled` | `Cancelled` | `Cancelled` |
| `Failed { error }` | the error it was born with | that error |

Total and mechanical — and the `Done` arm defends the corner case: a terminal outcome that maps to *no* error becomes `LoopError::Internal("unmapped terminal outcome")` rather than silently committing as success.

---

## After a failed run — what now?

The agent is **immediately reusable**: history is clean, the signal is fresh, the next `run()` starts from the last good state. But fix the cause first, or you'll hit the same wall:

| You saw | Typical fixes |
|---|---|
| `MaxTurnsExceeded` | raise `max_turns`; simplify the task; the goal reminder is default-wired since 0.4.0 |
| `ContextExceeded` / `CompactionStalled` | bigger window; the `FallbackCompactor` chain; prune (`set_prune`) to reclaim tool outputs; trim huge tool outputs (`OutputLimitMiddleware`) |
| `BudgetExhausted` | raise the [budget gate](../03-safety/10-budget-gate.md)'s limits or let the run end — the point of a budget |
| `LoopDetected` | fix the tool the model is stuck on; tune detection thresholds; check `ToolSignature` extraction |
| `Api` / `RateLimitEscalation` | configure [fallback models](../03-safety/04-fallback.md) and a rate limiter |
| `ToolRecoveryExhausted` | install a smarter [reflector](../03-safety/05-reflection.md) or fix the tool |
| `FallbackExhausted` | wait out the cooldown (default 60s — the next turn probes the primary) or add chain depth |

One more subtle guarantee worth knowing: at the end of **every** run, the engine clears a pending loop-detection stop that the run never fired (e.g. the model crossed the stop threshold on its last call but then went terminal on its own). Without this, the *next* run's first dispatch would be killed by repetitions it never produced. Cross-run detection state is deliberately clean; convergence state deliberately persists (cross-run answer streaks are meaningful for the opt-in `Stop`/`AskUser` actions).

---

## Related pages

- [Errors](../01-core-data/05-errors.md) — the full `LoopError` table.
- [The state machine](01-state-machine.md) — where terminal states come from.

## Two endings since 0.7.0

`LengthCutNoOutput { used, limit }` ends a run whose length-cut completion had room, with no history evicted. `RepetitionDetected { period_bytes, repeats, usage }` ends a turn whose output the repetition guard refused, booked as a model failure for the fallback breaker. Both are recoverable.
