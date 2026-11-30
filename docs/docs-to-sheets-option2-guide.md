# Docs → Sheets · Option 2 (current output)

**Plant captured:** `http://127.0.0.1:5173/` · os.neu **v1.0.36** · English UI · English fixture 2026-11-29  
**In-app Manual:** ☰ Manual → Intro to App.neu → **Docs → Sheets · Option 2**  
**English I/O card:** [docs-to-sheets-option2-en-io.md](./docs-to-sheets-option2-en-io.md)  
**This is not:** DOCX→XLSX, Excel clone, formula auto-apply, or Writer Option 1.

The paste fixture is **English**. Unit tests **U-EN-01…U-EN-08** assert English input → English tabs/cells. Korean U-01…U-08 remain for the Korean twin.

An agent opened this URL, clicked through **Option 2**, and wrote the captions below from the screens — not from a script that claimed clicks it did not make.

---

## What Option 2 does

The Docs **Markdown body** is the source. The engine copies that meaning into **one workbook**. Each `##` heading becomes an Excel-style **tab at the bottom of the window**. AI does not invent amounts or URLs.

| You should see | You should not see |
|----------------|-------------------|
| Left: **one** workbook (title ≈ `#` heading) | One left-rail file per `##` |
| Bottom tabs: `요약` · `관광지 비교표` · `권고` | First grid filled only with a TOC (`탭 3개`) |
| Hint: `Conversion success · 3 sheets · 1 tables` | Think stuck on “What should become Sheets?” |

**Option 1 · Prompt** = home / Writer prompt (new draft). **Not this walk.**  
**Option 2 · Current output** = the document on screen. **This walk.**

---

## 1. Open the local plant (not the company website)

Open **`http://127.0.0.1:5173/`**. Top bar must read **OS.neu v1.0.36** (or newer with this engine).

`?go=landing&openTarget=https://www.neuavenue.com` is **daf.neu** (company site). It is **not** the Docs editor.

![Home — local Vite, English, v1.0.36](./manual/img/100-opt2-home.webp)

*Look at:* version next to OS.neu; **Command** box (“Tell me what you want to do”); chips **Docs / Sheets / Slides** under the prompt.

**Do not paste the Jeju fixture into Command. Do not press Enter.** Home **Docs** only adds a **Docs included** chip. That path is Writer / Option 1.

---

## 2. Open the Docs editor from app.neu

On home, Docs does not open the paper. Open **Hands** (body) or the **app.neu** bar → **FREE OFFICE → W Docs**. Inside a workspace, **W Docs** opens the editor.

![app.neu bar with W Docs](./manual/img/101-opt2-appneu.webp)

*Look at:* left rail **W Docs / X Sheets / P Slides**. Grey Neu Office rows say **not yet**.

---

## 3. You are in Docs — paste into the paper, not the prompt

The centre is the file. **Markdown** view. The home Command box may still sit at the bottom of the window — ignore it.

![Docs editor (Markdown)](./manual/img/102-opt2-docs-editor.webp)

*Look at:* **Markdown** selected; format row (B I U H1); **Tools** on the right of that row.

Paste this **English** fixture into **Markdown editor** (the paper). Same text as unit tests U-EN-01…U-EN-08:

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

![English Jeju markdown in the Docs body](./manual/img/112-en-opt2-paper.webp)

*Look at:* `# Jeju company trip report — draft`, `## Summary`, GFM table with **Hallasan**. This is the **current output** Option 2 will read.

---

## 4. Tools → toolbar Sheets (not left-rail Sheets)

On a narrow window the Word/Docs/Sheets/Slides row is behind **Tools**. Open it, then click **Sheets** in that row (`data-ui="doc-to-sheets"`).

Left-rail **X Sheets** opens an empty grid. That is **not** Option 2.

![Tools flyout — Word, Docs, Sheets, Slides](./manual/img/104-opt2-tools-sheets.webp)

*Look at:* **Sheets** next to Word / Docs / Slides, above Save.

---

## 5. Click Option 2 · Current output

Dialog title: **What should become Sheets?**

![Option 2 shows English current output](./manual/img/113-en-opt2-dialog.webp)

*Look at:*

- **Option 1 · Prompt** — may still show leftover Korean from Command. Do not click.
- **Option 2 · Current output** — preview starts `# Jeju company trip report — draft`. **Click this.** (`data-ui="office-move-option-output"`)

Wait until Agent Think reaches **Display OK** and **Go / No-Go — Go**. Do not send a second Run.

---

## 6. Pass screen — one workbook, bottom tabs

### Summary (first tab)

![Sheets · Summary tab · Conversion success](./manual/img/114-en-opt2-summary.webp)

*Look at:*

- Title **Jeju company trip report — draft**
- Hint **Conversion success · 3 sheets · 1 tables · 4 rows · 16 cells**
- Bottom tabs **Summary | Sight comparison table | Recommendation | +**
- A1 **Guest and staff routes.**
- Think: **Draft — 1 workbook · 3 worksheets · files 1** · **Package — 3 bottom tabs in one workbook** · **Display OK**

### Sight comparison table

Click the middle bottom tab.

![Sheets · Sight comparison table · Hallasan](./manual/img/115-en-opt2-table.webp)

*Look at:* column A **Sight** / **Hallasan**. Scroll right for Location, Admission, Transport, Fare, Hours, Source (seven columns).

### Recommendation

Click **Recommendation**.

![Sheets · Recommendation tab](./manual/img/116-en-opt2-recommend.webp)

*Look at:* A1 **Confirm the rental car in advance.** Bottom tab **Recommendation** selected.

---

## 7. Fail screens (do not treat as pass)

- First grid is only a list of headings / `탭 N개`
- Left rail grows one file per `##`
- Think never leaves the Option 2 dialog
- You pasted Jeju into **Command** and pressed Enter (Option 1 / Writer)

---

## English agent prompt (paste-ready)

Copy the sibling file **[AGENT-PROMPT-DOCS-TO-SHEETS-OPTION2.md](./AGENT-PROMPT-DOCS-TO-SHEETS-OPTION2.md)** into a new agent chat. It includes every click from this URL through Option 2.

---

## Unit tests (terminal — no browser)

Same fixture. Not a substitute for this click-through:

```bash
cd ~/os.neu
npx vitest run src/engine/officeIr src/engine/sheetOutputAgent.test.ts src/engine/outputOutline.test.ts
```

Expect **28 passed** for the officeIr + sheetOutputAgent + outline bundle (Korean U-01…U-08 plus English U-EN-01…U-EN-08). English-only:

```bash
npx vitest run src/engine/officeIr/officeIr.en.scenarios.test.ts
```

Expect **10 passed**. Fixture: `src/engine/officeIr/fixtures/jejuTripEn.ts`. I/O card: [docs-to-sheets-option2-en-io.md](./docs-to-sheets-option2-en-io.md).
