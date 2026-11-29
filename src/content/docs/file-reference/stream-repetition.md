---
title: "src/stream/repetition.rs"
---

This file is the stream repetition guard: a byte-level detector that reports when your model's output falls into a verbatim loop or runs away on one character.

## Key items

`RepetitionGuardConfig` carries your four knobs: `enabled`, `min_period_bytes` (48), `min_repeats` (4), and `max_period_bytes` (4096). `Default` arms the guard with those values.

`validate()` tells you the first problem it finds: a zero floor, fewer than two repeats, a cap below the floor, or an implied buffer over `MAX_BUFFER_CAPACITY_BYTES`.

`buffer_capacity()` is `max_period_bytes × (min_repeats + 1)`, the size you trim a rolling buffer to. The defaults give 20 KiB.

You call `detect_repetition(buffer, config)` and get back `Option<RepetitionHit>`. A hit carries `period_bytes` and `repeats` for you.

`SINGLE_CHAR_RUNAWAY_BYTES` is the 4 KiB line a run of one character must reach. `MAX_BUFFER_CAPACITY_BYTES` is the 1 MiB ceiling on the implied buffer.

`concat_lane_text(message)` concatenates a message's text and thinking parts in order for you. It feeds the handler's fallback guard and the engine's non-streaming guard.

## Behavior notes

The runaway rule runs first. The window rule then scans periods from the floor up to the smaller of the cap and what the text can hold, and the smallest qualifying period wins. If you vary one byte inside a window, the streak breaks.

A window that is one character repeated is skipped at every period, which exempts box-drawing borders and rules of dashes at any width. Length decides for one character instead, counted in whole copies rounded down. A three-byte glyph reaches the line at its 1,365th copy.

A disarmed or self-inconsistent configuration never fires, so you get `None` rather than a guess. Comparison is byte-level, so equal-length slices compare exactly regardless of UTF-8 boundary placement.

`repeats` is the verdict threshold for a stanza and the copies it took to reach the line for a runaway. Under a floor of four or less, `period_bytes` alone cannot tell you the two shapes apart.

Deep dive: [Stream repetition guard](/core-data/repetition-guard/).
