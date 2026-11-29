# Stream repetition guard — a runaway-generation abort

The stream repetition guard aborts a model call whose output falls into a verbatim loop. A quantized model can repeat one stanza hundreds of times, cheaply, until the provider's output cap stops it. The guard reports the loop in seconds, and you keep the partial text. Added in 0.7.0, armed by default. Sources: `src/stream/repetition.rs`, `src/stream/handler.rs`.

## The detection rule

Two rules run over the tail of the assistant text your model produced. Content and thinking lanes count together.

- **A stanza loop.** A byte window at the end of the text is preceded by byte-identical copies of itself. The window runs from `min_period_bytes` to `max_period_bytes`, and the smallest period wins. One differing byte breaks the streak, so the varying CSV rows and code lines you generate never fire.
- **A single-character runaway.** One character repeated never fires the stanza rule. A box-drawing border is three bytes per glyph, so sixty-four of them look like four identical 48-byte windows. Length decides instead: a trailing run of one character that reaches `SINGLE_CHAR_RUNAWAY_BYTES`, 4 KiB, is a runaway.

```rust
use loopctl::stream::repetition::{detect_repetition, RepetitionGuardConfig};

let config = RepetitionGuardConfig::default();
let stanza = "<tool_call><function=Bash></function></tool_call>\n";
assert!(detect_repetition(stanza.repeat(4).as_bytes(), &config).is_some());

let border = "\u{2500}".repeat(64);
assert!(detect_repetition(border.as_bytes(), &config).is_none());
```

The first call finds a loop, because four identical copies of the stanza exceed the default threshold. The second finds nothing, which is what you want for a border.

## The configuration

| Knob | Default | Meaning |
|---|---|---|
| `enabled` | `true` | `false` restores byte-identical behavior to a build without the guard |
| `min_period_bytes` | 48 | Smallest window treated as a period, above short license lines, closing-brace runs, and short CSV rows |
| `min_repeats` | 4 | Consecutive verbatim copies that declare a loop. An 84-byte stanza trips at the fourth copy |
| `max_period_bytes` | 4096 | Largest window scanned. Longer periods can repeat forever without firing |

Raise `min_repeats` or `min_period_bytes` for a host whose legitimate content repeats verbatim at these scales, or set `enabled` to `false` for the legacy behavior. `validate()` rejects a zero floor, fewer than two repeats, a cap below the floor, and an implied buffer over `MAX_BUFFER_CAPACITY_BYTES`, 1 MiB. The implied capacity is `max_period_bytes × (min_repeats + 1)`, so the defaults use 20 KiB.

## What a hit does

- The stream ends at the abort. Partial text stays visible through `on_text_delta` and `on_thinking_delta`.
- The turn fails with `LoopError::RepetitionDetected { period_bytes, repeats, usage }`, recoverable, so a retry re-samples the generation.
- `on_repetition_detected` fires with the same numbers.
- The abort counts as a model failure for the [fallback breaker](../03-safety/04-fallback.md).
- The handler does not retry the transport and does not try the non-streaming rescue.

`period_bytes` is the smallest qualifying period for a stanza loop, and the character's UTF-8 length for a runaway. `repeats` is the verdict threshold, not a census.

## Where the guard runs

- **Streaming turns.** `StreamHandler` scans content and thinking deltas in a rolling buffer trimmed to `buffer_capacity()`.
- **Non-streaming turns.** The engine runs the detector over the completed assistant text before the turn is recorded, always compiled.
- **The fallback rescue.** The completed non-streaming answer runs the same guard before the handler yields it.

`LoopManagers::with_repetition_guard` sets the configuration for the engine's non-streaming turn guard. Installing a handler adopts the handler's configuration into the managers, and a later set restamps the handler's copy.

## A refused attempt's usage

A completed response the guard refuses still spent its tokens. The verdict carries the provider's usage report, and the engine books it against the [budget gate](../03-safety/10-budget-gate.md) and the failed turn's record before the error propagates.

## Related pages

- [Stream events](04-stream-events.md) cover the handler that carries the guard on streaming turns.
- [Errors](05-errors.md) list `RepetitionDetected` beside `LengthCutNoOutput`.
- [Loop detection](../03-safety/02-loop-detection.md) catches repeated tool calls; the guard catches repeated text.
- [`src/stream/repetition.rs`](../07-file-reference/stream-repetition.md), the file reference.
