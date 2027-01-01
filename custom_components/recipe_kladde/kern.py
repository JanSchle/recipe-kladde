"""Gemeinsame Abläufe für Seite (Websocket) und Dienste: Rechte, Speichern, Bilder, Adressen."""

from __future__ import annotations

import json
import logging
import shutil
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from homeassistant.auth.models import User
from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util
from homeassistant.helpers.dispatcher import async_dispatcher_send

from . import bilder, geraete, kueche
from .const import (
    BILDARTEN, OPT_EINKAUFSLISTE, OPT_HANDSCHRIFT, OPT_TIMER, SIGNAL_GEAENDERT, SIGNAL_KUECHE, STATUS,
)
from . import ki as ki_modul
from .db import Datenbank, jetzt
from .http import schrift_pfad
from .pruefen import RezeptFehler, bildart_pruefen, gespeicherte_geraete, rezept_bereinigen

_LOGGER = logging.getLogger(__name__)

GUELTIG = timedelta(hours=1)


class Kochbuch:
    """Alles, was Seite und Dienste brauchen."""

    def __init__(self, hass: HomeAssistant, basis: Path, db: Datenbank, nur_lesen: list[str]) -> None:
        self.hass = hass
        self.basis = basis
        self.db = db
        self.nur_lesen = set(nur_lesen)
        self.kueche = kueche.Kueche()
        self.optionen: dict = {}
        self.ki: dict = {}
        self.entry = None  # ConfigEntry, für Dienste, die Optionen ändern

    # ------------------------------------------------------------------ Einstellungen aus den Optionen

    def geraete(self) -> list[dict]:
        """Die eingestellten Küchengeräte: je Gerät ein Unter-Eintrag „geraet“ des Kochbuch-Eintrags."""
        if self.entry is None:
            return geraete.geraete_bauen(None, sprache=self.hass.config.language)
        return geraete.geraete_aus_eintraegen([(s.subentry_id, dict(s.data)) for s in self._geraete_subentries()])

    @property
    def ki_anbieter(self) -> str:
        return self.ki.get("anbieter") or "keine"

    def ki_info(self) -> dict:
        """Was Seite und Dienste über die KI wissen dürfen (ohne Schlüssel)."""
        return {"anbieter": self.ki_anbieter, "im_haus": self.ki_anbieter in ("anthropic", "openai"),
                "modell": self.ki.get("modell") or ki_modul.STANDARD_MODELL.get(self.ki_anbieter)}

    # ------------------------------------------------------------------ Küchengeräte als Unter-Einträge (auch per MCP)

    def _geraete_subentries(self) -> list:
        if self.entry is None:
            return []
        return [s for s in self.entry.subentries.values() if s.subentry_type == geraete.SUBENTRY_TYP]

    def _subentry_finden(self, name_oder_id: str):
        for s in self._geraete_subentries():
            if s.subentry_id == name_oder_id or s.title.casefold() == name_oder_id.casefold():
                return s
        return None

    def _subentry_anlegen(self, daten: dict, titel: str) -> str:
        from types import MappingProxyType  # noqa: PLC0415

        from homeassistant.config_entries import ConfigSubentry  # noqa: PLC0415

        if self.entry is None:
            raise RezeptFehler("Das Kochbuch ist nicht eingerichtet.")
        if self._subentry_finden(titel) is not None:
            raise RezeptFehler(f"Ein Gerät „{titel}“ ist schon eingestellt.")
        sub = ConfigSubentry(data=MappingProxyType(daten), subentry_type=geraete.SUBENTRY_TYP, title=titel,
                             unique_id=titel.casefold())
        self.hass.config_entries.async_add_subentry(self.entry, sub)
        return sub.subentry_id

    def geraet_hinzufuegen(self, roh: dict, user: User | None) -> dict:
        """Ein Gerät aus dem Katalog einstellen (vorlage, name?, ebenen?, ruehrelemente?, aufsaetze?)."""
        if not self.darf_bearbeiten(user):
            raise RezeptFehler("Du darfst hier nur lesen.")
        sprache = geraete.sprache_von(self.hass.config.language)
        vorlage = geraete.vorlagen_fuer(sprache).get(roh.get("vorlage", ""))
        if vorlage is None:
            raise RezeptFehler(f"Die Vorlage „{roh.get('vorlage')}“ gibt es nicht (siehe geraete_katalog).")
        name = str(roh.get("name") or vorlage["name"]).strip()[:60]
        daten: dict[str, Any] = {"vorlage": roh["vorlage"], "name": name, "sprache": sprache}
        if vorlage["art"] in ("ofen", "dampf"):
            daten["ebenen"] = int(roh.get("ebenen") or vorlage.get("ebenen") or 4)
        if vorlage["art"] == "kuechenmaschine":
            daten["ruehrelemente"] = [r for r in roh.get("ruehrelemente", vorlage["ruehrelemente"]) if r in vorlage["ruehrelemente"]]
            namen = [a["name"] for a in vorlage["aufsaetze"]]
            daten["aufsaetze"] = [a for a in roh.get("aufsaetze", namen) if a in namen]
        return {"id": self._subentry_anlegen(daten, name), "name": name}

    def vorlage_speichern(self, roh: dict, user: User | None) -> dict:
        """Eigenes Gerät (Vorlage von Hand oder per MCP) anlegen oder, bei gleichem Namen, ersetzen."""
        if not self.darf_bearbeiten(user):
            raise RezeptFehler("Du darfst hier nur lesen.")
        try:
            vorlage = geraete.vorlage_pruefen(roh)
        except geraete.VorlagenFehler as err:
            raise RezeptFehler(str(err)) from err
        daten = {"vorlage": geraete.EIGEN, "name": vorlage["name"], "geraet": vorlage}
        if vorlage["art"] in ("ofen", "dampf"):
            daten["ebenen"] = vorlage["ebenen"]
        vorhanden = self._subentry_finden(vorlage["name"])
        if vorhanden is not None:
            if vorhanden.data.get("vorlage") != geraete.EIGEN:
                raise RezeptFehler(f"„{vorlage['name']}“ ist ein Gerät aus dem Katalog; bitte anderen Namen wählen.")
            self.hass.config_entries.async_update_subentry(self.entry, vorhanden, data=daten)
            return {"id": vorhanden.subentry_id, "name": vorlage["name"], "ersetzt": True}
        return {"id": self._subentry_anlegen(daten, vorlage["name"]), "name": vorlage["name"], "ersetzt": False}

    def geraet_entfernen(self, name_oder_id: str, user: User | None) -> dict:
        if not self.darf_bearbeiten(user):
            raise RezeptFehler("Du darfst hier nur lesen.")
        sub = self._subentry_finden(name_oder_id)
        if sub is None:
            raise RezeptFehler(f"Ein Gerät „{name_oder_id}“ ist nicht eingestellt.")
        self.hass.config_entries.async_remove_subentry(self.entry, sub.subentry_id)
        return {"entfernt": sub.title}

    def katalog(self) -> dict:
        return {
            "vorlagen": [{"schluessel": k, "titel": v.get("titel", k), "art": v["art"]} for k, v in geraete.vorlagen_fuer(self.hass.config.language).items()],
            "eingestellt": self.geraete(),
        }

    # ------------------------------------------------------------------ KI im Haus (Claude-API, OpenAI-kompatibel)

    def _rezept_pruefen(self, roh: dict) -> None:
        rezept_bereinigen(roh, self.geraete())

    async def ki_auslesen(self, rezept_id: int, user: User | None) -> int:
        """Liest die Fotos/PDFs eines Rezepts (meist aus dem Eingang) mit der KI und macht daraus einen Entwurf."""
        if not self.darf_bearbeiten(user):
            raise RezeptFehler("Du darfst hier nur lesen.")
        roh = await self.hass.async_add_executor_job(self.db.rezept, rezept_id)
        if roh is None:
            raise RezeptFehler(f"Rezept {rezept_id} gibt es nicht.")

        def _lesen() -> list[tuple[str, bytes]]:
            dateien = []
            for b in roh.get("_bilder", []):
                if b["art"] in ("original", "gericht", "schritt") and b["typ"] in (
                    "image/jpeg", "image/png", "image/webp", "application/pdf"
                ):
                    dateien.append((b["typ"], (self.basis / b["datei_gross"]).read_bytes()))
            return dateien

        dateien = await self.hass.async_add_executor_job(_lesen)
        text = None
        if not dateien:
            text = json.dumps({k: roh.get(k) for k in ("titel", "beschreibung", "zutaten", "schritte")}, ensure_ascii=False)
        try:
            rezept = await ki_modul.rezept_lesen(self.hass, self.ki, self.geraete(), dateien=dateien, text=text,
                                                 pruefen=self._rezept_pruefen)
        except ki_modul.KiFehler as err:
            raise RezeptFehler(str(err)) from err
        await self.speichern(rezept, user, rezept_id=rezept_id, status="entwurf")
        return rezept_id

    async def ki_aus_text(self, text: str, user: User | None) -> int:
        """Macht aus eingefügtem Rezepttext (z. B. von einer Webseite kopiert) einen Entwurf."""
        if not self.darf_bearbeiten(user):
            raise RezeptFehler("Du darfst hier nur lesen.")
        if not (text or "").strip():
            raise RezeptFehler("Es fehlt der Rezepttext.")
        try:
            rezept = await ki_modul.rezept_lesen(self.hass, self.ki, self.geraete(), text=text,
                                                 pruefen=self._rezept_pruefen)
        except ki_modul.KiFehler as err:
            raise RezeptFehler(str(err)) from err
        return await self.speichern(rezept, user, status="entwurf", herkunft="ki")

    @property
    def einkaufsliste_ziel(self) -> str | None:
        return self.optionen.get(OPT_EINKAUFSLISTE) or None

    @property
    def timer_ziel(self) -> str | None:
        return self.optionen.get(OPT_TIMER) or None

    @property
    def handschrift(self) -> list[str]:
        return list(self.optionen.get(OPT_HANDSCHRIFT) or [])

    # ------------------------------------------------------------------ Rechte

    def darf_bearbeiten(self, user: User | None) -> bool:
        if user is None:  # Automation oder Skript ohne Benutzer
            return True
        if user.system_generated or not user.is_active:
            return False
        return user.id not in self.nur_lesen

    @staticmethod
    def darf_loeschen(user: User | None) -> bool:
        return bool(user and user.is_admin)

    @staticmethod
    def person(user: User | None) -> str:
        if user is None:
            return "Automation"
        name = user.name or "unbekannt"
        return "Claude" if name == "HA-MCP" else name

    def geaendert(self) -> None:
        async_dispatcher_send(self.hass, SIGNAL_GEAENDERT)

    # ------------------------------------------------------------------ Adressen

    def bild_url(self, bild_id: int, groesse: str, refresh_token_id: str | None) -> str:
        return async_sign_path(
            self.hass, f"/api/recipe_kladde/bild/{bild_id}/{groesse}", GUELTIG, refresh_token_id=refresh_token_id
        )

    def bild_ausgabe(self, b: dict, refresh_token_id: str | None, signieren: bool = True) -> dict:
        ausgabe = {
            "id": b["id"], "art": b["art"], "typ": b["typ"], "breite": b["breite"], "hoehe": b["hoehe"],
        }
        if signieren:
            ausgabe["url_gross"] = self.bild_url(b["id"], "gross", refresh_token_id)
            ausgabe["url_klein"] = (
                self.bild_url(b["id"], "klein", refresh_token_id) if b["datei_klein"] or b["typ"] == "image/svg+xml"
                else None
            )
        else:
            ausgabe["datei"] = b["datei_gross"]
        return ausgabe

    def rezept_ausgabe(self, r: dict, refresh_token_id: str | None, signieren: bool = True) -> dict:
        r = dict(r)
        r["bilder"] = [self.bild_ausgabe(b, refresh_token_id, signieren) for b in r.pop("_bilder", [])]
        r["link"] = f"/recipe_kladde/rezept/{r['id']}"
        return r

    def kurz_ausgabe(self, k: dict, refresh_token_id: str | None) -> dict:
        k = dict(k)
        b = k.pop("_bild", None)
        k["bild"] = None
        if b:
            klein = "klein" if b["datei_klein"] else "gross"
            k["bild"] = {"art": b["art"], "url_klein": self.bild_url(b["id"], klein, refresh_token_id)}
        return k

    # ------------------------------------------------------------------ Lesen

    async def rezept(self, rezept_id: int) -> dict:
        r = await self.hass.async_add_executor_job(self.db.rezept, rezept_id)
        if r is None:
            raise RezeptFehler(f"Rezept {rezept_id} gibt es nicht.")
        return r

    async def liste(self, status: list[str] | None, text: str | None) -> list[dict]:
        status = [s for s in (status or ["fertig", "entwurf"]) if s in STATUS] or ["fertig", "entwurf"]
        return await self.hass.async_add_executor_job(self.db.liste, status, text)

    # ------------------------------------------------------------------ Schreiben

    async def speichern(
        self,
        rezept_roh: Any,
        user: User | None,
        *,
        rezept_id: int | None = None,
        status: str | None = None,
        herkunft: str = "dialog",
        uploads: list[dict] | None = None,
        eingang_dateien: list[dict] | None = None,
        bilder_entfernen: list[int] | None = None,
    ) -> int:
        if not self.darf_bearbeiten(user):
            raise RezeptFehler("Du darfst hier nur lesen.")
        bekannt: set[str] = set()
        if rezept_id is not None:
            gespeichert = await self.hass.async_add_executor_job(self.db.rezept, rezept_id)
            if gespeichert is None:
                raise RezeptFehler(f"Rezept {rezept_id} gibt es nicht.")
            bekannt = gespeicherte_geraete(gespeichert)
        rezept = rezept_bereinigen(rezept_roh, self.geraete(), bekannt)
        if status is not None and status not in STATUS:
            raise RezeptFehler(f"Status muss {', '.join(STATUS)} sein.")
        person = self.person(user)

        # Bilder zuerst prüfen und verarbeiten, damit ein Fehler nichts halb speichert.
        neue: list[tuple[str, bilder.Verarbeitet | Path, Path | None]] = []
        for u in uploads or []:
            art = bildart_pruefen(u.get("art", "gericht"))
            gross, klein = await self.hass.async_add_executor_job(
                bilder.upload_dateien, self.basis, str(u.get("upload_id", ""))
            )
            if gross is None:
                raise RezeptFehler("Ein hochgeladenes Bild ist nicht mehr da (älter als 24 Stunden?). Bitte neu hochladen.")
            neue.append((art, gross, klein))
        for e in eingang_dateien or []:
            art = bildart_pruefen(e.get("art", "gericht"))
            datei = str(e.get("datei", ""))
            try:
                roh = await self.hass.async_add_executor_job(bilder.eingang_lesen, self.basis, datei)
                v = await self.hass.async_add_executor_job(bilder.verarbeiten, roh, True)
            except bilder.BildFehler as err:
                raise RezeptFehler(str(err)) from err
            if v.typ == "image/svg+xml" and art != "zeichnung":
                raise RezeptFehler(f"„{datei}“ ist eine Zeichnung (SVG): Bildart muss „zeichnung“ sein.")
            neue.append((art, v, None))

        if rezept_id is None:
            rezept_id = await self.hass.async_add_executor_job(
                self.db.anlegen, rezept, status or "fertig", herkunft, person
            )
        else:
            try:
                await self.hass.async_add_executor_job(self.db.aendern, rezept_id, rezept, status, person)
            except KeyError as err:
                raise RezeptFehler(f"Rezept {rezept_id} gibt es nicht.") from err

        for bild_id in bilder_entfernen or []:
            dateien = await self.hass.async_add_executor_job(self.db.bild_entfernen, rezept_id, int(bild_id))
            await self.hass.async_add_executor_job(bilder.entfernen, self.basis, dateien)

        for art, quelle, klein in neue:
            await self._bild_speichern(rezept_id, art, quelle, klein)

        for e in eingang_dateien or []:
            await self.hass.async_add_executor_job(bilder.eingang_entfernen, self.basis, str(e["datei"]))

        self.geaendert()
        return rezept_id

    async def _bild_speichern(self, rezept_id: int, art: str, quelle: bilder.Verarbeitet | Path,
                              klein: Path | None) -> int:
        def _ausfuehren() -> tuple[str, str | None, str, int | None, int | None]:
            if isinstance(quelle, Path):  # Upload der Seite, schon verarbeitet
                roh = quelle.read_bytes()
                endung = quelle.suffix
                typ = {"jpg": "image/jpeg", "pdf": "application/pdf"}.get(endung.lstrip("."), "image/jpeg")
                v = bilder.Verarbeitet(typ, roh, klein.read_bytes() if klein else None, None, None, endung)
                if typ == "image/jpeg":
                    from PIL import Image
                    import io
                    with Image.open(io.BytesIO(roh)) as b:
                        v.breite, v.hoehe = b.size
                quelle.unlink(missing_ok=True)
                if klein:
                    klein.unlink(missing_ok=True)
            else:
                v = quelle
            gross_rel, klein_rel = bilder.ablegen(self.basis, rezept_id, v)
            return gross_rel, klein_rel, v.typ, v.breite, v.hoehe

        gross_rel, klein_rel, typ, breite, hoehe = await self.hass.async_add_executor_job(_ausfuehren)
        return await self.hass.async_add_executor_job(
            self.db.bild_hinzufuegen, rezept_id, art, typ, gross_rel, klein_rel, breite, hoehe
        )

    async def foto_ablegen(self, user: User | None, titel: str | None, herkunft: str, *,
                           uploads: list[str] | None = None, eingang_dateien: list[str] | None = None) -> int:
        if not (uploads or eingang_dateien):
            raise RezeptFehler("Es fehlt mindestens ein Foto.")
        heute = date.today().strftime("%d.%m.%Y")
        rezept = {"titel": titel or f"Foto vom {heute}"}
        return await self.speichern(
            rezept, user, status="eingang", herkunft=herkunft,
            uploads=[{"upload_id": u, "art": "original"} for u in uploads or []],
            eingang_dateien=[{"datei": d, "art": "original"} for d in eingang_dateien or []],
        )

    async def status_setzen(self, rezept_id: int, status: str, user: User | None) -> None:
        if not self.darf_bearbeiten(user):
            raise RezeptFehler("Du darfst hier nur lesen.")
        try:
            await self.hass.async_add_executor_job(self.db.status_setzen, rezept_id, status, self.person(user))
        except KeyError as err:
            raise RezeptFehler(f"Rezept {rezept_id} gibt es nicht.") from err
        self.geaendert()

    async def geraet_umbenennen(self, alt: str, neu: str, user: User | None, probe: bool = False) -> dict:
        """Ersetzt ein Gerät in allen Rezepten (Schritte und Geräteliste) durch ein eingestelltes anderes.

        Jedes geänderte Rezept läuft durch die normale Prüfung; mit probe=True wird nur gezählt.
        """
        if not self.darf_bearbeiten(user):
            raise RezeptFehler("Du darfst hier nur lesen.")
        if alt == neu:
            raise RezeptFehler("Alter und neuer Name sind gleich.")
        if geraete.finden(self.geraete(), neu) is None:
            raise RezeptFehler(f"Das Gerät „{neu}“ ist nicht eingestellt (Einstellungen → Küchengeräte).")
        betroffen: list[dict] = []
        eingestellt = self.geraete()
        for r in await self.hass.async_add_executor_job(self.db.alle_daten):
            bekannt = gespeicherte_geraete(r)
            treffer = False
            for s in r.get("schritte") or []:
                g = s.get("geraet")
                if isinstance(g, dict) and g.get("name") == alt:
                    g["name"] = neu
                    treffer = True
            if alt in (r.get("geraete") or []):
                liste = [neu if x == alt else x for x in r["geraete"]]
                r["geraete"] = list(dict.fromkeys(liste))
                treffer = True
            if treffer:
                # Vorab prüfen, damit ein fehlerhaftes Rezept nicht mitten in der Schleife abbricht
                # und die übrigen Rezepte den alten Namen behalten.
                try:
                    rezept_bereinigen(r, eingestellt, bekannt)
                except RezeptFehler as err:
                    raise RezeptFehler(f"„{r.get('titel')}“ (Rezept {r['id']}): {err}") from err
                betroffen.append(r)
        if not probe:
            for r in betroffen:
                await self.speichern(r, user, rezept_id=r["id"])
        return {"alt": alt, "neu": neu, "probe": probe, "anzahl": len(betroffen),
                "rezepte": [{"id": r["id"], "titel": r.get("titel")} for r in betroffen]}

    async def hinweise_bestaetigen(self, rezept_id: int, user: User | None) -> None:
        r = await self.rezept(rezept_id)
        for eintrag in r.get("zutaten", []) + r.get("schritte", []):
            eintrag.pop("hinweis", None)
        await self.speichern(r, user, rezept_id=rezept_id)

    async def endgueltig_loeschen(self, rezept_id: int, user: User | None) -> None:
        if not self.darf_loeschen(user):
            raise RezeptFehler("Endgültig löschen dürfen nur Admins.")
        r = await self.rezept(rezept_id)
        if r["status"] != "papierkorb":
            raise RezeptFehler("Endgültig löschen geht nur aus dem Papierkorb.")
        dateien = await self.hass.async_add_executor_job(self.db.loeschen, rezept_id)
        await self.hass.async_add_executor_job(bilder.entfernen, self.basis, dateien)
        self.geaendert()

    async def gekocht(self, rezept_id: int, user: User | None, bewertung: int | None) -> dict:
        if bewertung is not None and not 1 <= int(bewertung) <= 5:
            raise RezeptFehler("Bewertung von 1 bis 5.")
        try:
            return await self.hass.async_add_executor_job(
                self.db.gekocht, rezept_id, self.person(user), bewertung
            )
        except KeyError as err:
            raise RezeptFehler(f"Rezept {rezept_id} gibt es nicht.") from err

    # ------------------------------------------------------------------ Küche (Stufe 2)
    # Einkaufsliste, Kochmodus und Timer dürfen alle, auch Nur-Lese-Konten (z. B. ein Wandtablet).

    async def einkaufsliste(
        self, rezept_id: int, portionen: float | None, auswahl: list[int] | None, vorschau: bool,
        ziel: str | None, context: Context | None,
    ) -> dict:
        r = await self.rezept(rezept_id)
        posten = kueche.einkaufsposten(r, portionen)
        ziel = ziel or self.einkaufsliste_ziel
        basis = (r.get("portionen") or {})
        antwort = {"ziel": ziel, "portionen": portionen or basis.get("menge"), "einheit": basis.get("einheit")}
        if vorschau:
            ziele = sorted(s.entity_id for s in self.hass.states.async_all("todo"))
            return {**antwort, "posten": posten, "ziele": ziele}
        if not ziel:
            raise RezeptFehler("Keine Einkaufsliste gewählt (Einstellungen der Integration oder Liste im Dialog).")
        if not ziel.startswith("todo.") or self.hass.states.get(ziel) is None:
            raise RezeptFehler(f"Die Liste {ziel} gibt es in Home Assistant nicht.")
        gewaehlt = [p for p in posten if (p["index"] in auswahl if auswahl is not None else p["vorausgewaehlt"])]
        texte = [kueche.listentext(p, r.get("titel") or "Rezept") for p in gewaehlt]
        try:
            for text in texte:
                await self.hass.services.async_call(
                    "todo", "add_item", {"item": text}, target={"entity_id": ziel}, blocking=True, context=context
                )
        except HomeAssistantError as err:
            raise RezeptFehler(f"Einkaufsliste: {err}") from err
        return {**antwort, "hinzugefuegt": len(texte), "texte": texte}

    async def kochmodus(self, rezept_id: int, schritt: int | None) -> dict:
        r = await self.rezept(rezept_id)
        self.kueche.oeffnen(rezept_id, r.get("titel") or "Rezept", schritt, len(r.get("schritte") or []), dt_util.now())
        async_dispatcher_send(self.hass, SIGNAL_KUECHE)
        return self.kueche.attribute()

    async def timer(self, aktion: str, rezept_id: int | None, schritt: int | None, minuten: float | None,
                    context: Context | None) -> dict:
        timer = self.timer_ziel
        if not timer:
            raise RezeptFehler("Kein Timer eingestellt (Einstellungen der Integration → Küche).")
        if self.hass.states.get(timer) is None:
            raise RezeptFehler(f"Den Timer-Helfer {timer} gibt es in Home Assistant nicht.")
        try:
            if aktion == "start":
                if not minuten or minuten <= 0 or minuten > 24 * 60:
                    raise RezeptFehler("Timer: Dauer in Minuten von 1 bis 1440.")
                sekunden = int(round(float(minuten) * 60))
                dauer = f"{sekunden // 3600:02d}:{sekunden % 3600 // 60:02d}:{sekunden % 60:02d}"
                await self.hass.services.async_call(
                    "timer", "start", {"duration": dauer}, target={"entity_id": timer}, blocking=True, context=context
                )
                if rezept_id is not None:
                    r = await self.rezept(rezept_id)
                    self.kueche.oeffnen(rezept_id, r.get("titel") or "Rezept", schritt,
                                        len(r.get("schritte") or []), dt_util.now())
                    self.kueche.timer_bezeichnung = (
                        f"{r.get('titel') or 'Rezept'} · Schritt {schritt}" if schritt else r.get("titel") or "Rezept"
                    )
            else:
                await self.hass.services.async_call(
                    "timer", "cancel", {}, target={"entity_id": timer}, blocking=True, context=context
                )
                self.kueche.timer_bezeichnung = None
        except HomeAssistantError as err:
            raise RezeptFehler(f"Timer: {err}") from err
        async_dispatcher_send(self.hass, SIGNAL_KUECHE)
        return {"timer": timer, **self.kueche.attribute()}

    def kueche_leeren(self) -> None:
        self.kueche.leeren()
        async_dispatcher_send(self.hass, SIGNAL_KUECHE)

    # ------------------------------------------------------------------ Sicherung, Export

    async def sicherung(self) -> str:
        heute = date.today().isoformat()
        ziel = self.basis / "sicherung" / f"recipe_kladde-{heute}.db"
        await self.hass.async_add_executor_job(self.db.sicherung, ziel)

        def _alte_loeschen() -> None:
            dateien = sorted((self.basis / "sicherung").glob("recipe_kladde-*.db"))
            for alt in dateien[:-7]:
                alt.unlink()
        await self.hass.async_add_executor_job(_alte_loeschen)
        return str(ziel)

    async def export(self) -> str:
        daten = await self.hass.async_add_executor_job(self.db.alle_daten)
        ausgabe = [self.rezept_ausgabe(r, None, signieren=False) for r in daten]
        ziel = self.basis / "sicherung" / f"export-{date.today().isoformat()}.json"

        def _schreiben() -> None:
            ziel.write_text(
                json.dumps({"erstellt": jetzt(), "rezepte": ausgabe}, ensure_ascii=False, indent=1),
                encoding="utf-8",
            )
        await self.hass.async_add_executor_job(_schreiben)
        return str(ziel)

    async def ordner_info(self) -> dict:
        def _info() -> dict:
            eingang = [p for p in (self.basis / "eingang").iterdir() if p.is_file()]
            return {"ordner": str(self.basis), "frei_gb": round(shutil.disk_usage(self.basis).free / 1024**3, 1),
                    "eingang_dateien": len(eingang),
                    "schrift": schrift_pfad(self.basis) is not None}
        info = await self.hass.async_add_executor_job(_info)
        info["eingang"] = await self.hass.async_add_executor_job(self.db.anzahl, "eingang")
        return info


__all__ = ["Kochbuch", "RezeptFehler", "BILDARTEN"]
