"""Recipe Kladde – Kochbuch als Integration mit eigener Seite in der Seitenleiste.

Konzept: docs/konzept-kochbuch.md, Schnittstelle: SCHNITTSTELLE.md (in diesem Ordner).
Daten: /config/recipe_kladde (recipe_kladde.db, bilder/, eingang/, sicherung/).
"""

from __future__ import annotations

import hashlib
import logging
from pathlib import Path
from types import MappingProxyType

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry, ConfigSubentry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers.event import async_track_time_change

from . import bilder, dienste, geraete, websocket
from .const import (
    DATA_KI,
    DATENBANK,
    DOMAIN,
    OPT_EIGENE_VORLAGEN,
    OPT_EINKAUFSLISTE,
    OPT_GERAETE,
    OPT_HANDSCHRIFT,
    OPT_NAME,
    OPT_NUR_LESEN,
    OPT_TIMER,
    ORDNER,
    PANEL_ELEMENT,
    PANEL_URL,
    standard_name,
    STATIC_URL,
    UNTERORDNER,
    VERSION,
)
from .db import Datenbank
from .http import BildView, SchriftView, UploadView, UploadVorschauView
from .kern import Kochbuch

_LOGGER = logging.getLogger(__name__)
PLATFORMS = [Platform.SENSOR]


def _skript_kennung() -> str:
    """Kurzer Hash des Seitenskripts: neue Fassung = neue Adresse, kein alter Browser-Cache."""
    inhalt = (Path(__file__).parent / "frontend" / "recipe-kladde-panel.js").read_bytes()
    return hashlib.sha256(inhalt).hexdigest()[:12]


def _vorbereiten(basis: Path) -> Datenbank:
    for name in UNTERORDNER:
        (basis / name).mkdir(parents=True, exist_ok=True)
    return Datenbank(basis / DATENBANK)


async def async_migrate_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Version 1 (bis 0.2): Geräte, Einkaufsliste, Timer und Handschrift waren fest eingebaut.

    Version 2 legt genau diesen Stand in den Optionen ab, damit vorhandene Rezepte gültig bleiben.
    """
    if entry.version > 3:
        return False
    if entry.version == 1:
        optionen = dict(entry.options)
        optionen.setdefault(OPT_GERAETE, [dict(g) for g in geraete.BIS_0_2])
        optionen.setdefault(OPT_EINKAUFSLISTE, "todo.einkaufsliste")
        optionen.setdefault(OPT_TIMER, "timer.recipe_kladde")
        optionen.setdefault(OPT_HANDSCHRIFT, [])
        hass.config_entries.async_update_entry(entry, options=optionen, version=2)
        _LOGGER.info("Kochbuch-Eintrag auf Version 2 umgestellt (Geräte jetzt in den Optionen)")
    if entry.version == 2:
        # Version 3: jedes Küchengerät wird ein Unter-Eintrag „geraet“ (Hinzufügen, Ändern, Löschen einzeln
        # auf der Seite der Integration). Eigene Vorlagen wandern mit in ihren Unter-Eintrag.
        optionen = dict(entry.options)
        eigene = optionen.pop(OPT_EIGENE_VORLAGEN, None) or {}
        liste = optionen.pop(OPT_GERAETE, None)
        if liste is None:
            liste = [dict(g) for g in geraete.STANDARD]
        vorhanden = {s.title.casefold() for s in entry.subentries.values()}
        for g in liste:
            name = str(g.get("name") or "").strip()
            if not name or name.casefold() in vorhanden:
                continue
            daten = {k: v for k, v in g.items() if k in ("vorlage", "name", "ebenen", "ruehrelemente", "aufsaetze")}
            if str(g.get("vorlage", "")).startswith("eigen_"):
                vorlage = eigene.get(g["vorlage"])
                if not isinstance(vorlage, dict):
                    continue
                daten.update({"vorlage": geraete.EIGEN, "geraet": vorlage})
            elif g.get("vorlage") not in geraete.VORLAGEN:
                continue
            hass.config_entries.async_add_subentry(entry, ConfigSubentry(
                data=MappingProxyType(daten), subentry_type=geraete.SUBENTRY_TYP, title=name, unique_id=name.casefold()
            ))
            vorhanden.add(name.casefold())
        hass.config_entries.async_update_entry(entry, options=optionen, version=3)
        _LOGGER.info("Kochbuch-Eintrag auf Version 3 umgestellt (%s Geräte als Unter-Einträge)", len(vorhanden))
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    basis = Path(hass.config.path(ORDNER))
    db = await hass.async_add_executor_job(_vorbereiten, basis)
    kennung = await hass.async_add_executor_job(_skript_kennung)
    kb = Kochbuch(hass, basis, db, entry.options.get(OPT_NUR_LESEN, []))
    kb.optionen = dict(entry.options)
    kb.ki = dict(entry.data.get(DATA_KI, {}))
    kb.entry = entry
    hass.data.setdefault(DOMAIN, {})["recipe_kladde"] = kb

    # Statische Pfade, Views und Websocket-Befehle lassen sich nicht abmelden: nur einmal je HA-Lauf.
    if not hass.data[DOMAIN].get("registriert"):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_URL, str(Path(__file__).parent / "frontend"), cache_headers=False)]
        )
        hass.http.register_view(BildView())
        hass.http.register_view(SchriftView())
        hass.http.register_view(UploadView())
        hass.http.register_view(UploadVorschauView())
        websocket.registrieren(hass)
        hass.data[DOMAIN]["registriert"] = True

    hass.data[DOMAIN]["kennung"] = kennung
    await _seite_anmelden(hass, entry)
    dienste.registrieren(hass)

    async def _nachts(_now) -> None:
        kb.kueche_leeren()
        try:
            datei = await kb.sicherung()
            entfernt = await hass.async_add_executor_job(bilder.uploads_aufraeumen, basis)
            _LOGGER.info("Kochbuch gesichert nach %s, %s alte Uploads entfernt", datei, entfernt)
        except Exception:  # noqa: BLE001 – Sicherung darf HA nicht stören, Fehler steht im Log
            _LOGGER.exception("Nächtliche Sicherung des Kochbuchs fehlgeschlagen")

    # 2:45 Uhr: früh genug vor üblichen nächtlichen Server-Sicherungen, damit sie eine fertige Kopie sehen.
    entry.async_on_unload(async_track_time_change(hass, _nachts, hour=2, minute=45, second=0))
    entry.async_on_unload(entry.add_update_listener(_optionen_geaendert))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    _LOGGER.info("Kochbuch %s geladen, Daten in %s", VERSION, basis)
    return True


async def _seite_anmelden(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Seite in der Seitenleiste; der Name kommt aus den Optionen (Standard „Kochbuch“)."""
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL,
        webcomponent_name=PANEL_ELEMENT,
        sidebar_title=entry.options.get(OPT_NAME) or standard_name(hass.config.language),
        sidebar_icon="mdi:book-open-page-variant",
        module_url=f"{STATIC_URL}/recipe-kladde-panel.js?v={hass.data[DOMAIN]['kennung']}",
        require_admin=False,
    )


async def _optionen_geaendert(hass: HomeAssistant, entry: ConfigEntry) -> None:
    kb = hass.data.get(DOMAIN, {}).get("recipe_kladde")
    if kb is not None:
        kb.nur_lesen = set(entry.options.get(OPT_NUR_LESEN, []))
        kb.optionen = dict(entry.options)
        kb.ki = dict(entry.data.get(DATA_KI, {}))
    # Neuer Name: Seite abmelden und mit dem neuen Titel wieder anmelden (gleiche Adresse).
    # Geräte, Listen und Handschrift liest die Seite beim nächsten recipe_kladde/status.
    frontend.async_remove_panel(hass, PANEL_URL)
    await _seite_anmelden(hass, entry)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    frontend.async_remove_panel(hass, PANEL_URL)
    dienste.abmelden(hass)
    kb = hass.data.get(DOMAIN, {}).pop("recipe_kladde", None)
    if kb is not None:
        await hass.async_add_executor_job(kb.db.schliessen)
    return ok
