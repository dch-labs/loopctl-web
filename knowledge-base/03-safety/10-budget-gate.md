# The budget gate — spend lines the engine refuses to cross

"Budgets are gates": spend accumulation with **soft** and **hard** lines per dimension, consulted engine-side before each turn's model request. One `BudgetGate` (`src/budget.rs`), installed with `BareLoop::with_budget_gate(...)` — no middleware, no feature flag, no manifest-type change.

**Read this if:** a run must stop at N tokens / N turns / N minutes — not "eventually, if something notices," but *refused before the next request is sent*.

---

## The four dimensions

| Dimension | Measured by | Notes |
|---|---|---|
| `Tokens` | provider-reported `input + output` from usage records — **never estimates** | usage-less turns contribute nothing (the honest count, not a guess) |
| `Turns` | completed turns, counted at turn end | an in-flight turn never counts against itself |
| `Duration` | the elapsed reading of the caller's clock seam, passed in as a `Duration` | the gate itself never reads a clock — a replayed run crosses the same lines at the same logical instants |
| `Usd` | estimated spend in dollars, priced at capture through the gate's price table (0.5.0) | a turn with no usage spends nothing; since 0.6.0 a model the table does not price refuses the next request |

`BudgetLimits { turns, tokens, duration, usd }` — `None` (the default) disables a dimension's lines entirely. The `Usd` line became real in 0.5.0: the gate prices each turn-serving usage report through the [price table](../06b-telemetry/04-pricing.md) in micro-dollars (`observe_cost`, `with_price_table`), and the hard ceiling compares in the same unit. Before 0.5.0 a configured cost mapped to nothing — the gate refused to guess a price.

## Soft line, hard line

Per dimension, two thresholds:

- **Soft line** — a fraction of the hard limit, default **80%**, movable via `with_soft_fraction(f)` (validated: out-of-range — including below the `0.0001` rationalization floor — is a loud `InvalidInput`, never clamped). Crossing it fires **`on_budget_warn`** (`BudgetWarnContext`, forwarded by the event hub as `LoopEvent::BudgetWarn`) **exactly once per run per dimension**, however many checks pass between the lines.
- **Hard line** — refuses the **next request before it is sent** (the litellm `max_budget` shape): the turn fails with the non-recoverable `LoopError::BudgetExhausted { dimension, spent, limit }` (the `MaxTurnsExceeded` precedent, with numbers for diagnostics) and mints a `GateDecision` deny record (rule id `budget.hard`, rule source middleware, tool `model_request`, reason naming the dimension and numbers) onto the same gate-decision trail every other gate writes — audit and replay see budget enforcement like any gate.

A spend rocketing past both lines in one response still records its warn alongside the refusal. Every enabled dimension latches its warn in the same check; the tokens → turns → wall-clock priority picks only the refusal.

## The arithmetic — exact, by construction

The soft line is computed with exact integer math on the fraction's four-decimal rational form — no float casts, no rounding above the product, a `u128` intermediate that cannot saturate below it — **so the warn can never trail the refusal**. (Pinned by a sweep of limits 1..100,000 × fractions 0.1..1.0.)

The duration grammar (also exposed as `parse_duration` for hosts): number-then-unit pairs over `s`/`m`/`h` — `90s`, `5m`, `4h`, `1h30m`, `2h45m10s`; garbage is a loud `InvalidInput`.

## How the engine wires it

```text
run start:   gate.begin()                     — counters reset for this run
each turn:   pre_request(elapsed) consulted    — BEFORE the request is built
             (warns latch, a hard crossing refuses)
on usage:    gate.observe_usage(in, out)       — from real usage records
turn end:    gate.observe_turn_end()
```

Accounting is local to each loop by construction (`with_budget_gate` takes the gate by value): a second loop nested inside the first's tool dispatch, spending under its own gate, never shortens the first loop's served requests.

The manifest's advisory `Budgets` stanza maps into `BudgetLimits` behind the `manifest` feature, with `cost_usd` mapping to the `Usd` line since 0.5.0 (a negative or non-numeric value is ignored with a warn); an unparseable `duration` disables the wall-clock line with a warn rather than guessing. Since 0.6.0 the line fails closed on unpriced usage: one report on a model the table does not price refuses the next request as `BudgetExhausted`.

---

## Related pages

- [Errors](../01-core-data/05-errors.md) — `BudgetExhausted`.
- [Permissions](08-permission.md) — the gate-decision records the hard refusal mints.
- [The driver loop](../02-engine/02-driver-loop.md) — where the consult sits.
- [File reference: budget.rs](../07-file-reference/budget.md)

## Priced at the served model (0.7.0)

Each usage report is priced at the model the request actually served since 0.7.0, a host `request_options.model` override included, and a response the [stream repetition guard](../01-core-data/09-repetition-guard.md) refuses is priced too. A tier the listing delisted, such as `mimo-v2.5-pro`, prices as unpriced, so an armed `cost_usd` line refuses the next request until a `prices.d/` override prices it.
