# Adding your own appliance

*Deutsch: [geraete-hinzufuegen.md](geraete-hinzufuegen.md)*

The catalog lists appliances with their **real** operating modes, temperature ranges and accessories, taken from the
manufacturer's manual. Recipe steps refer to your appliance by name, so a step can say *"Siemens oven, 3D hot air, 180 °C"*.
The list of devices that are already in: [devices.md](devices.md).

There are three ways to get a missing appliance in. All three use the same data format.

## 1. For yourself only: in the setup wizard

*Settings → Devices & services → Recipe Kladde → button "Add kitchen appliance" → add a custom appliance by hand.* Enter the name, the type,
and one line per mode: `Name; suggested °C; minimum; maximum`. Nothing leaves your Home Assistant.

## 2. For yourself, with AI help

Give your AI the manual and the instructions in [ai-device-analysis.md](ai-device-analysis.md). It produces the JSON
described below and saves it with the action `recipe_kladde.geraet_vorlage_speichern` ("Save custom appliance", also available as MCP tool).
The result appears as a custom appliance.

## 3. For everyone: a file in the catalog

One JSON file per model in `custom_components/recipe_kladde/katalog/`. The integration loads every file in that folder
on start. The file name (without `.json`) is the key, e.g. `siemens_hb774g1.json`: only `a–z`, `0–9` and `_`.

**With Git:** fork this repository, add the file, run `python3 tools/check_device.py`, open a pull request.
**Without Git:** open an issue with the form *"Add a kitchen appliance"* and paste the JSON or just give the manual.
On GitHub you can also use *Add file → Create new file* in `custom_components/recipe_kladde/katalog/`, GitHub then
offers to create the pull request for you.

A pull request is checked automatically (same rules as the integration). Merged files ship with the next release.

## File format

```json
{
  "titel": "Siemens built-in oven HB774G1.1 (iQ700)",
  "name": "Oven",
  "art": "ofen",
  "ebenen": 5,
  "quelle": "Siemens HB774G1.1, manual 9002039065 B",
  "betriebsarten": [
    {"name": "3D Heißluft", "vorschlag_c": 160, "min_c": 30, "max_c": 275},
    {"name": "Grill, große Fläche", "vorschlag_c": null, "min_c": null, "max_c": null}
  ]
}
```

| Field | Meaning |
|---|---|
| `titel` | Full name shown in the catalog: brand, model, series. |
| `name` | Short default name of the appliance in recipes ("Backofen"). The user can rename it. |
| `art` | `ofen` (oven, also steam ovens with hot-air modes), `dampf` (pure steam oven), `kuechenmaschine` (stand mixer, food processor, blender), `kochfeld` (hob), `herd` (stove without levels). |
| `quelle` | **Required.** Manufacturer, model, manual name and document number. Mark copies from retailers or aggregators as such. |

**Oven and steam oven** (`ofen`, `dampf`): `ebenen` = number of rack levels (1–8). `betriebsarten` = list of modes with
`name`, `vorschlag_c` (suggested temperature), `min_c`, `max_c`. Modes without temperature (grill levels 1–3, defrost
by time) use `null` for all three. Mode names and ranges are copied **word for word** from the manual's table; the
suggested temperature is often not in the manual, use a common value inside the range.

**Hob** (`kochfeld`): `zonen` = list of cooking zones, `stufen` = power levels in the order of the manual (`"1"`…`"9"`,
boost, keep warm). For griddles and the like `stufen_info` gives a temperature per level:
`[{"name": "3", "temperatur_c": 170}]`.

**Stand mixer and the like** (`kuechenmaschine`): `ruehrelemente` = tools in the bowl (beater, whisk, dough hook),
`aufsaetze` = attachments, each `{"name": "Meat grinder", "einsaetze": ["Fine disc (3 mm)"]}`, `stufen` = speed levels
and special positions (pulse, turbo).

Names are stored as written. German manual → German names. Installations in other languages show them unchanged.

## Rules for accepted files

1. Only values from the **manufacturer's** manual (PDF from the manufacturer's server), with document number in `quelle`.
2. One file per model or per series the manual covers explicitly (title says so, e.g. "MUM5..7.").
3. No copyrighted text beyond names, numbers and short terms; no pictures, no copied paragraphs.
4. Anything you could not read in the manual stays out instead of guessed.
