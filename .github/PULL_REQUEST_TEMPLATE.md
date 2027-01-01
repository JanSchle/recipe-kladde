## What is added / Was kommt dazu

<!-- One device file = one pull request is easiest to review. / Eine Gerätedatei je Pull Request ist am einfachsten zu prüfen. -->

- Device / Gerät:
- File / Datei: `custom_components/recipe_kladde/katalog/<brand>_<model>.json`
- Manual (URL and document number) / Anleitung (URL und Dokumentnummer):

## Checklist / Prüfliste

- [ ] `python3 tools/check_device.py` passes / läuft ohne Fehler
- [ ] Names and temperature ranges are copied word for word from the manual / Namen und Temperaturbereiche wörtlich aus der Anleitung
- [ ] Suggested temperatures (`vorschlag_c`) are common values inside the range unless the manual gives one / Vorschlagstemperaturen sind übliche Werte im Bereich, sofern die Anleitung keinen nennt
- [ ] `quelle` names the manual with its document number / `quelle` nennt die Anleitung mit Dokumentnummer
