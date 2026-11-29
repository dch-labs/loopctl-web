---
title: "src/pricing.rs"
---

This file is the cost plane's source of truth: a vendored, dated price table and micro-dollar cost math over the usage your run already reports. Always compiled, no feature flag, no dependency.

## Key items

`PriceTable::curated()` parses the vendored `src/pricing/curated_prices.json` once and answers from a static. `from_json`, `from_file`, `from_openrouter`, and `to_json` round-trip the interchange format. `load_overrides_dir` and `with_overrides` layer your own rates over the base.

`ModelPrice` holds `input_micro_per_mtok`, `output_micro_per_mtok`, and optional `cache_read_micro_per_mtok` and `cache_write_micro_per_mtok`, all micro-dollars per million tokens.

`cost(model, usage)` prices one usage report you hand it into a `CostBreakdown` with per-class fields and a saturating `total_usd_micro`, or returns `None` for an unpriced model.

`DELISTED_TIERS` names four `mimo-v2.5-pro` spellings that never inherit a shorter family's row since 0.7.0. A lookup that falls through one answers `None`.

`days_stale` and `is_stale` compare the table's `pricing_updated` date against `STALE_AFTER_DAYS = 90`, so you can gate on freshness.

## Behavior notes

Lookup is prefix-based and case-insensitive, so a dated snapshot id you send inherits its family's row. A delisted tier is the exception, since 0.7.0. It prices as unpriced rather than inheriting its base family's rate, while a `prices.d/` override row keyed at the tier still prices.

A family with no cache column prices cached traffic at the base input rate, never a zero.

The `import_openrouter_prices` example is the refresh tool you run, and `--check` turns it into a drift probe with a fence against a broken listing.

For the deep dive, see [Prices and cost](/telemetry/pricing/).
