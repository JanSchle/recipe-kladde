# Eigenes Gerät aufnehmen

*English: [add-a-device.md](add-a-device.md)*

Der Katalog führt Geräte mit ihren **echten** Betriebsarten, Temperaturbereichen und dem Zubehör aus der Anleitung des
Herstellers. Rezeptschritte verweisen mit dem Namen auf dein Gerät, ein Schritt kann also lauten
*„Siemens Backofen, 3D Heißluft, 180 °C“*. Welche Geräte schon drin sind: [geraete.md](geraete.md).

Fehlt dein Gerät, gibt es drei Wege. Alle nutzen dasselbe Datenformat.

## 1. Nur für dich: im Einrichtungsassistenten

*Einstellungen → Geräte & Dienste → Recipe Kladde → Knopf „Küchengerät hinzufügen“ → eigenes Gerät von Hand anlegen.* Name, Art und je
Betriebsart eine Zeile: `Name; Vorschlag °C; Minimum; Maximum`. Nichts verlässt dein Home Assistant.

## 2. Nur für dich, mit KI

Gib deiner KI die Anleitung und die Vorgehensweise aus [ki-geraeteanalyse.md](ki-geraeteanalyse.md). Sie erzeugt das
JSON unten und speichert es mit der Aktion `recipe_kladde.geraet_vorlage_speichern` („Eigenes Gerät speichern“, auch als MCP-Werkzeug).
Das Ergebnis erscheint als eigenes Gerät.

## 3. Für alle: eine Datei im Katalog

Eine JSON-Datei je Modell in `custom_components/recipe_kladde/katalog/`. Die Integration lädt beim Start jede Datei dieses
Ordners. Der Dateiname (ohne `.json`) ist der Schlüssel, z. B. `siemens_hb774g1.json`: nur `a–z`, `0–9` und `_`.

**Mit Git:** Repository forken, Datei anlegen, `python3 tools/check_device.py` ausführen, Pull Request stellen.
**Ohne Git:** ein Issue mit dem Formular *„Add a kitchen appliance“* eröffnen und das JSON einfügen oder nur die Anleitung
nennen. Auf GitHub geht auch *Add file → Create new file* im Ordner `custom_components/recipe_kladde/katalog/`; GitHub
bietet dann an, den Pull Request selbst zu erstellen.

Ein Pull Request wird automatisch geprüft (mit denselben Regeln wie in der Integration). Übernommene Dateien erscheinen
mit dem nächsten Release.

## Dateiformat

```json
{
  "titel": "Siemens Einbaubackofen HB774G1.1 (iQ700)",
  "name": "Backofen",
  "art": "ofen",
  "ebenen": 5,
  "quelle": "Siemens HB774G1.1, Anleitung 9002039065 B",
  "betriebsarten": [
    {"name": "3D Heißluft", "vorschlag_c": 160, "min_c": 30, "max_c": 275},
    {"name": "Grill, große Fläche", "vorschlag_c": null, "min_c": null, "max_c": null}
  ]
}
```

| Feld | Bedeutung |
|---|---|
| `titel` | Voller Name im Katalog: Marke, Modell, Serie. |
| `name` | Kurzer Standardname des Geräts in Rezepten („Backofen“). Der Nutzer kann ihn umbenennen. |
| `art` | `ofen` (auch Dampfbacköfen mit Heißluftarten), `dampf` (reiner Dampfgarer), `kuechenmaschine` (Küchenmaschine, Standmixer), `kochfeld`, `herd` (Herd ohne Stufen). |
| `quelle` | **Pflicht.** Hersteller, Modell, Anleitung mit Dokumentnummer. Kopien von Händlern oder Aggregatoren als solche kennzeichnen. |

**Backofen und Dampfgarer** (`ofen`, `dampf`): `ebenen` = Einschubhöhen (1–8). `betriebsarten` = Liste aus `name`,
`vorschlag_c`, `min_c`, `max_c`. Betriebsarten ohne Temperatur (Grillstufen 1–3, Auftauen nach Zeit) bekommen überall
`null`. Namen und Bereiche stehen **wörtlich** wie in der Tabelle der Anleitung; die Vorschlagstemperatur steht oft nicht
darin, dann einen üblichen Wert innerhalb des Bereichs nehmen.

**Kochfeld** (`kochfeld`): `zonen` = Kochzonen, `stufen` = Leistungsstufen in der Reihenfolge der Anleitung (`"1"`…`"9"`,
Booster, Warmhalten). Für Grillplatten u. Ä. gibt `stufen_info` je Stufe eine Temperatur an:
`[{"name": "3", "temperatur_c": 170}]`.

**Küchenmaschine und Mixer** (`kuechenmaschine`): `ruehrelemente` = Werkzeuge in der Schüssel, `aufsaetze` = Aufsätze,
je `{"name": "Fleischwolf", "einsaetze": ["Lochscheibe fein (3 mm)"]}`, `stufen` = Geschwindigkeiten und Sonderstellungen
(Puls, Turbo).

Namen bleiben, wie sie in der Anleitung stehen. Deutsche Anleitung → deutsche Namen.

## Regeln für aufgenommene Dateien

1. Nur Werte aus der Anleitung des **Herstellers** (PDF vom Herstellerserver), Dokumentnummer in `quelle`.
2. Eine Datei je Modell oder je Serie, die die Anleitung ausdrücklich abdeckt (steht im Titel, z. B. „MUM5..7.“).
3. Kein urheberrechtlich geschützter Text außer Namen, Zahlen und kurzen Begriffen; keine Bilder, keine kopierten Absätze.
4. Was du in der Anleitung nicht lesen konntest, bleibt weg, statt geraten zu werden.
