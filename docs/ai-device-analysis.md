# How an AI should analyse a new appliance

*Deutsch: [ki-geraeteanalyse.md](ki-geraeteanalyse.md)*

Paste this page (or link it) together with the appliance's manual into your AI. The goal is one JSON file in the
format of [add-a-device.md](add-a-device.md), with **nothing invented**.

## Instructions for the AI

You turn a manufacturer's manual into a catalog file for a recipe app. Accuracy beats completeness: a missing value is
fine, a wrong value is not.

### 1. Identify the exact device
- Ask for, or find, the **full model number** (type plate: e.g. `HB774G1B1`, not "Siemens iQ700 oven").
- Use the manufacturer's **own** manual (PDF from their server, e.g. media3.bsh-group.com, media.miele.com,
  kenwoodworld.com). Forums, retailers and aggregator sites are the last resort and must be named as such in `quelle`.
- Note the **document number and revision** from the cover or footer (e.g. `9002039065 B`). Prefer the newest revision.
- Check that the manual really covers the model: the title page often lists a series (`HB774G1.1`, `MUM5..7.`).
  The suffix can change the features (the `.1` covers the colours, a different letter may mean another model).
  If the manual covers several variants, use the series in `titel` and list the differences you can see.

### 2. Find the right tables
- Oven and steam oven: the chapter called *Heating modes / Heizarten / Betriebsarten / Functions*. It is a table with
  symbol, name, **temperature range**, and use. Steam modes are often in a separate table further down, take both.
- Hob: *power levels / Leistungsstufen / Kochstufen*, plus boost, keep-warm and zone layout.
- Mixer and food processor: *parts and controls*, the **speed dial** (how many positions, special positions like
  pulse), the list of **tools** and the list of **accessories/attachments** with their model codes.
- The rack level count: "Ihr Gerät hat n Einschubhöhen" / "n shelf positions".

### 3. Copy, do not paraphrase
- Mode names exactly as printed, with the manual's spelling (`Ober-/Unterhitze`, `coolStart-Funktion`).
- Temperature range: `30 - 275 °C` → `"min_c": 30, "max_c": 275`.
- **Grill levels** (`1 = weak, 2 = medium, 3 = strong`) have no temperature → all three values `null`.
- **Suggested temperature** (`vorschlag_c`): take it from the manual if it states a default; otherwise use a common
  value inside the range and write "suggested temperatures are common values" in the report (not in the manual).
- Modes that appear twice under different headings: keep one.
- Cleaning programs, Wi-Fi, child lock, settings menu entries are **not** cooking modes, leave them out.
- Units: °C only. If the manual gives °F too, use °C.

### 4. Map to the format
- `art`: `ofen` for ovens (also steam ovens that have hot-air modes), `dampf` for pure steam ovens,
  `kochfeld`, `kuechenmaschine`, `herd`.
- `name`: the short everyday name (`Backofen`, `Kochfeld`, `Küchenmaschine`), not the model.
- `titel`: `Brand type MODEL (series)`.
- `quelle`: `Brand MODEL, <manual title>, <document number and revision>`.
- Language: keep the manual's language for all names.

### 5. Check before you answer
- Every mode has a name; min ≤ suggested ≤ max; at most 40 modes.
- You can point to the page of the manual for each value. List the pages in the report.
- Run `python3 tools/check_device.py your-file.json` if you can, or the action
  `recipe_kladde.geraet_vorlage_speichern` (it validates and rejects broken data).

### 6. What to answer
1. The JSON file (complete, valid, nothing else inside the code block).
2. A short report: manual used (URL, document number), pages of the tables, values you were unsure about,
   anything you left out and why, and which values are common defaults rather than manual values.
3. If the manual could not be found or read, say so and **do not write a file**.

### Typical traps
- Series manuals that mix models: one table may apply only to some variants (footnotes "only for …").
- Different regional manuals (DE/AT/CH/UK) of the same model can differ in mode names.
- Old and new revisions of one manual differ; the revision goes into `quelle`.
- Text extracted from a PDF can be garbled or out of order; check the numbers against the page.
- Temperatures above the maximum that the oven lowers after a while (e.g. "above 275 °C drops to 275 °C after 40 min")
  are a note, not a second range.
