# Golden hash change log

Entries are appended by `pnpm verify --update-golden --reason "<why>"`. Each records the UTC date, golden name, old hash, new hash, and reason. The reason must contain at least 20 non-whitespace Unicode code points. The verifier checks history against the comparison base and needs a full Git checkout.

## Entries
