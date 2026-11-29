---
title: "Stream repetition guard"
sidebar:
  order: 9
---

The stream repetition guard aborts a model call whose output falls into a verbatim loop. A quantized model can repeat one stanza hundreds of times, cheaply, until the provider's output cap stops it. The guard reports the loop in seconds, and you keep the partial text.

Added in 0.7.0, armed by default. Sources: `src/stream/repetition.rs`, `src/stream/handler.rs`.

## The detection rule

Two rules run over the tail of the assistant text your model produced. Content and thinking lanes count together.

- **A stanza loop.** A byte window at the end of the text is preceded by byte-identical copies of itself. The window runs from `min_period_bytes` to `max_period_bytes`, and the smallest period wins. One differing byte breaks the streak, so the varying CSV rows and code lines you generate never fire.
- **A single-character runaway.** One character repeated never fires the stanza rule. A box-drawing border is three bytes per glyph, so sixty-four of them look like four identical 48-byte windows. Length decides instead: a trailing run of one character that reaches `SINGLE_CHAR_RUNAWAY_BYTES`, 4 KiB, is a runaway.

The detector is one function you can call on any buffer.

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

`RepetitionGuardConfig` is armed with conservative defaults.

| Knob | Default | Meaning |
|---|---|---|
| `enabled` | `true` | `false` restores byte-identical behavior to a build without the guard |
| `min_period_bytes` | 48 | Smallest window treated as a period, above short license lines, closing-brace runs, and short CSV rows |
| `min_repeats` | 4 | Consecutive verbatim copies that declare a loop. An 84-byte stanza trips at the fourth copy |
| `max_period_bytes` | 4096 | Largest window scanned. Longer periods can repeat forever without firing |

Your legitimate content may repeat verbatim at these scales, as identical CSV rows and generated tables do. Raise `min_repeats` or `min_period_bytes` for such a host, or set `enabled` to `false` when you need the legacy behavior.

`validate()` tells you what it rejects: a zero floor, fewer than two repeats, a cap below the floor, and an implied buffer over `MAX_BUFFER_CAPACITY_BYTES`, which is 1 MiB. The implied capacity is `max_period_bytes × (min_repeats + 1)`, so the defaults use 20 KiB.

## What a hit does

- The stream ends at the abort. Your partial text stays visible through `on_text_delta` and `on_thinking_delta`.
- The turn fails with `LoopError::RepetitionDetected { period_bytes, repeats, usage }`. The error is recoverable, and a retry re-samples the generation.
- `on_repetition_detected` fires with the same numbers, so you can log or alert without parsing error text.
- The abort counts as a model failure for the [fallback breaker](/safety/fallback/). A configured backup model takes the next attempt.
- The handler does not retry the transport and does not try the non-streaming rescue. A fresh attempt replays the same sampling that produced the loop.

`period_bytes` is the smallest qualifying period for a stanza loop, and the character's UTF-8 length for a runaway. `repeats` is the verdict threshold, not a count of how far the loop ran.

## Where the guard runs

The guard runs on every turn path and in every build.

- **Streaming turns.** `StreamHandler` scans content and thinking deltas in a rolling buffer trimmed to `buffer_capacity()`. The abort is `StreamOutcome::RepetitionDetected`.
- **Non-streaming turns.** The engine runs the detector over the completed assistant text before the turn is recorded. This path is always compiled, including the crate's default build with no features.
- **The fallback rescue.** The completed non-streaming answer runs the same guard before the handler yields it.

`LoopManagers::with_repetition_guard` sets the configuration for the engine's non-streaming turn guard.

```rust
use loopctl::managers::LoopManagers;
use loopctl::stream::repetition::RepetitionGuardConfig;

let managers = LoopManagers::new().with_repetition_guard(RepetitionGuardConfig {
    enabled: false,
    ..RepetitionGuardConfig::default()
});
```

A disarmed guard returns before it inspects the message. When you install a stream handler, the managers adopt the handler's configuration as their own. When you set the knob after an install, the handler's copy is restamped too, so the last write governs both turn paths.

## A refused attempt's usage

A completed response the guard refuses still spent your tokens.

The verdict carries the provider's usage report, and the engine books it against the [budget gate](/safety/budget-gate/) and the failed turn's record before the error propagates. A stream aborted mid-flight usually has no usage to carry, so its failed turn-end reports zeros for you.

## Gotchas

1. The guard is on by default. Output that repeats a 48-byte window four times fails your turn.
2. A `min_period_bytes` of four or below blurs the two verdict shapes. `period_bytes` alone cannot tell a stanza from a runaway.
3. A run of a multi-character unit, such as `0,0,0,0` lines or a two-row alternation, is not one character. It fires as a stanza loop.

## Related pages

- [Stream events](/core-data/stream-events/) covers the handler that carries the guard on streaming turns.
- [Errors](/core-data/errors/) lists `RepetitionDetected` beside `LengthCutNoOutput`.
- [Loop detection](/safety/loop-detection/) catches a model repeating tool calls. The guard catches one repeating text.
- [File reference: repetition.rs](/file-reference/stream-repetition/) maps the module item by item.
