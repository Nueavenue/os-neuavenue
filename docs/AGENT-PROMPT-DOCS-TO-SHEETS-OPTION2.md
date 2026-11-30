# English prompt — agent click-through: Docs → Sheets Option 2

Paste the block below into a new agent chat. The agent must use a real browser. Do not mark clicks as done unless they happened.

English unit tests (no browser): `npx vitest run src/engine/officeIr/officeIr.en.scenarios.test.ts`  
I/O card: [docs-to-sheets-option2-en-io.md](./docs-to-sheets-option2-en-io.md)

---

```text
You are driving os.neu in a real browser. Do not invent clicks. Do not paste secrets. Do not delete files.

GOAL
Convert the ENGLISH Jeju Docs fixture into one Sheets workbook with Excel-style BOTTOM tabs, using Option 2 · Current output. Capture each step. Stop when Agent Think shows Display OK / Go.

PLANT
- Local: http://127.0.0.1:5173/  (Vite · OS.neu v1.0.36 or newer)
- Public after Cloudflare rebuild: https://os.neuavenue.com/
- UI language: English.
- Do NOT open ?go=landing or neuavenue.com company site — that is daf.neu, not Docs.

HARD RULES
- Do NOT paste the fixture into the home Command box.
- Do NOT press Enter on the home prompt. That is Writer / Option 1.
- Home chip “Docs” only tags the prompt (“Docs included”). It does not open the editor.
- Left-rail “X Sheets” opens an empty grid. That is NOT Option 2.
- Option 1 · Prompt in the move dialog is the wrong source. Click Option 2 · Current output only.

OPEN THE DOCS EDITOR
1. After home loads, open the Docs editor:
   - Preferred: Hands (body) or the app.neu bar → FREE OFFICE → W Docs.
   - On home, W Docs only tags the prompt. Leave home (Hands) first, then W Docs.
2. Confirm Markdown / Preview and a Markdown editor (the paper). Ignore the home Command box under the window.

PASTE INTO THE PAPER
3. Put this exact Markdown into the Markdown editor (replace whatever is there). Do not send it to the composer or to Command:

# Jeju company trip report — draft

## Summary
Guest and staff routes.

## Sight comparison table
| Sight | Location | Admission | Transport | Fare | Hours | Source |
|---|---|---|---|---|---|---|
| Hallasan | Jeju City | Free | Bus | To confirm | To confirm | To confirm |

## Recommendation
Confirm the rental car in advance.

OPTION 2
4. If the window is narrow, click Tools (aria: Word · Docs · Sheets · Slides tools).
5. Click toolbar Sheets (data-ui="doc-to-sheets"), NOT left-rail Sheets.
6. Dialog title: “What should become Sheets?”
   - Option 1 · Prompt = build from home/Writer prompt. Do not click (it may still show leftover Korean).
   - Option 2 · Current output = read this document, one Sheets tab per heading. Preview must show “# Jeju company trip report — draft”.
7. Click Option 2 (data-ui="office-move-option-output").
8. Wait until Agent Think lists Display OK and Go / No-Go — Go. Do not press ▶ Run again.

PASS (all required) — English input, English output
- Workbook title ≈ “Jeju company trip report — draft”
- Hint contains: Conversion success · 3 sheets · 1 tables
- Think Draft: 1 workbook · 3 worksheets · files 1
- Bottom tabs (not left rail): Summary | Sight comparison table | Recommendation
- Tab Summary: “Guest and staff routes.”
- Tab Sight comparison table: headers Sight Location Admission Transport Fare Hours Source and row Hallasan
- Tab Recommendation: “Confirm the rental car in advance.”

FAIL (stop and report)
- First grid is only a TOC / “탭 N개” / a list of tab names
- Left rail grows one file per ## heading
- Think never leaves the dialog
- You used Command + Enter
- Output cells are still Korean while the paper was English

REPORT
List URL, version, each click, pass/fail per bullet, and UNKNOWN for anything not on screen. Do not claim Option 2 succeeded unless you clicked Option 2 yourself.
```

---

Captured walk (Control, 2026-11-29): local Vite `http://127.0.0.1:5173/` · v1.0.36 · English fixture · Option 2 · Display OK · tabs Summary / Sight comparison table / Recommendation · Hallasan row. Tutorial: [docs-to-sheets-option2-guide.md](./docs-to-sheets-option2-guide.md).
