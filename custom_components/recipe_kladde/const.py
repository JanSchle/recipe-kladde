"""Konstanten und Voreinstellungen des Kochbuchs (Recipe Kladde)."""

from __future__ import annotations

DOMAIN = "recipe_kladde"
VERSION = "1.2.0"

PANEL_URL = "recipe_kladde"
PANEL_ELEMENT = "recipe-kladde-panel"
STATIC_URL = "/recipe_kladde_static"

ORDNER = "recipe_kladde"
UNTERORDNER = ("eingang", "eingang/.uploads", "bilder", "schrift", "sicherung")
DATENBANK = "recipe_kladde.db"

SIGNAL_GEAENDERT = "recipe_kladde_geaendert"
SIGNAL_KUECHE = "recipe_kladde_kueche"
# Optionen der Integration (Einstellungen → Geräte & Dienste → Konfigurieren)
OPT_NUR_LESEN = "nur_lesen"
OPT_GERAETE = "geraete"
# Eigene Gerätevorlagen (von Hand oder per MCP), Schlüssel „eigen_…“
OPT_EIGENE_VORLAGEN = "eigene_vorlagen"
# KI-Anbindung in entry.data (enthält den API-Schlüssel): anbieter, url, modell, schluessel, nur_pq
DATA_KI = "ki"
# Ziele in HA: eine To-do-Liste als Einkaufsliste und ein Timer-Helfer für den Kochmodus (beide wahlweise)
OPT_EINKAUFSLISTE = "einkaufsliste"
OPT_TIMER = "timer"
# Notizen dieser Personen erscheinen in der Haupt-Handschrift, die anderer in der zweiten; leer = alle
OPT_HANDSCHRIFT = "handschrift"
# Haupt-Handschrift „Kladde Hand“: mitgeliefert im Ordner „schrift“ der Integration (eine echte Handschrift,
# SIL OFL 1.1, siehe schrift/OFL.txt). Eine eigene Schrift gleichen Namens im Datenordner (Unterordner „schrift“)
# hat Vorrang. Die Seite lädt sie angemeldet (fetchWithAuth → FontFace).
SCHRIFT_DATEI = "kladde-hand.woff2"
SCHRIFT_URL = "/api/recipe_kladde/schrift"
# Name in der Seitenleiste und Überschrift der Seite, in den Optionen frei wählbar
OPT_NAME = "name"
OPT_UEBERSCHRIFT = "ueberschrift"
STANDARD_NAME = "Kochbuch"


def standard_name(sprache: str | None) -> str:
    """Name in der Seitenleiste, wenn keiner eingestellt ist: Deutsch „Kochbuch“, sonst „Recipe Kladde“."""
    return STANDARD_NAME if (sprache or "").startswith("de") else "Recipe Kladde"

STATUS = ("eingang", "entwurf", "fertig", "papierkorb")
HERKUNFT = ("dialog", "claude", "signal", "ki")
BILDARTEN = ("gericht", "zeichnung", "schritt", "original")
HINWEISARTEN = ("unsicher", "ergänzt")
QUELLARTEN = ("Familie", "Webseite", "Buch", "eigenes", "unbekannt")

KATEGORIEN = ["Vorspeisen", "Hauptgerichte", "Beilagen", "Soßen", "Süßes", "Backen", "Getränke", "Grundrezepte"]
SCHWIERIGKEITEN = ["leicht", "mittel", "aufwendig"]
EINHEITEN = [
    "g", "kg", "ml", "l", "TL", "EL", "Prise", "Prisen", "Stück", "Packung",
    "Becher", "Bund", "Zehe", "Dose", "Tasse", "Scheibe", "Blatt",
]
# Einheiten für englische Installationen (Vorschläge im Formular und für die KI; Einheiten sind freier Text)
EINHEITEN_EN = [
    "g", "kg", "ml", "l", "tsp", "tbsp", "cup", "pinch", "pinches", "piece", "pack",
    "pot", "bunch", "clove", "can", "slice", "leaf", "oz", "lb",
]


def einheiten_fuer(sprache: str | None) -> list[str]:
    return EINHEITEN if str(sprache or "de").lower().startswith("de") else EINHEITEN_EN


def einstellungen(geraete: list[dict], sprache: str | None = None) -> dict:
    """Einstellungen, wie die Seite sie in recipe_kladde/status bekommt (Geräte aus den Optionen).

    Kategorien, Schwierigkeiten und Quellarten sind feste deutsche Schlüssel; die Seite übersetzt sie nur in der
    Anzeige. Einheiten sind Vorschläge in der Sprache der Installation."""
    return {
        "kategorien": KATEGORIEN,
        "geraete": geraete,
        "einheiten": einheiten_fuer(sprache),
        "schwierigkeiten": SCHWIERIGKEITEN,
        "quellarten": list(QUELLARTEN),
    }
