# Golden hash change log

Entries are appended by `pnpm verify --update-golden --reason "<why>"`. Each records the UTC date, golden name, old hash, new hash, and reason. The reason must contain at least 20 non-whitespace Unicode code points. The verifier checks history against the comparison base and needs a full Git checkout.

## Entries
- 2026-11-29 | det-math-table | (none) → cb515c1ac1481316f3446d642aec14f01e4c9af5113e5ce8faf65c098d7f4754 | "Register initial deterministic core goldens against the reviewed fork paths and deterministic math"
- 2026-11-29 | fork-tree | (none) → c8952c6337cdf235d8a555a8854bd2e1c142584c1fae4959c696153ce8fe162e | "Register initial deterministic core goldens against the reviewed fork paths and deterministic math"
- 2026-11-29 | random-sequence | (none) → c553acc5cb7a8dd355f1486125f4f0630d1ec3c099af7b4c3fb8baa914e9fe72 | "Register initial deterministic core goldens against the reviewed fork paths and deterministic math"
- 2026-11-29 | toolchain | (none) → ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad | "Register initial deterministic core goldens against the reviewed fork paths and deterministic math"
- 2026-11-29 | det-math-table | cb515c1ac1481316f3446d642aec14f01e4c9af5113e5ce8faf65c098d7f4754 → 4e9db2c0b6090ba1bcee71bf59eab3bf8e1f7986ce60453c9a3977ae6e51e1d8 | "Extend the deterministic math golden with integer, signed, and boundary powf fixtures"
