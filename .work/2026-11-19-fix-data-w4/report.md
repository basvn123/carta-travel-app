# Report: data wave 4 (round 3): POI kinds, dossier filters, D7 carried

Status: **done: merged into `p15-fix-integrate` on 2026-12-23 (`8545d4890b`); a fresh judge on 2026-12-24 failed the highlight filter, and its fixes are in the commit that adds this report.** Nothing shows before the box rerun, owner step 16 in `docs/owner/data-and-pipeline-runs.md`.

This wave answers: are the must-sees that travellers see real places, filed under the right kind, and are highlights and festivals free of disasters, cemeteries, prisons, plain stadiums and adult or trade fairs? It also carries D7 trail names. The measure is `scripts/quality/replay_poi_rules.py` and the names replay on the shipped wire.

## Result
- Must-sees filed Square without a square word: 3,769 of 11,161 (33.77%) became 2 (0.02%).
- 286 of 11,161 must-sees are flagged as non-places. All were read: battles, disasters, 9 seabed polygons, 2 dioceses and a bank, 2 stations, a shop.
- Banned highlights: 580 became 85 rows of 53 real sights (`1b436d7ee6`; the first filter left 12 and also dropped real sights such as Verona Arena). Adult or trade festivals: 3 became 0.
- 2026-12-24: the first highlight filter also dropped real sights (Verona Arena, Varna Necropolis, Pantalica, all number 1 in their town). An old site now stays, the prison word counts only in the name and type, and the replay fails when one of these goes missing.
- Judge loop 1 failed W1 (regex misses, town halls filed as Town), W3 (`errors.md` grouping), W4 (doc truth) and R8 (D7: 43 names worse than the wire, mostly word cuts).
- D7 policy change (coordinator, 2026-11-24): no word cuts. A long name is cut only at a boundary that keeps a place word; otherwise the readable wire name ships uncut and the app truncates it.

## Changed files
- `scripts/quality/replay_poi_rules.py`
- `pipeline/pois/normalize_poi_kinds.py`
- `pipeline/pois/dedupe_pois.py`
- `pipeline/festival_filter.py`
- `pipeline/dossier/build_dossier.py`
- `pipeline/dossier/derive_do.py`
- `tests/test_trail_titles.py` (the ladder cap test now accepts a whole title over 42 characters that has no boundary, which is the D7 no-word-cut policy)
- `pipeline/export_destinfo.py`
- `tests/test_poi_kinds.py`
- `tests/test_dossier_filters.py`
- `tests/test_poi_labels.py`
- `pipeline/trails/names.py`
- `scripts/quality/trail_names_replay.py`
- `tests/test_trail_difficulty_names.py`
- `docs/HANDBOOK.md`
- `ROADMAP.md`
- `docs/owner/data-and-pipeline-runs.md`

## Undo
`git revert` the wave commits. Rows are flagged, never deleted. Schema stays 20.
