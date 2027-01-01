[English](README.md) | **Deutsch**

<img src="brand/icon.png" alt="Icon von Recipe Kladde" width="96" align="right">

# Recipe Kladde

Ein Rezeptbuch für Home Assistant, mit eigener Seite in der Seitenleiste. Die Rezepte liegen in deiner
Home-Assistant-Instanz (SQLite, Bilder als Dateien), nicht in einem Cloud-Dienst.

[![Prüfung](https://github.com/JanSchle/recipe-kladde/actions/workflows/validate.yml/badge.svg)](https://github.com/JanSchle/recipe-kladde/actions/workflows/validate.yml)

![Übersicht von Recipe Kladde mit drei Beispielrezepten](docs/images/de/uebersicht.jpg)

## Das Besondere: deine echten Küchengeräte

Recipe Kladde kennt **die Geräte in deiner Küche, Modell für Modell**. Ein Gerätekatalog enthält die echten
Betriebsarten, Temperaturbereiche, Einschubebenen, Stufen und Aufsätze jedes Modells, entnommen aus der
Gebrauchsanweisung. Rezeptschritte verweisen auf diese Geräte: Statt „bei 180 °C backen“ steht dort
*„Dialoggarer, Heißluft Plus, 180 °C, Ebene 2“*. Liegt eine Temperatur außerhalb des Bereichs der gewählten
Betriebsart, weist die Seite darauf hin. Jede Vorlage nennt ihre Quelle (Gebrauchsanweisung, Datenblatt).

Im Katalog stehen derzeit:

| Art | Vorlagen |
|---|---|
| Backöfen | Backofen (allgemein), Miele Dialoggarer DO 6860 |
| Dampfgarer | Dampfgarer (allgemein), Miele DG 7140 / DG 7240 / DG 6600 |
| Küchenmaschinen | Küchenmaschine (allgemein), Kenwood Cooking Chef XL (Rührelemente und Aufsätze) |
| Kochfelder | Herd, Induktionskochfeld (allgemein), BORA Professional 2.0 PKFI11 und PKT11 (Tepan) |

Ein Gerät, das in einer deutschen Home-Assistant-Installation angelegt wird, trägt die deutschen Namen aus der
deutschen Gebrauchsanweisung; in jeder anderen Sprache bekommt es englische Namen. Marken- und Modellnamen dienen
nur dazu, die Geräte zu benennen; das Projekt gehört zu keinem Hersteller.

Jedes Gerät ist ein eigener Eintrag auf der Seite der Integration (**Küchengerät hinzufügen**), aus dem Katalog
oder von Hand als **eigenes Gerät**. Jeder Eintrag lässt sich neu konfigurieren oder löschen; ein neuer Name wird
in allen Rezepten nachgezogen. Beim eigenen Gerät erscheinen nur die Felder, die zu seiner Art passen. Auch ein
KI-Assistent kann Geräte anlegen, mit den Aktionen „Gerät aus dem Katalog hinzufügen“ und „Eigenes Gerät
speichern“ (zum Beispiel nach dem Lesen der Gebrauchsanweisung). Weitere
Marken und Modelle sind geplant; Beiträge mit Verweis auf die Gebrauchsanweisung sind willkommen.

## Drei Beispielrezepte

Die Bilder auf dieser Seite zeigen drei Beispielrezepte, eigens für diese Beschreibung geschrieben und mit den
allgemeinen Geräten aus dem Katalog (Backofen, Küchenmaschine, Induktionskochfeld): **Zwetschgendatschi**,
**Kartoffelgulasch** und **Bratäpfel mit Vanillesoße**. Die Zeichnungen stehen für Fotos der Gerichte.

**Die Rezeptseite** zeigt ein Rezept wie eine Seite in einer Kladde, mit Portionsrechner (die Zutaten werden
umgerechnet und so gerundet, wie man abmisst) und einem Kasten für Kochmodus, Einkaufsliste, Drucken und
Bearbeiten.

![Rezeptseite: Zwetschgendatschi mit Zutaten und den ersten Schritten](docs/images/de/rezept.jpg)

**Gerätestempel** stehen unter jedem Schritt und sagen, welches Gerät, welche Betriebsart oder Stufe, welche
Temperatur und wie lange. Ein gestrichelter Stempel zeigt etwas, das die KI ergänzt und nicht aus dem Original
gelesen hat, hier die Betriebsart der Bratäpfel, bis es jemand bestätigt.

![Zubereitung der Bratäpfel mit Gerätestempeln für Backofen, Kochfeld und Küchenmaschine](docs/images/de/schritte.jpg)

**Der Kochmodus** zeigt einen Schritt pro Bildschirm in großer Schrift, für ein Tablet in der Küche, mit den
Geräteeinstellungen als große Felder.

![Kochmodus: Schritt 6 des Zwetschgendatschi mit Backofen, Ober-/Unterhitze, 190 °C, Ebene 2](docs/images/de/kochmodus.jpg)

## Funktionen

- **Rezeptseite** in der Seitenleiste: Übersicht und Suche, Rezept mit Portionsrechner und Gerätestempeln,
  Bearbeiten mit Einfügefeld und Foto-Upload, Eingang für noch abzutippende Fotos, Entwürfe und Papierkorb.
- **Kochmodus** fürs Tablet: große Schrift, ein Schritt je Bildschirm, Wischen oder Pfeiltasten, der Bildschirm
  bleibt an, wo der Browser es kann.
- **Timer** (wahlweise): startet einen `timer`-Helfer von Home Assistant am Rezeptschritt, mit Countdown-Leiste
  und Ton am Ende.
- **Einkaufsliste** (wahlweise): Zutaten, umgerechnet auf die Portionen und gerundet wie beim Abmessen, auf eine
  beliebige To-do-Liste. Vorräte wie Salz, Wasser und Öl bleiben zunächst abgewählt.
- **Druckkarte**: eine A5-Kladdenseite mit Foto und Gerätestempeln.
- **Handschrift „Kladde Hand“**: Titel und Notizen ausgewählter Personen erscheinen in einer echten Handschrift (siehe unten).
- **Nur-Lese-Benutzer**: z. B. ein Wandtablet darf lesen, kochen, Timer starten und die Einkaufsliste füllen,
  aber nichts bearbeiten.
- **Sicherung**: nächtliche Kopie der Datenbank, dazu die Aktionen `recipe_kladde.sicherung` (jetzt sichern) und `recipe_kladde.export`.
- **Sensoren**: Anzahl der Rezepte, Fotos im Eingang und was gerade gekocht wird (für eine Karte im
  Küchen-Dashboard).

## KI-Anbindung (wahlweise)

Ohne KI tippt man Rezepte von Hand ab. Mit KI wird aus dem Foto einer Kochbuchseite, einem PDF oder eingefügtem
Webseitentext in Sekunden ein Entwurf mit deinen Geräten, Betriebsarten und Stufen. Auswahl im
Einrichtungsassistenten:

| Option | So funktioniert es |
|---|---|
| **Steuerung per MCP** | Ein KI-Assistent außerhalb von Home Assistant (z. B. Claude Code mit einem MCP-Server für Home Assistant) liest die Fotos und legt Rezepte über die Aktionen dieser Integration an. In Home Assistant liegt kein API-Schlüssel. |
| **Claude (Anthropic-API)** | Home Assistant fragt Claude direkt, mit deinem eigenen API-Schlüssel. |
| **OpenAI oder kompatibel** | OpenAI oder eine **lokale KI** im eigenen Netz (Ollama, LM Studio, vLLM, LocalAI) über deren OpenAI-kompatible Schnittstelle. |
| **Keine** | Alles von Hand. |

TLS-Verbindungen zur KI bieten zuerst den quantensicheren Schlüsselaustausch X25519MLKEM768 an (ab OpenSSL 3.5)
und fallen sonst auf klassische Verfahren zurück. Mit der Einstellung *Nur quantensicher verbinden* (unter *Erweitert*)
werden Gegenstellen ohne X25519MLKEM768 abgewiesen. Unverschlüsseltes HTTP ist nur für Adressen im eigenen Netz erlaubt.

## Gerätekatalog

Der Katalog führt echte Geräte (Siemens, Bosch, Neff, Miele, Gaggenau, Thermomix, KitchenAid u. a.) mit Betriebsarten,
Stufen und Zubehör aus der Anleitung des Herstellers: [alle Geräte](docs/geraete.md).
Dein Gerät fehlt? Nimm es für dich oder für alle auf, mit oder ohne Git: [Gerät hinzufügen](docs/geraete-hinzufuegen.md).
Eine KI kann die Anleitung für dich lesen, [so soll sie vorgehen](docs/ki-geraeteanalyse.md). Siehe auch [CONTRIBUTING.md](CONTRIBUTING.md).

## Installation

### Marketplace (HACS)

Sobald die Integration aufgenommen ist: in Home Assistant **Marketplace** öffnen, nach *Recipe Kladde* suchen,
installieren und Home Assistant neu starten.

Bis dahin als benutzerdefiniertes Repository: **Marketplace → ⋮ → Benutzerdefinierte Repositories**, Adresse
`https://github.com/JanSchle/recipe-kladde`, Typ *Integration*.

### Von Hand

`custom_components/recipe_kladde` in den Ordner `custom_components` der Home-Assistant-Konfiguration kopieren
und Home Assistant neu starten.

Voraussetzung: Home Assistant **2026.11** oder neuer.

## Einrichtungsassistent

**Einstellungen → Geräte & Dienste → Integration hinzufügen → Recipe Kladde.** Der Assistent fragt nacheinander:

1. **Name** in der Seitenleiste und Überschrift der Seite.
2. **KI-Anbindung** (siehe oben), bei Bedarf mit Adresse, API-Schlüssel und Modell.
3. **Küchengeräte** aus dem Katalog, jedes mit eigenem Namen; eigene Geräte lassen sich ergänzen.
4. **Küche**: To-do-Liste zum Einkaufen, Timer-Helfer und Handschrift (alles wahlweise).

Danach:

- **Konfigurieren** öffnet ein Menü: *Allgemein und Küche* (Seite, Küche, Rechte), *KI-Anbindung*
  (Claude-Adresse und *Nur quantensicher verbinden* unter *Erweitert*) und *Speichern und schließen*. Nach jedem Bereich
  geht es zurück ins Menü; gespeichert wird mit *Speichern und schließen*.
- **Küchengeräte** sind eigene Einträge auf der Seite der Integration: *Küchengerät hinzufügen*, je Gerät
  *Neu konfigurieren* und *Löschen*.

Die Daten liegen unter `/config/recipe_kladde` (`recipe_kladde.db`, `bilder/`, `eingang/`, `sicherung/`).

## Aktionen

Alle Aktionen geben Antwortdaten zurück, damit Skripte und KI-Assistenten mit dem Ergebnis weiterarbeiten
können.

| Aktion | Zweck |
|---|---|
| `recipe_kladde.rezept_anlegen` | Rezept anlegen (JSON-Format, siehe `SCHNITTSTELLE.md`) |
| `recipe_kladde.rezept_aendern` | Felder eines Rezepts ändern, Bilder ergänzen |
| `recipe_kladde.rezept_holen` | ein vollständiges Rezept holen |
| `recipe_kladde.rezept_suchen` | Volltextsuche |
| `recipe_kladde.foto_ablegen` | Fotos aus dem Eingang als neues Eingangs-Rezept ablegen |
| `recipe_kladde.import_dateien` | Rezepte aus JSON-Dateien im Eingang anlegen |
| `recipe_kladde.gekocht` | eintragen, dass ein Rezept gekocht wurde |
| `recipe_kladde.in_papierkorb` | Rezept in den Papierkorb legen |
| `recipe_kladde.auf_einkaufsliste` | Zutaten auf eine To-do-Liste setzen |
| `recipe_kladde.geraete_katalog` | Katalogvorlagen und eingestellte Geräte (mit `id`) auflisten |
| `recipe_kladde.geraet_hinzufuegen` | Gerät aus dem Katalog hinzufügen (Vorlage, Name, Ebenen, Rührelemente, Aufsätze) |
| `recipe_kladde.geraet_vorlage_speichern` | eigenes Gerät anlegen oder das gleichnamige ersetzen |
| `recipe_kladde.geraet_entfernen` | eingestelltes Gerät entfernen; Rezepte behalten den Namen |
| `recipe_kladde.geraet_umbenennen` | ein Gerät in allen Rezepten ersetzen |
| `recipe_kladde.ki_auslesen` | Fotos oder PDFs eines Rezepts mit der eingestellten KI lesen |
| `recipe_kladde.ki_aus_text` | eingefügten Text mit der eingestellten KI zum Entwurf machen |
| `recipe_kladde.sicherung` | Datenbank jetzt sichern |
| `recipe_kladde.export` | alle Rezepte als JSON exportieren |
| `recipe_kladde.bild_pruefen` | ein Bild im Eingang prüfen (Format, Größe, Metadaten) |

## Sprachen

Einrichtung, Einstellungen, Aktionen und die Rezeptseite: Deutsch und Englisch. Die Rezeptseite richtet sich
nach der Sprache der jeweiligen Home-Assistant-Benutzer; alle Sprachen außer Deutsch bekommen Englisch.
Kategorien, Schwierigkeit und Quellarten sind unter festen Schlüsseln gespeichert und erscheinen in der Sprache
der Benutzer, so können sich deutsch- und englischsprachige Benutzer ein Kochbuch teilen. Rezepttexte bleiben in
der Sprache, in der sie geschrieben sind; die KI schreibt neue Rezepte in der Sprache der
Home-Assistant-Installation.

## Deinstallieren

1. **Einstellungen → Geräte & Dienste → Recipe Kladde → ⋮ → Löschen** entfernt die Integration, ihre Seite in der
   Seitenleiste, ihre Sensoren und ihre Einstellungen (auch einen gespeicherten KI-API-Schlüssel).
2. **Marketplace → Recipe Kladde → ⋮ → Entfernen** entfernt die Dateien unter `custom_components/recipe_kladde`.
3. Home Assistant neu starten.

**Deine Rezepte bleiben mit Absicht erhalten:** Der Ordner `/config/recipe_kladde` mit Datenbank, Bildern,
Eingang und Sicherungen bleibt stehen, damit die Rezepte eine Neuinstallation überstehen. Wer alles loswerden
will, löscht diesen Ordner nach dem Deinstallieren von Hand. To-do-Listen und Timer-Helfer, die in den
Einstellungen gewählt waren, gehören zu Home Assistant und bleiben unberührt.

## Die Handschrift: Kladde Hand

Die Handschrift, die Recipe Kladde mitbringt, ist eine echte: Es ist die Handschrift von Anna, der Frau des
Entwicklers, die sie dafür freigegeben hat. Entstanden ist sie zu Hause, ohne Onlinedienst:

1. Anna hat vier ausgedruckte Bögen mit 179 Kästchen von Hand ausgefüllt: jeden Kleinbuchstaben dreimal,
   Großbuchstaben zweimal, dazu Ziffern, Brüche und Satzzeichen.
2. Ein Skript hat die Scans anhand von vier Passmarken gerade gerückt und jedes Kästchen ausgeschnitten.
3. potrace hat die Umrisse nachgezeichnet, fontTools hat daraus die Schrift gebaut.
4. Die OpenType-Funktion `calt` wechselt zwischen den drei Fassungen eines Buchstabens, so sehen zwei „e“
   hintereinander nie gleich aus.
5. Einzelne Buchstaben hat Anna nachgeschrieben und vor der Freigabe eine Probeseite geprüft.

Die Schrift steht unter der [SIL Open Font License 1.1](custom_components/recipe_kladde/schrift/OFL.txt). Sie
enthält lateinische Buchstaben samt ä ö ü ß; fehlende Zeichen übernimmt Playwrite DE LA oder eine
Handschrift des Systems. Wer die eigene Handschrift nutzen möchte, legt eine `kladde-hand.woff2` nach
`/config/recipe_kladde/schrift/`; sie hat Vorrang vor der mitgelieferten. Die Seite lädt die Schrift nur für
angemeldete Benutzer.

## Datenschutz

Rezepte, Bilder und Einstellungen bleiben in deiner Home-Assistant-Instanz. Die Seite lädt nichts aus dem
Internet. Nur die wahlweise KI-Anbindung schickt die Fotos oder Texte, die du auswählst, an den eingestellten
KI-Dienst.

## Lizenz

[MIT](LICENSE). Die Handschrift Kladde Hand: [SIL Open Font License 1.1](custom_components/recipe_kladde/schrift/OFL.txt).
