"""Prüfen und Bereinigen von Rezepten (gleich für Seite, Dienste und Claude).

Ein Rezept kommt als dict (Format: SCHNITTSTELLE.md). Unbekannte Felder werden verworfen, Texte
gekürzt, Zahlen umgewandelt. Fehler werfen RezeptFehler mit einer deutschen Meldung.
"""

from __future__ import annotations

import re
from typing import Any

from .const import BILDARTEN, HINWEISARTEN, KATEGORIEN, QUELLARTEN, SCHWIERIGKEITEN
from .geraete import finden


class RezeptFehler(ValueError):
    """Ungültiges Rezept, Meldung zum Anzeigen."""


def _text(wert: Any, feld: str, laenge: int = 500) -> str | None:
    if wert is None:
        return None
    if not isinstance(wert, (str, int, float)):
        raise RezeptFehler(f"{feld}: Text erwartet.")
    text = str(wert).strip()
    if not text:
        return None
    return text[:laenge]


def _zahl(wert: Any, feld: str) -> float | None:
    if wert is None or wert == "":
        return None
    if isinstance(wert, bool):
        raise RezeptFehler(f"{feld}: Zahl erwartet.")
    if isinstance(wert, (int, float)):
        zahl = float(wert)
    elif isinstance(wert, str):
        try:
            zahl = float(wert.strip().replace(",", "."))
        except ValueError as err:
            raise RezeptFehler(f"{feld}: „{wert}“ ist keine Zahl.") from err
    else:
        raise RezeptFehler(f"{feld}: Zahl erwartet.")
    if zahl < 0 or zahl > 1_000_000:
        raise RezeptFehler(f"{feld}: Zahl außerhalb des Bereichs.")
    return int(zahl) if zahl.is_integer() else round(zahl, 4)


def _ganz(wert: Any, feld: str) -> int | None:
    zahl = _zahl(wert, feld)
    return None if zahl is None else int(round(zahl))


def _liste(wert: Any, feld: str, maximal: int) -> list:
    if wert is None:
        return []
    if not isinstance(wert, list):
        raise RezeptFehler(f"{feld}: Liste erwartet.")
    if len(wert) > maximal:
        raise RezeptFehler(f"{feld}: höchstens {maximal} Einträge.")
    return wert


def _dict(wert: Any, feld: str) -> dict:
    if wert is None:
        return {}
    if not isinstance(wert, dict):
        raise RezeptFehler(f"{feld}: Objekt erwartet.")
    return wert


def _hinweis(wert: Any, feld: str) -> dict | None:
    if not wert:
        return None
    wert = _dict(wert, feld)
    art = _text(wert.get("art"), f"{feld}.art", 20)
    if art not in HINWEISARTEN:
        raise RezeptFehler(f"{feld}: Hinweis-Art muss „unsicher“ oder „ergänzt“ sein.")
    return {"art": art, "text": _text(wert.get("text"), f"{feld}.text", 300)}


def gespeicherte_geraete(rezept: dict | None) -> set[str]:
    """Gerätenamen, die schon in einem gespeicherten Rezept stehen (Geräteliste und Schritte).

    Sie bleiben beim Speichern gültig, auch wenn das Gerät inzwischen entfernt wurde.
    """
    namen: set[str] = set()
    if not isinstance(rezept, dict):
        return namen
    for name in rezept.get("geraete") or []:
        if isinstance(name, str) and name:
            namen.add(name)
    for s in rezept.get("schritte") or []:
        g = s.get("geraet") if isinstance(s, dict) else None
        if isinstance(g, dict) and isinstance(g.get("name"), str) and g["name"]:
            namen.add(g["name"])
    return namen


def _geraet_im_schritt(
    wert: Any, feld: str, geraete: list[dict], bekannt: set[str] | frozenset[str] = frozenset()
) -> dict | None:
    if not wert:
        return None
    wert = _dict(wert, feld)
    name = _text(wert.get("name"), f"{feld}.name", 60)
    if not name:
        return None
    vorlage = finden(geraete, name)
    if vorlage is None and name not in bekannt:
        raise RezeptFehler(f"{feld}: unbekanntes Gerät „{name}“.")
    ergebnis: dict[str, Any] = {"name": name}
    for schluessel in ("betriebsart", "ruehrelement", "aufsatz", "einsatz", "stufe", "zone"):
        ergebnis[schluessel] = _text(wert.get(schluessel), f"{feld}.{schluessel}", 80)
    for schluessel in ("temperatur_c", "ebene", "dauer_min", "dauer_bis_min", "kerntemperatur_c"):
        ergebnis[schluessel] = _zahl(wert.get(schluessel), f"{feld}.{schluessel}")
    ergebnis["vorheizen"] = bool(wert.get("vorheizen")) if wert.get("vorheizen") is not None else None

    # Ein entferntes Gerät, das schon im Rezept stand, hat keine Vorlage mehr: keine Pflichtfelder prüfen.
    art = vorlage["art"] if vorlage is not None else None
    if art in ("ofen", "dampf") and not ergebnis["betriebsart"]:
        raise RezeptFehler(f"{feld}: Beim {name} fehlt die Betriebsart (z. B. Ober-/Unterhitze).")
    if art == "kuechenmaschine" and not (ergebnis["ruehrelement"] or ergebnis["aufsatz"]):
        raise RezeptFehler(f"{feld}: Bei der {name} fehlt das Rührelement oder der Aufsatz.")
    return {k: v for k, v in ergebnis.items() if v is not None}


def zaehle_hinweise(rezept: dict) -> int:
    return sum(1 for z in rezept.get("zutaten", []) + rezept.get("schritte", []) if z.get("hinweis"))


def rezept_bereinigen(roh: Any, geraete: list[dict], bekannt: set[str] | frozenset[str] = frozenset()) -> dict:
    """Gibt ein bereinigtes Rezept zurück oder wirft RezeptFehler.

    geraete: die eingestellten Geräte. bekannt: Gerätenamen, die schon im gespeicherten Rezept stehen
    (siehe gespeicherte_geraete); sie werden auch angenommen, wenn das Gerät entfernt wurde.
    """
    if not isinstance(roh, dict):
        raise RezeptFehler("Rezept: Objekt erwartet.")
    titel = _text(roh.get("titel"), "Titel", 200)
    if not titel:
        raise RezeptFehler("Das Rezept braucht einen Titel.")

    kategorie = _text(roh.get("kategorie"), "Kategorie", 60)
    if kategorie and kategorie not in KATEGORIEN:
        raise RezeptFehler(f"Kategorie „{kategorie}“ gibt es nicht. Erlaubt: {', '.join(KATEGORIEN)}.")
    schwierigkeit = _text(roh.get("schwierigkeit"), "Schwierigkeit", 20)
    if schwierigkeit and schwierigkeit not in SCHWIERIGKEITEN:
        raise RezeptFehler(f"Schwierigkeit muss {', '.join(SCHWIERIGKEITEN)} sein.")

    portionen_roh = _dict(roh.get("portionen"), "Portionen")
    portionen = {
        "menge": _zahl(portionen_roh.get("menge"), "Portionen.menge"),
        "einheit": _text(portionen_roh.get("einheit"), "Portionen.einheit", 80),
    }
    zeiten_roh = _dict(roh.get("zeiten"), "Zeiten")
    zeiten = {
        k: _ganz(zeiten_roh.get(k), f"Zeiten.{k}")
        for k in ("vorbereiten_min", "garen_min", "garen_bis_min", "ruhen_min")
    }

    quelle_roh = _dict(roh.get("quelle"), "Quelle")
    quelle_art = _text(quelle_roh.get("art"), "Quelle.art", 30)
    if quelle_art and quelle_art not in QUELLARTEN:
        raise RezeptFehler(f"Quelle: Art muss {', '.join(QUELLARTEN)} sein.")
    url = _text(quelle_roh.get("url"), "Quelle.url", 500)
    if url and not re.match(r"^https?://", url):
        raise RezeptFehler("Quelle: Adresse muss mit http:// oder https:// beginnen.")
    quelle = {"art": quelle_art, "text": _text(quelle_roh.get("text"), "Quelle.text", 200), "url": url}
    if quelle_roh.get("datei"):
        quelle["datei"] = _text(quelle_roh.get("datei"), "Quelle.datei", 200)

    zutaten = []
    for i, z in enumerate(_liste(roh.get("zutaten"), "Zutaten", 200), start=1):
        z = _dict(z, f"Zutat {i}")
        name = _text(z.get("name"), f"Zutat {i}.name", 200)
        if not name:
            raise RezeptFehler(f"Zutat {i}: Name fehlt.")
        eintrag = {
            "gruppe": _text(z.get("gruppe"), f"Zutat {i}.gruppe", 100),
            "menge": _zahl(z.get("menge"), f"Zutat {i}.menge"),
            "menge_bis": _zahl(z.get("menge_bis"), f"Zutat {i}.menge_bis"),
            "einheit": _text(z.get("einheit"), f"Zutat {i}.einheit", 30),
            "name": name,
            "notiz": _text(z.get("notiz"), f"Zutat {i}.notiz", 200),
            "hinweis": _hinweis(z.get("hinweis"), f"Zutat {i}.hinweis"),
        }
        zutaten.append({k: v for k, v in eintrag.items() if v is not None})

    schritte = []
    for i, s in enumerate(_liste(roh.get("schritte"), "Schritte", 100), start=1):
        s = _dict(s, f"Schritt {i}")
        text = _text(s.get("text"), f"Schritt {i}.text", 3000)
        if not text:
            raise RezeptFehler(f"Schritt {i}: Text fehlt.")
        eintrag = {
            "nr": i,
            "text": text,
            "geraet": _geraet_im_schritt(s.get("geraet"), f"Schritt {i}", geraete, bekannt),
            "hinweis": _hinweis(s.get("hinweis"), f"Schritt {i}.hinweis"),
        }
        schritte.append({k: v for k, v in eintrag.items() if v is not None})

    im_rezept: list[str] = []
    for name in _liste(roh.get("geraete"), "Geräte", 10):
        name = _text(name, "Gerät", 60)
        if name and finden(geraete, name) is None and name not in bekannt:
            raise RezeptFehler(f"Unbekanntes Gerät „{name}“.")
        if name and name not in im_rezept:
            im_rezept.append(name)
    for s in schritte:
        name = s.get("geraet", {}).get("name")
        if name and name not in im_rezept:
            im_rezept.append(name)

    notizen = []
    for i, n in enumerate(_liste(roh.get("notizen"), "Notizen", 50), start=1):
        n = _dict(n, f"Notiz {i}")
        text = _text(n.get("text"), f"Notiz {i}.text", 1000)
        if not text:
            continue
        notizen.append({
            "person": _text(n.get("person"), f"Notiz {i}.person", 60) or "unbekannt",
            "text": text,
            "datum": _text(n.get("datum"), f"Notiz {i}.datum", 30),
        })

    schlagworte = []
    for w in _liste(roh.get("schlagworte"), "Schlagworte", 20):
        w = _text(w, "Schlagwort", 40)
        if w and w not in schlagworte:
            schlagworte.append(w)

    return {
        "titel": titel,
        "untertitel": _text(roh.get("untertitel"), "Untertitel", 200),
        "beschreibung": _text(roh.get("beschreibung"), "Beschreibung", 3000),
        "kategorie": kategorie,
        "geraete": im_rezept,
        "schlagworte": schlagworte,
        "portionen": portionen,
        "zeiten": zeiten,
        "schwierigkeit": schwierigkeit,
        "quelle": quelle,
        "zutaten": zutaten,
        "schritte": schritte,
        "notizen": notizen,
    }


def bildart_pruefen(art: Any) -> str:
    if art not in BILDARTEN:
        raise RezeptFehler(f"Bildart muss {', '.join(BILDARTEN)} sein.")
    return art


def volltext(rezept: dict) -> str:
    """Text für die Volltextsuche."""
    teile = [rezept.get("untertitel") or "", rezept.get("beschreibung") or "", rezept.get("kategorie") or ""]
    teile += rezept.get("schlagworte", []) + rezept.get("geraete", [])
    teile += [f"{z.get('name', '')} {z.get('notiz') or ''}" for z in rezept.get("zutaten", [])]
    teile += [s.get("text", "") for s in rezept.get("schritte", [])]
    for s in rezept.get("schritte", []):
        g = s.get("geraet") or {}
        teile += [g.get(k) or "" for k in ("name", "betriebsart", "ruehrelement", "aufsatz", "einsatz")]
    teile += [n.get("text", "") for n in rezept.get("notizen", [])]
    return "\n".join(t for t in teile if t)
