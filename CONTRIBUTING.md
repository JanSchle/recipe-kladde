# Contributing / Mitmachen

**Most wanted: appliances.** The catalog grows by one JSON file per model, taken from the manufacturer's manual.
Meistgesucht: Geräte. Der Katalog wächst um eine JSON-Datei je Modell aus der Herstelleranleitung.

- How to add a device, with or without Git: [docs/add-a-device.md](docs/add-a-device.md) · [docs/geraete-hinzufuegen.md](docs/geraete-hinzufuegen.md)
- Instructions for an AI that reads the manual for you: [docs/ai-device-analysis.md](docs/ai-device-analysis.md) · [docs/ki-geraeteanalyse.md](docs/ki-geraeteanalyse.md)
- Check a file before you send it: `python3 tools/check_device.py my-device.json`

## Quick path with Git

```bash
git clone https://github.com/<your-account>/recipe-kladde   # your fork
cd recipe-kladde
git checkout -b device-siemens-hb774g1
# add custom_components/recipe_kladde/katalog/siemens_hb774g1.json
python3 tools/check_device.py
git add custom_components/recipe_kladde/katalog/siemens_hb774g1.json
git commit -m "Add Siemens HB774G1.1 oven"
git push -u origin device-siemens-hb774g1
# then open the pull request on GitHub
```

## Other changes

Bugs and ideas go to the issue tracker. The integration code is generated from a private source tree, so a pull request
with code changes may be re-applied by hand; describe the problem well and keep it small.
Device files are taken over as they are.

By contributing you agree that your contribution is published under the repository's MIT license.
