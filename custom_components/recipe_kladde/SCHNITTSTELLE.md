# Kochbuch – Schnittstelle zwischen Seite, Integration und Claude (Stufe 1 und 2)

Konzept: `docs/konzept-kochbuch.md`. Diese Datei legt fest, was die Integration anbietet und was die
Seite (`frontend/recipe-kladde-panel.js`) davon nutzt.

## Rezept (JSON)

Gleiches Format wie `tools/kochbuch/startrezepte/*.json`. Felder ohne Wert dürfen fehlen oder `null` sein.

```jsonc
{
  "titel": "New York Cheesecake",            // Pflicht
  "untertitel": "im Wasserbad gebacken",
  "beschreibung": "",
  "kategorie": "Backen",                      // eine aus einstellungen.kategorien
  "geraete": ["Dialoggarer", "Cooking Chef XL"],   // Namen aus einstellungen.geraete
  "schlagworte": ["Kuchen"],
  "portionen": {"menge": 1, "einheit": "Springform Ø 24 cm"},
  "zeiten": {"vorbereiten_min": 20, "garen_min": 62, "garen_bis_min": 72, "ruhen_min": null},
  "schwierigkeit": "leicht" | "mittel" | "aufwendig",
  "quelle": {"art": "Familie" | "Webseite" | "Buch" | "eigenes" | "unbekannt", "text": "von Oma", "url": null},
  "zutaten": [
    {"gruppe": "Für den Boden", "menge": 0.5, "menge_bis": 1, "einheit": "TL", "name": "Zimt",
     "notiz": "je nach Geschmack", "hinweis": {"art": "unsicher" | "ergänzt", "text": "…"}}
  ],
  "schritte": [
    {"nr": 1, "text": "…",
     "geraet": {"name": "Dialoggarer", "betriebsart": "Ober-/Unterhitze", "temperatur_c": 245,
                "ebene": 1, "vorheizen": true, "dauer_min": 12, "dauer_bis_min": null, "kerntemperatur_c": null,
                "ruehrelement": null, "aufsatz": null, "einsatz": null, "stufe": null, "zone": null},
     "hinweis": null}
  ],
  "notizen": [{"person": "Oma", "text": "…", "datum": "2026-12-31"}]
}
```

Vom Server gesetzt und in Antworten enthalten (beim Speichern ignoriert): `id`, `status`
(`eingang` | `entwurf` | `fertig` | `papierkorb`), `herkunft` (`dialog` | `claude` | `signal`),
`erstellt_von`, `erstellt_am`, `geaendert_von`, `geaendert_am` (ISO-Zeit).

`betriebsarten_info`: Vorschlagstemperatur und erlaubter Bereich je Betriebsart (aus der Gerätevorlage,
bei Herstellervorlagen aus der Anleitung; `null`, wo sie keinen nennt). Die Seite schlägt beim Wählen der Betriebsart die Vorschlagstemperatur
vor, wenn noch keine eingetragen ist, und warnt (ohne zu sperren), wenn eine Temperatur außerhalb des Bereichs liegt.

Regeln (Server prüft, Seite prüft vorher im Dialog):
- Geräte: nur die eingestellten, je Gerät ein Unter-Eintrag „geraet“ des Kochbuch-Eintrags (Name = Titel). Daten:
  `{vorlage, name, ebenen?, ruehrelemente?, aufsaetze?}`, bei eigenen Geräten `vorlage: "eigen"` und die Vorlage unter
  `geraet`. Katalog der Vorlagen: `geraete.py`. Ein neuer Name über „Neu konfigurieren“ wird in allen Rezepten nachgezogen.
- Schritt mit einem Gerät der Art `ofen` oder `dampf`: `betriebsart` Pflicht.
- Schritt mit einem Gerät der Art `kuechenmaschine`: `ruehrelement` oder `aufsatz` Pflicht.
- Gerät der Art `kochfeld` (z. B. BORA Flächeninduktion, Tepan): `zone` und `stufe` aus der Vorlage, wahlweise
  `temperatur_c` (Tepan: Stufe 1–9 = 150–230 °C, P = 250 °C, in `stufen_info`). Nichts davon ist Pflicht.
- `menge`, `menge_bis`, `temperatur_c`, `dauer_min` … sind Zahlen (Dezimalpunkt), keine Texte.
- `geraete` am Rezept enthält mindestens alle Geräte, die in Schritten vorkommen (Server ergänzt).

## Bilder

| Art | Datei | Größen |
|---|---|---|
| `gericht` | JPEG | `gross` (max. 1600 px), `klein` (max. 480 px) |
| `zeichnung` | SVG (nur über Dienste, geprüft: kein Skript) | wie Datei |
| `schritt` | JPEG | `gross`, `klein` |
| `original` | JPEG oder PDF | `gross`, `klein` (bei PDF: keine Vorschau, `klein` = null) |

In Antworten: `{"id": 7, "art": "gericht", "url_gross": "/api/recipe_kladde/bild/7/gross?authSig=…",
"url_klein": "…", "breite": 1370, "hoehe": 1600, "typ": "image/jpeg"}`. Die URLs sind signiert und
eine Stunde gültig (für `<img src>` und Links). `zeichnung` wird ohne Hinweis angezeigt wie ein Foto.

Hochladen (nur für Benutzer mit Schreibrecht):
`POST /api/recipe_kladde/upload` mit `hass.fetchWithAuth(url, {method: "POST", body: formData})`,
Feld `datei` (eine Datei je Aufruf; JPEG, PNG, HEIC, WebP, PDF; max. 15 MB).
Antwort `{"upload_id": "u-…", "breite": …, "hoehe": …, "typ": "image/jpeg", "url_klein": "…signiert…"}`.
Der Server entfernt Metadaten (EXIF/GPS), dreht nach EXIF und verkleinert. Uploads ohne Rezept
werden nach 24 Stunden gelöscht.

Handschrift „Kladde Hand“ (alle angemeldeten Benutzer):
`GET /api/recipe_kladde/schrift` mit `hass.fetchWithAuth(url)` → WOFF2. Die Seite bindet sie über
`new FontFace("Kladde Hand", …)` ein. Mitgeliefert ist `schrift/kladde-hand.woff2` der Integration (eine echte
Handschrift, SIL OFL 1.1, `schrift/OFL.txt`). Eine Datei gleichen Namens im Datenordner
(`schrift/`) hat Vorrang. Keine signierte Adresse.

## Websocket-Befehle (für die Seite)

Aufruf: `hass.callWS({type: "recipe_kladde/…", …})`. Die Rezeptnummer heißt in allen Befehlen `rezept_id`
(`id` ist bei HA-Websocket-Nachrichten die Nummer der Nachricht selbst und darf nicht verwendet werden). Fehler kommen als Exception mit `code` und `message`
(deutsch, zum Anzeigen geeignet).

| type | Eingaben | Antwort |
|---|---|---|
| `recipe_kladde/status` | – | `{version, name, ueberschrift, benutzer, admin, darf_bearbeiten, darf_loeschen, ordner, frei_gb, eingang, einkaufsliste, timer, handschrift, schrift, ki: {anbieter, im_haus, modell}, einstellungen}` (`schrift`: Handschrift „Kladde Hand“ abrufbar) |
| `recipe_kladde/liste` | `text?` (Volltextsuche über Titel, Zutaten, Schritte, Notizen), `status?` (Liste; Standard `["fertig","entwurf"]`) | `{rezepte: [Kurzform]}` |
| `recipe_kladde/rezept` | `rezept_id` | `{rezept: {…alles…, bilder: [Bild], gekocht: {anzahl, zuletzt, zuletzt_von}, hinweise_offen}}` |
| `recipe_kladde/speichern` | `rezept_id?` (ohne: neu), `rezept` (JSON oben), `status?` (`fertig` Standard, oder `entwurf`), `bilder_neu?` `[{upload_id, art}]`, `bilder_entfernen?` `[bild_id]` | `{rezept_id}` |
| `recipe_kladde/foto_ablegen` | `upload_ids` (Liste), `titel?` | `{rezept_id}` (Rezept mit Status `eingang`, Bilder als `original`) |
| `recipe_kladde/ki_auslesen` | `rezept_id` | `{rezept_id}`; liest Fotos/PDFs des Rezepts mit der KI in HA, Ergebnis als `entwurf` (nur wenn `ki.im_haus`) |
| `recipe_kladde/ki_aus_text` | `text` | `{rezept_id}` neuer Entwurf aus eingefügtem Text (Herkunft `ki`) |
| `recipe_kladde/hinweise_bestaetigen` | `rezept_id` | `{rezept_id}` (entfernt alle `hinweis` an Zutaten und Schritten) |
| `recipe_kladde/gekocht` | `rezept_id`, `bewertung?` (1–5) | `{anzahl, zuletzt}` |
| `recipe_kladde/papierkorb` | `rezept_id` | `{rezept_id}` |
| `recipe_kladde/wiederherstellen` | `rezept_id` | `{rezept_id, status}` |
| `recipe_kladde/endgueltig_loeschen` | `rezept_id` (nur Admin, nur aus dem Papierkorb) | `{rezept_id}` |
| `recipe_kladde/einkaufsliste` | `rezept_id`, `portionen?`, `vorschau?` (Standard false), `auswahl?` (Liste von Zutat-Indizes; ohne = Vorauswahl), `ziel?` (Standard `todo.einkaufsliste`) | Vorschau: `{ziel, portionen, einheit, ziele: [todo.*], posten: [{index, gruppe, menge, name, text, vorausgewaehlt, grund}]}` (`grund`: `"im Haus"`, `"ohne Menge"` oder null). Sonst `{ziel, portionen, einheit, hinzugefuegt, texte}`; Listentext „750 g Paccheri (Rezepttitel)“. Erlaubt für alle, auch Nur-Lese-Konten |
| `recipe_kladde/kochmodus` | `rezept_id`, `schritt?` (1-basiert, 0 = Zutaten) | Zustand der Küche (wie Attribute von `sensor.recipe_kladde_kuche`). Beim Öffnen und bei jedem Schrittwechsel senden. Erlaubt für alle |
| `recipe_kladde/timer` | `aktion` (`start` \| `abbrechen`), `rezept_id?`, `schritt?`, `minuten?` (bei start) | `{timer: "<Timer aus den Optionen>", …Zustand}`. Startet/stoppt den HA-Helfer `timer.recipe_kladde`. Fehlt der Helfer: Fehler `ungueltig` mit Meldung. Erlaubt für alle |

Kurzform in `liste`: `{id, titel, untertitel, kategorie, geraete, status, herkunft, portionen, zeiten,
bild: {url_klein, art} | null, hinweise_offen, geaendert_am}`.

Weitere Felder in `status` aus den Optionen: `einkaufsliste` (Entität oder null), `timer` (Entität oder null),
`handschrift` (Namen; Notizen dieser Personen in der Haupt-Handschrift, leer = alle).

`einstellungen` in `status` (Geräte hier am Beispiel Miele/Kenwood; ohne Einstellung Backofen und Herd):
```jsonc
{
  "kategorien": ["Vorspeisen", "Hauptgerichte", "Beilagen", "Süßes", "Backen", "Getränke", "Grundrezepte"],
  "geraete": [
    {"name": "Dialoggarer", "art": "ofen", "betriebsarten": ["Heißluft Plus", "Ober-/Unterhitze", "Klimagaren", …],
     "betriebsarten_info": [{"name": "Heißluft Plus", "vorschlag_c": 160, "min_c": 30, "max_c": 250}, …],
     "ebenen": 4, "vorlage": "miele_do6860", "quelle": "Miele DO 6860, Gebrauchsanweisung"},
    {"name": "Dampfgarer", "art": "dampf", "betriebsarten": ["Dampfgaren", "Erhitzen", "Auftauen", …],
     "betriebsarten_info": […], "ebenen": 4, "quelle": "…"},
    {"name": "Cooking Chef XL", "art": "kuechenmaschine", "ruehrelemente": ["K-Haken", "Schneebesen", "Flexi-Rührelement", "Knethaken"],
     "aufsaetze": [{"name": "MultiPro-Zerkleinerer", "einsaetze": ["Messer", "Scheibe A", …]}, …], "stufen": ["min", "1", …, "max", "Puls"]},
    {"name": "Tepan", "art": "kochfeld", "zonen": ["vorn", "hinten", "Brücke (beide Zonen)"], "stufen": ["Reinigung", "1", …, "9", "P"],
     "stufen_info": [{"name": "1", "temperatur_c": 150}, …], "temperatur_min_c": 70, "temperatur_max_c": 250},
    {"name": "Herd", "art": "herd"}
  ],
  "einheiten": ["g", "kg", "ml", "l", "TL", "EL", "Prise", "Prisen", "Stück", "Packung", "Becher", "Bund", "Zehe", "Dose", "Tasse"],
  "schwierigkeiten": ["leicht", "mittel", "aufwendig"]
}
```

Rechte: `darf_bearbeiten` ist falsch für Benutzer, die in den Optionen der Integration als „nur lesen“
eingetragen sind (z. B. ein Wandtablet). Diese sehen keine Knöpfe zum Anlegen, Bearbeiten, Bestätigen, Löschen;
„Gekocht“ dürfen sie. `darf_loeschen` (endgültig) nur für Admins.

## Dienste (für Claude über ha-mcp, Automationen, Signal)

Alle mit Rückgabedaten. Bilder kommen vorher per `scp` nach `/config/recipe_kladde/eingang/`.

| Dienst | Felder | Rückgabe |
|---|---|---|
| `recipe_kladde.rezept_anlegen` | `rezept` (JSON), `status?`, `herkunft?` (Standard `claude`), `bild_dateien?` `[{datei, art}]` | `{id, titel, link}` |
| `recipe_kladde.rezept_aendern` | `id`, `rezept` (Felder ersetzen die bisherigen), `bild_dateien?`, `status?` | `{id, titel, link}` |
| `recipe_kladde.rezept_holen` | `id` | Rezept wie `recipe_kladde/rezept`, ohne signierte URLs |
| `recipe_kladde.rezept_suchen` | `text?`, `status?` | `{rezepte: [{id, titel, kategorie, status}]}` |
| `recipe_kladde.foto_ablegen` | `bild_dateien` (Liste von Dateinamen im Eingang), `titel?`, `herkunft?` | `{id, link}` |
| `recipe_kladde.gekocht` | `id`, `bewertung?` | `{anzahl, zuletzt}` |
| `recipe_kladde.in_papierkorb` | `rezept_id` | `{rezept_id}` |
| `recipe_kladde.geraete_katalog` | – | `{vorlagen: [{schluessel, titel, art}], eingestellt: [Gerät mit id]}` |
| `recipe_kladde.geraet_hinzufuegen` | `vorlage` (Schlüssel aus dem Katalog), `name?`, `ebenen?`, `ruehrelemente?`, `aufsaetze?` | `{id, name}`; neuer Unter-Eintrag „geraet“; nur Admins |
| `recipe_kladde.geraet_vorlage_speichern` | `vorlage` (name, art, betriebsarten [{name, vorschlag_c, min_c, max_c}], ebenen, zonen, stufen, stufen_info, ruehrelemente, aufsaetze, quelle) | `{id, name, ersetzt}`; eigenes Gerät als Unter-Eintrag, gleicher Name ersetzt es, z. B. per MCP aus einer Gebrauchsanweisung; nur Admins |
| `recipe_kladde.geraet_entfernen` | `name` (oder Unter-Eintrags-ID) | `{entfernt}`; Rezepte behalten den Namen und lassen sich weiter speichern; nur Admins |
| `recipe_kladde.ki_auslesen` | `id` | `{id, titel, hinweise_offen, link}` (wie `recipe_kladde/ki_auslesen`) |
| `recipe_kladde.ki_aus_text` | `text` | `{id, titel, hinweise_offen, link}` |
| `recipe_kladde.geraet_umbenennen` | `alt`, `neu` (eingestelltes Gerät), `probe?` | `{alt, neu, probe, anzahl, rezepte: [{id, titel}]}`; ändert Schritte und Geräteliste aller Rezepte, jedes mit normaler Prüfung |
| `recipe_kladde.sicherung` | – | `{datei}` (Kopie der Datenbank jetzt) |
| `recipe_kladde.export` | – | `{datei}` (alle Rezepte als JSON) |
| `recipe_kladde.bild_pruefen` | `datei` | Format, Größe, Metadaten (aus Stufe 0) |
| `recipe_kladde.auf_einkaufsliste` | `id`, `portionen?`, `ziel?` | wie `recipe_kladde/einkaufsliste` ohne Vorschau, mit Vorauswahl |
| `recipe_kladde.import_dateien` | `dateien` (JSON-Dateien im Eingang, je `{rezept, status?, bild_dateien?}`) | `{angelegt: [{datei, id, titel, kategorie, bilder, hinweise_offen}], uebersprungen, fehler: [{datei, meldung}]}`; gleiche `quelle.url` wird übersprungen |

## Küche (Stufe 2)

- **Timer:** der Timer-Helfer aus den Optionen, z. B. `timer.recipe_kladde` (ohne Einstellung keine Timer-Knöpfe; Zustand `active`/`paused`/`idle`, Attribut `finishes_at` bei active,
  `remaining` als „H:MM:SS“). Die Seite liest ihn aus `hass.states[status.timer]`, zählt selbst herunter
  und gibt am Ende einen Ton aus (Web Audio, nur wenn die Seite offen ist). Ereignis `timer.finished`.
- **Sensor** `sensor.recipe_kladde_kuche`: Zustand = Titel des zuletzt im Kochmodus geöffneten Rezepts; Attribute
  `rezept_id`, `link`, `kochmodus`, `schritt`, `schritte`, `seit`, `timer_bezeichnung`. Nachts um 2:45 geleert.

## Seite: Adressen

`/recipe_kladde` Übersicht · `/recipe_kladde/rezept/<id>` Rezept · `/recipe_kladde/neu` Dialog neu ·
`/recipe_kladde/bearbeiten/<id>` Dialog · `/recipe_kladde/eingang` Eingang · `/recipe_kladde/papierkorb` Papierkorb ·
`/recipe_kladde/kochen/<id>` Kochmodus (Stufe 2).
Navigieren: `history.pushState(null, "", pfad); window.dispatchEvent(new CustomEvent("location-changed"))`;
HA setzt danach `route` an der Seite neu.

## KI-Anbindung

Einstellung im Eintrag (`entry.data["ki"]`, mit API-Schlüssel, nie in Antworten): `anbieter` (`mcp` | `anthropic` |
`openai` | `keine`), `url`, `modell`, `schluessel`, `nur_pq`. `mcp`: keine Verbindung aus HA, ein Assistent steuert
über die Dienste. `anthropic`: Messages-API (`/v1/messages`, Bilder und PDFs). `openai`: Chat Completions jeder
OpenAI-kompatiblen Schnittstelle (OpenAI, Ollama, LM Studio, vLLM, LocalAI; nur Bilder). TLS bietet zuerst
X25519MLKEM768 an und fällt sonst klassisch zurück; `nur_pq` erzwingt X25519MLKEM768. `http://` nur im eigenen Netz.
Die KI bekommt die eingestellten Geräte mit Betriebsarten, Zubehör, Zonen und Stufen; ihre Antwort läuft durch die
normale Prüfung, bei einem Fehler einmal mit der Fehlermeldung zurück an die KI.
