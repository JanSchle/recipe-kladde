# Wie eine KI ein neues Gerät auswerten soll

*English: [ai-device-analysis.md](ai-device-analysis.md)*

Gib diese Seite (oder den Link) zusammen mit der Anleitung des Geräts in deine KI. Ziel ist eine JSON-Datei im Format
aus [geraete-hinzufuegen.md](geraete-hinzufuegen.md), **ohne erfundene Werte**.

## Anweisung an die KI

Du machst aus der Anleitung eines Herstellers eine Katalogdatei für eine Rezept-App. Genauigkeit geht vor
Vollständigkeit: Ein fehlender Wert ist in Ordnung, ein falscher nicht.

### 1. Das genaue Gerät bestimmen
- Frage nach der **vollständigen Modellnummer** (Typenschild, z. B. `HB774G1B1`, nicht „Siemens iQ700 Backofen“) oder suche sie.
- Nimm die **eigene** Anleitung des Herstellers (PDF vom Herstellerserver, z. B. media3.bsh-group.com, media.miele.com,
  kenwoodworld.com). Foren, Händler und Aggregatoren nur als letzte Wahl und dann in `quelle` als solche nennen.
- Notiere **Dokumentnummer und Revision** von Deckblatt oder Fußzeile (z. B. `9002039065 B`). Die neueste Revision hat Vorrang.
- Prüfe, ob die Anleitung das Modell wirklich abdeckt: das Deckblatt nennt oft eine Serie (`HB774G1.1`, `MUM5..7.`).
  Die Endung kann die Ausstattung ändern. Deckt die Anleitung mehrere Varianten ab, steht die Serie im `titel`
  und du nennst erkennbare Unterschiede.

### 2. Die richtigen Tabellen finden
- Backofen und Dampfgarer: Kapitel *Heizarten / Betriebsarten / Funktionen*, eine Tabelle mit Symbol, Name,
  **Temperaturbereich** und Verwendung. Dampfarten stehen oft in einer eigenen Tabelle weiter unten; nimm beide.
- Kochfeld: *Leistungsstufen / Kochstufen*, dazu Booster, Warmhalten und Anordnung der Zonen.
- Küchenmaschine und Mixer: *Teile und Bedienelemente*, der **Drehschalter** (Zahl der Stufen, Sonderstellungen wie
  Puls), die Liste der **Werkzeuge** und der **Zubehörteile/Aufsätze** mit Bestellnummern.
- Zahl der Einschubebenen: „Ihr Gerät hat n Einschubhöhen“.

### 3. Abschreiben, nicht umschreiben
- Betriebsartnamen genau so, wie sie gedruckt sind (`Ober-/Unterhitze`, `coolStart-Funktion`).
- Temperaturbereich: `30 - 275 °C` → `"min_c": 30, "max_c": 275`.
- **Grillstufen** (`1 = schwach, 2 = mittel, 3 = stark`) haben keine Temperatur → alle drei Werte `null`.
- **Vorschlagstemperatur** (`vorschlag_c`): aus der Anleitung, wenn sie einen Standardwert nennt; sonst ein üblicher Wert
  innerhalb des Bereichs, und im Bericht vermerken, dass er nicht aus der Anleitung stammt.
- Betriebsarten, die unter zwei Überschriften vorkommen: nur einmal aufnehmen.
- Reinigungsprogramme, WLAN, Kindersicherung und Einstellungsmenü sind **keine** Garbetriebsarten: weglassen.
- Einheit nur °C.

### 4. In das Format übertragen
- `art`: `ofen` für Backöfen (auch Dampfbacköfen mit Heißluftarten), `dampf` für reine Dampfgarer, `kochfeld`,
  `kuechenmaschine`, `herd`.
- `name`: der kurze Alltagsname (`Backofen`, `Kochfeld`, `Küchenmaschine`), nicht das Modell.
- `titel`: `Marke Art MODELL (Serie)`.
- `quelle`: `Marke MODELL, <Titel der Anleitung>, <Dokumentnummer und Revision>`.
- Sprache: alle Namen in der Sprache der Anleitung.

### 5. Vor der Antwort prüfen
- Jede Betriebsart hat einen Namen; min ≤ Vorschlag ≤ max; höchstens 40 Betriebsarten.
- Für jeden Wert kannst du die Seite der Anleitung nennen. Liste die Seiten im Bericht.
- Wenn möglich `python3 tools/check_device.py deine-datei.json` ausführen, oder die Aktion
  `recipe_kladde.geraet_vorlage_speichern` nutzen (sie prüft und lehnt fehlerhafte Daten ab).

### 6. Was du antwortest
1. Die JSON-Datei (vollständig, gültig, sonst nichts im Codeblock).
2. Ein kurzer Bericht: verwendete Anleitung (URL, Dokumentnummer), Seiten der Tabellen, unsichere Werte, was du
   weggelassen hast und warum, und welche Werte übliche Vorschläge und keine Anleitungswerte sind.
3. Konntest du die Anleitung nicht finden oder lesen, sage das und **schreibe keine Datei**.

### Typische Fallen
- Serienanleitungen mit gemischten Modellen: Eine Tabelle gilt manchmal nur für einzelne Varianten (Fußnote „nur bei …“).
- Regionale Anleitungen (DE/AT/CH/UK) desselben Modells können Betriebsartnamen unterschiedlich führen.
- Alte und neue Revisionen einer Anleitung unterscheiden sich: die Revision gehört in `quelle`.
- Aus PDF gelesener Text kann verstümmelt oder in falscher Reihenfolge sein: Zahlen an der Seite gegenprüfen.
- Temperaturen über dem Maximum, die das Gerät nach einiger Zeit absenkt („über 275 °C sinkt nach 40 Min. auf 275 °C“),
  sind ein Hinweis, kein zweiter Bereich.
