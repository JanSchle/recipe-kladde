"""Stufe 2 „Küche“: Einkaufsliste (Mengen nach Portionen) und Zustand der Küche (Kochmodus, Timer).

Die Mengenrechnung ist reines Python ohne HA, damit sie sich lokal prüfen lässt (tools/kochbuch/test_kueche.py).
"""

from __future__ import annotations

import math
from datetime import datetime
from fractions import Fraction
from typing import Any

# Was ohnehin im Haus ist: steht auf der Liste zur Auswahl, ist aber nicht vorausgewählt.
BASISZUTATEN = {"wasser", "salz", "pfeffer", "schwarzer pfeffer", "zucker", "öl", "olivenöl", "rapsöl", "speiseöl"}
BASISGRUPPEN = {"aus der küche", "basiszutaten"}

_STUECKIG = {"", "Stück", "Zehe", "Dose", "Packung", "Becher", "Bund", "Blatt", "Scheibe", "Tasse"}
_LOEFFEL = {"TL", "EL", "Prise", "Prisen"}
_MEHRZAHL = {"Zehe": "Zehen", "Prise": "Prisen", "Dose": "Dosen", "Packung": "Packungen", "Scheibe": "Scheiben",
             "Tasse": "Tassen", "Stück": "Stück", "Blatt": "Blätter", "Becher": "Becher", "Bund": "Bund"}
_BRUECHE = {Fraction(1, 4): "¼", Fraction(1, 2): "½", Fraction(3, 4): "¾"}


def _runden(wert: float, einheit: str) -> float:
    """Rundet eine umgerechnete Menge so, wie man in der Küche abmisst."""
    if einheit in ("g", "ml"):
        if wert >= 50:
            return round(wert / 5) * 5
        if wert >= 10:
            return round(wert)
        return round(wert, 1)
    if einheit in ("kg", "l"):
        return round(wert * 20) / 20  # 50 g bzw. 50 ml
    if einheit in _LOEFFEL:
        return max(0.25, round(wert * 4) / 4)
    if einheit in _STUECKIG:
        # Gezähltes ganz (2½ Wacholderbeeren gibt es nicht); nur unter 1 bleibt ½, etwa „½ Zwiebel“.
        if wert < 0.75:
            return 0.5
        return float(math.floor(wert + 0.5))
    return round(wert, 2)


def zahl_text(wert: float) -> str:
    """1.5 → „1½“, 0.25 → „¼“, 2.5 (kg) → „2½“, 562.0 → „562“, 0.35 → „0,35“."""
    if wert == int(wert):
        return str(int(wert))
    bruch = Fraction(wert).limit_denominator(4)
    ganz, rest = divmod(bruch, 1)
    if abs(float(bruch) - wert) < 1e-9 and rest in _BRUECHE:
        return (str(int(ganz)) if ganz else "") + _BRUECHE[rest]
    return f"{wert:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def menge_text(menge: float | None, menge_bis: float | None, einheit: str, faktor: float) -> str:
    if menge is None:
        return ""
    von = _runden(menge * faktor, einheit)
    text = zahl_text(von)
    groesste = von
    if menge_bis is not None:
        bis = _runden(menge_bis * faktor, einheit)
        if bis != von:
            text += "–" + zahl_text(bis)
            groesste = bis
    if groesste > 1 and einheit in _MEHRZAHL:
        einheit = _MEHRZAHL[einheit]
    return f"{text} {einheit}".strip()


def faktor(rezept: dict, portionen: float | None) -> float:
    basis = (rezept.get("portionen") or {}).get("menge")
    if not portionen or not basis:
        return 1.0
    return float(portionen) / float(basis)


def einkaufsposten(rezept: dict, portionen: float | None = None) -> list[dict[str, Any]]:
    """Ein Posten je Zutat, mit Text für die Liste und ob er vorausgewählt ist."""
    f = faktor(rezept, portionen)
    posten = []
    for i, z in enumerate(rezept.get("zutaten") or []):
        name = z.get("name", "")
        menge = menge_text(z.get("menge"), z.get("menge_bis"), z.get("einheit") or "", f)
        basis = (z.get("gruppe") or "").strip().lower() in BASISGRUPPEN or name.strip().lower() in BASISZUTATEN
        posten.append({
            "index": i,
            "gruppe": z.get("gruppe"),
            "menge": menge,
            "name": name,
            "text": f"{menge} {name}".strip(),
            "vorausgewaehlt": bool(menge) and not basis,
            "grund": "im Haus" if basis else ("ohne Menge" if not menge else None),
        })
    return posten


def listentext(posten: dict, titel: str) -> str:
    return f"{posten['text']} ({titel})"


class Kueche:
    """Was gerade in der Küche passiert: zuletzt im Kochmodus geöffnetes Rezept und der laufende Timer."""

    def __init__(self) -> None:
        self.rezept_id: int | None = None
        self.titel: str | None = None
        self.schritt: int | None = None
        self.schritte: int | None = None
        self.seit: datetime | None = None
        self.timer_bezeichnung: str | None = None

    def oeffnen(self, rezept_id: int, titel: str, schritt: int | None, schritte: int, jetzt: datetime) -> None:
        if self.rezept_id != rezept_id:
            self.seit = jetzt
            self.timer_bezeichnung = None
        self.rezept_id, self.titel, self.schritt, self.schritte = rezept_id, titel, schritt, schritte

    def leeren(self) -> None:
        self.__init__()

    def attribute(self) -> dict[str, Any]:
        return {
            "rezept_id": self.rezept_id,
            "link": f"/recipe_kladde/rezept/{self.rezept_id}" if self.rezept_id else None,
            "kochmodus": f"/recipe_kladde/kochen/{self.rezept_id}" if self.rezept_id else None,
            "schritt": self.schritt,
            "schritte": self.schritte,
            "seit": self.seit.isoformat() if self.seit else None,
            "timer_bezeichnung": self.timer_bezeichnung,
        }
