**English** | [Deutsch](README.de.md)

<img src="brand/icon.png" alt="Recipe Kladde icon" width="96" align="right">

# Recipe Kladde

A recipe notebook for Home Assistant, with its own page in the sidebar. Recipes live in your Home Assistant
instance (SQLite, images on disk), not in a cloud service. *Kladde* is German for a well-used notebook.

[![Validate](https://github.com/JanSchle/recipe-kladde/actions/workflows/validate.yml/badge.svg)](https://github.com/JanSchle/recipe-kladde/actions/workflows/validate.yml)

![Overview of Recipe Kladde with three example recipes](docs/images/en/uebersicht.jpg)

## What makes it different: your real kitchen appliances

Recipe Kladde knows **the appliances in your kitchen, model by model**. An appliance catalog holds the real
operating modes, temperature ranges, shelf levels, heat levels and attachments of each model, taken from its
user manual. Recipe steps refer to these appliances, so a step says *"Dialog oven, Fan Plus, 180 °C,
shelf 2"* (Miele DO 6860) instead of a generic *"bake at 180 °C"*. When you enter a temperature outside
the range of the selected mode, the page warns you. Each template names its source (user manual, data sheet).

The catalog currently contains:

| Kind | Templates |
|---|---|
| Ovens | Generic oven, Miele Dialog oven DO 6860 |
| Steam ovens | Generic steam oven, Miele DG 7140 / DG 7240 / DG 6600 |
| Kitchen machines | Generic kitchen machine, Kenwood Cooking Chef XL (tools and attachments) |
| Hobs | Generic hob, generic induction hob, BORA Professional 2.0 PKFI11 and PKT11 (Tepan) |

An appliance added in a German Home Assistant installation uses the German names from the German user manuals;
in any other language it uses English names (the Miele names follow Miele's English terms but have not yet been
checked against the English manuals). Brand and model names are used only to identify the appliances; this
project is not affiliated with any manufacturer.

Each appliance is its own entry on the integration page (**Add kitchen appliance**), taken from the catalog or
entered by hand as a **custom appliance**. Each entry can be reconfigured or deleted; a new name is updated in all
recipes. For a custom appliance only the fields that fit its type are shown. An AI assistant can add appliances
too, with the actions *Add appliance from catalog* and *Save custom appliance* (for example after reading the
user manual). More brands and models
are planned; contributions with a reference to the user manual are welcome.

## Three example recipes

The pictures on this page show three example recipes, written for this README and cooked with the generic
appliances from the catalog (oven, stand mixer, induction hob): a **plum sheet cake**, a **potato goulash** and
**baked apples with vanilla sauce**. The illustrations stand in for photos of the dishes.

**The recipe page** shows a recipe like a page in a notebook, with a serving calculator (ingredients are rescaled
and rounded the way you measure) and a side panel for cooking mode, the shopping list, printing and editing.

![Recipe page: plum sheet cake with ingredients and the first steps](docs/images/en/rezept.jpg)

**Appliance stamps** sit under each step and say which appliance, which mode or level, which temperature and how
long. A stamp with a dashed border marks something the AI added rather than read from the original, here the oven
function of the baked apples, until someone confirms it.

![Method of the baked apples with appliance stamps for oven, induction hob and stand mixer](docs/images/en/schritte.jpg)

**Cooking mode** shows one step per screen in large type for a tablet in the kitchen, with the appliance settings
as large chips.

![Cooking mode: step 6 of the plum sheet cake with oven, conventional heat, 190 °C, shelf 2](docs/images/en/kochmodus.jpg)

## Features

- **Recipe page** in the sidebar: overview and search, recipe view with serving calculator and appliance stamps,
  editor with paste field and photo upload, inbox for photos still to be typed up, drafts and trash.
- **Cooking mode** for tablets: large type, one step per screen, swipe or arrow keys, screen stays on where the
  browser allows it.
- **Timer** (optional): start a Home Assistant `timer` helper from a recipe step, with a countdown bar and a
  sound at the end.
- **Shopping list** (optional): add the ingredients, scaled to the servings and rounded the way you measure, to
  any to-do list. Pantry staples (salt, water, oil …) are left out by default.
- **Print card**: an A5 notebook page with photo and appliance stamps.
- **Handwriting font „Kladde Hand“**: titles and notes by chosen people appear in a real handwriting (see below).
- **Read-only users**: e.g. a wall tablet may read, cook, start timers and fill the shopping list, but not edit.
- **Backups**: nightly copy of the database, plus the `recipe_kladde.sicherung` (back up now) and `recipe_kladde.export` actions.
- **Sensors**: number of recipes, photos in the inbox, and what is being cooked right now (for a kitchen
  dashboard card).

## AI connection (optional)

Without AI you type recipes in by hand. With AI a photo of a cookbook page, a PDF or pasted web text becomes a
draft with your appliances, operating modes and levels in seconds. Choose one in the setup wizard:

| Option | How it works |
|---|---|
| **Control via MCP** | An AI assistant outside Home Assistant (e.g. Claude Code with an MCP server for Home Assistant) reads the photos and creates recipes through the actions of this integration. No API key is stored in Home Assistant. |
| **Claude (Anthropic API)** | Home Assistant asks Claude directly, with your own API key. |
| **OpenAI or compatible** | OpenAI, or a **local AI** in your own network (Ollama, LM Studio, vLLM, LocalAI) through its OpenAI-compatible API. |
| **None** | Everything by hand. |

TLS connections to the AI offer the post-quantum key exchange X25519MLKEM768 first (OpenSSL 3.5 or newer)
and fall back to classic key exchange otherwise. The setting *Quantum-safe connections only* (under *Advanced*) rejects
servers without it. Plain HTTP is
only accepted for addresses in your own network.

## Appliance catalog

The catalog lists real appliances (Siemens, Bosch, Neff, Miele, Gaggenau, Thermomix, KitchenAid and more) with the modes,
levels and accessories from the manufacturer's manual: [all devices](docs/devices.md).
Your appliance is missing? Add it for yourself or for everyone, with or without Git: [add a device](docs/add-a-device.md).
An AI can read the manual for you, [here is how it should proceed](docs/ai-device-analysis.md). See also [CONTRIBUTING.md](CONTRIBUTING.md).

## Installation

### Marketplace (HACS)

Once the integration is listed: open **Marketplace** in Home Assistant, search for *Recipe Kladde*, install it
and restart Home Assistant.

Until then, add it as a custom repository: **Marketplace → ⋮ → Custom repositories**, URL
`https://github.com/JanSchle/recipe-kladde`, type *Integration*.

### Manual

Copy `custom_components/recipe_kladde` into the `custom_components` folder of your Home Assistant configuration
and restart Home Assistant.

Requires Home Assistant **2026.11** or newer.

## Setup wizard

**Settings → Devices & services → Add integration → Recipe Kladde.** The wizard asks, one step at a time, for:

1. **Name** in the sidebar and heading of the page.
2. **AI connection** (see above), and if needed address, API key and model.
3. **Kitchen appliances** from the catalog, each with its own name; custom appliances can be added.
4. **Kitchen**: to-do list for shopping, timer helper and handwriting (all optional).

Afterwards:

- **Configure** opens a menu: *General and kitchen* (page, kitchen, permissions), *AI connection* (address of
  the Claude API and *Quantum-safe connections only* under *Advanced*) and *Save and close*. After each area you return to the
  menu; changes are saved with *Save and close*.
- **Kitchen appliances** are entries of their own on the integration page: *Add kitchen appliance*, and per
  appliance *Reconfigure* and *Delete*.

Data is stored in `/config/recipe_kladde` (`recipe_kladde.db`, `bilder/`, `eingang/`,
`sicherung/`).

## Actions

All actions return response data, so scripts and AI assistants can use the result.

| Action | Purpose |
|---|---|
| `recipe_kladde.rezept_anlegen` | Create a recipe (JSON format, see `SCHNITTSTELLE.md`) |
| `recipe_kladde.rezept_aendern` | Change fields of a recipe, add images |
| `recipe_kladde.rezept_holen` | Get a complete recipe |
| `recipe_kladde.rezept_suchen` | Full-text search |
| `recipe_kladde.foto_ablegen` | File photos from the inbox as a new inbox recipe |
| `recipe_kladde.import_dateien` | Import recipes from JSON files in the inbox |
| `recipe_kladde.gekocht` | Record that a recipe was cooked |
| `recipe_kladde.in_papierkorb` | Move a recipe to the trash |
| `recipe_kladde.auf_einkaufsliste` | Add ingredients to a to-do list |
| `recipe_kladde.geraete_katalog` | List catalog templates and configured appliances (with `id`) |
| `recipe_kladde.geraet_hinzufuegen` | Add an appliance from the catalog (template, name, racks, mixing tools, attachments) |
| `recipe_kladde.geraet_vorlage_speichern` | Create a custom appliance, or replace the one with the same name |
| `recipe_kladde.geraet_entfernen` | Remove a configured appliance; recipes keep the name |
| `recipe_kladde.geraet_umbenennen` | Replace an appliance in all recipes |
| `recipe_kladde.ki_auslesen` | Read a recipe's photos or PDFs with the configured AI |
| `recipe_kladde.ki_aus_text` | Turn pasted text into a draft with the configured AI |
| `recipe_kladde.sicherung` | Back up the database now |
| `recipe_kladde.export` | Export all recipes as JSON |
| `recipe_kladde.bild_pruefen` | Check an image in the inbox (format, size, metadata) |

Names and descriptions of all actions are translated (English, German). The technical identifiers are German.

## Languages

Setup, settings, actions and the recipe page: English and German. The recipe page follows the language of each
Home Assistant user; every language other than German gets English. Categories, difficulty and source types
are stored under fixed keys and shown in the user's language, so a German and an English user can share one
cookbook. Recipe texts stay in the language they were written in; the AI writes new recipes in the language of
the Home Assistant installation.

## Uninstall

1. **Settings → Devices & services → Recipe Kladde → ⋮ → Delete** removes the integration, its page in the
   sidebar, its sensors and its settings (including a stored AI API key).
2. **Marketplace → Recipe Kladde → ⋮ → Remove** removes the files under `custom_components/recipe_kladde`.
3. Restart Home Assistant.

**Your recipes are kept on purpose:** the folder `/config/recipe_kladde` with the database, images, inbox and
backups stays, so your recipes survive a reinstall. To remove everything, delete this folder by hand after
uninstalling. To-do lists and timer helpers you chose in the settings belong to Home Assistant and are not
touched.

## The handwriting: Kladde Hand

The handwriting font that comes with Recipe Kladde is a real person's handwriting: it is the handwriting of
Anna, the developer's wife, who agreed to share it. It was made at home, without any online service:

1. Anna filled in four printed sheets with 179 boxes by hand: every lowercase letter three times, capitals
   twice, digits, fractions and punctuation.
2. A script straightened the scans using four registration marks and cut out every box.
3. potrace traced the outlines, and fontTools built the font from them.
4. The OpenType feature `calt` cycles through the three versions of a letter, so two "e" in a row never look
   the same.
5. Anna rewrote a few letters and checked a sample page before the font was released.

The font is licensed under the [SIL Open Font License 1.1](custom_components/recipe_kladde/schrift/OFL.txt).
It covers Latin letters including ä ö ü ß; missing characters fall back to Playwrite DE LA or a system
handwriting font. To use your own handwriting instead, put a `kladde-hand.woff2` into
`/config/recipe_kladde/schrift/`; it takes precedence over the bundled one. The page loads the font only for
signed-in users.

## Privacy

Recipes, images and settings stay in your Home Assistant instance. The page loads nothing from the internet.
Only the optional AI connection sends the recipe photos or text you choose to the AI service you configured.

## License

[MIT](LICENSE). The handwriting font Kladde Hand: [SIL Open Font License 1.1](custom_components/recipe_kladde/schrift/OFL.txt).
