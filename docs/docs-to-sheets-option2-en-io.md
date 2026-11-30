# English I/O — Docs → Sheets Option 2 (Jeju fixture)

Same fixture as unit tests **U-EN-01…U-EN-08** (`src/engine/officeIr/fixtures/jejuTripEn.ts`).  
Screen walk captured 2026-11-29 on `http://127.0.0.1:5173/` · os.neu **v1.0.36**.

---

## INPUT (English markdown — paste into the Docs paper)

```markdown
# Jeju company trip report — draft

## Summary
Guest and staff routes.

## Sight comparison table
| Sight | Location | Admission | Transport | Fare | Hours | Source |
|---|---|---|---|---|---|---|
| Hallasan | Jeju City | Free | Bus | To confirm | To confirm | To confirm |

## Recommendation
Confirm the rental car in advance.
```

Do **not** paste this into Command. Do **not** press Enter on the home prompt.

---

## OUTPUT (English Sheets)

| Surface | English value |
|---------|----------------|
| Workbook title | Jeju company trip report — draft |
| Report line | Conversion success · 3 sheets · 1 tables · 4 rows · 16 cells |
| Bottom tabs | Summary · Sight comparison table · Recommendation |
| Summary A1 | Guest and staff routes. |
| Table row 1 | Sight · Location · Admission · Transport · Fare · Hours · Source |
| Table row 2 | Hallasan · Jeju City · Free · Bus · To confirm · To confirm · To confirm |
| Recommendation A1 | Confirm the rental car in advance. |

Think (this capture): Draft **1 workbook · 3 worksheets · files 1** · Package **3 bottom tabs in one workbook** · **Display OK**.

Unit test that asserts this mapping: `officeIr.en.scenarios.test.ts` → “English I/O card — input vs output on one page”.

```bash
cd ~/os.neu
npx vitest run src/engine/officeIr/officeIr.en.scenarios.test.ts
```

Expect **10 passed**.
