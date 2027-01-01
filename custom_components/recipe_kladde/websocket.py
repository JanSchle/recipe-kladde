"""Websocket-Befehle für die Kochbuch-Seite (siehe SCHNITTSTELLE.md)."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from homeassistant.helpers import entity_registry as er

from .const import DOMAIN, OPT_NAME, OPT_UEBERSCHRIFT, VERSION, einstellungen, standard_name
from .pruefen import RezeptFehler


def _kb(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict):
    kb = hass.data.get(DOMAIN, {}).get("recipe_kladde")
    if kb is None:
        connection.send_error(msg["id"], "nicht_eingerichtet", "Das Kochbuch ist nicht eingerichtet.")
    return kb


def _befehl(schema: dict):
    """Gemeinsamer Rahmen: Kochbuch holen, RezeptFehler als Meldung zurückgeben."""

    def dekorator(funktion):
        @websocket_api.websocket_command(schema)
        @websocket_api.async_response
        async def handler(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
            kb = _kb(hass, connection, msg)
            if kb is None:
                return
            try:
                ergebnis = await funktion(hass, connection, msg, kb)
            except RezeptFehler as err:
                connection.send_error(msg["id"], "ungueltig", str(err))
                return
            connection.send_result(msg["id"], ergebnis)

        handler.__name__ = funktion.__name__
        return handler

    return dekorator


@_befehl({vol.Required("type"): "recipe_kladde/status"})
async def ws_status(hass, connection, msg, kb) -> dict:
    user = connection.user
    info = await kb.ordner_info()
    return {
        "version": VERSION,
        "name": kb.optionen.get(OPT_NAME) or standard_name(hass.config.language),
        "ueberschrift": kb.optionen.get(OPT_UEBERSCHRIFT) or kb.optionen.get(OPT_NAME) or standard_name(hass.config.language),
        "kueche_sensor": er.async_get(hass).async_get_entity_id(
            "sensor", DOMAIN, f"{kb.entry.entry_id}_kueche") if kb.entry else None,
        "benutzer": user.name if user else None,
        "admin": bool(user and user.is_admin),
        "darf_bearbeiten": kb.darf_bearbeiten(user),
        "darf_loeschen": kb.darf_loeschen(user),
        **info,
        "einkaufsliste": kb.einkaufsliste_ziel,
        "timer": kb.timer_ziel,
        "handschrift": kb.handschrift,
        "ki": kb.ki_info(),
        "einstellungen": einstellungen(kb.geraete(), hass.config.language),
    }


@_befehl({
    vol.Required("type"): "recipe_kladde/liste",
    vol.Optional("text"): vol.Any(None, str),
    vol.Optional("status"): [str],
})
async def ws_liste(hass, connection, msg, kb) -> dict:
    liste = await kb.liste(msg.get("status"), msg.get("text"))
    return {"rezepte": [kb.kurz_ausgabe(k, connection.refresh_token_id) for k in liste]}


@_befehl({vol.Required("type"): "recipe_kladde/rezept", vol.Required("rezept_id"): int})
async def ws_rezept(hass, connection, msg, kb) -> dict:
    r = await kb.rezept(msg["rezept_id"])
    return {"rezept": kb.rezept_ausgabe(r, connection.refresh_token_id)}


@_befehl({
    vol.Required("type"): "recipe_kladde/speichern",
    vol.Optional("rezept_id"): vol.Any(None, int),
    vol.Required("rezept"): dict,
    vol.Optional("status"): vol.In(["fertig", "entwurf"]),
    vol.Optional("bilder_neu"): [{vol.Required("upload_id"): str, vol.Optional("art"): str}],
    vol.Optional("bilder_entfernen"): [int],
})
async def ws_speichern(hass, connection, msg, kb) -> dict:
    status = msg.get("status", "fertig")
    rezept_id = await kb.speichern(
        msg["rezept"], connection.user, rezept_id=msg.get("rezept_id"), status=status, herkunft="dialog",
        uploads=msg.get("bilder_neu"), bilder_entfernen=msg.get("bilder_entfernen"),
    )
    return {"rezept_id": rezept_id}


@_befehl({
    vol.Required("type"): "recipe_kladde/foto_ablegen",
    vol.Required("upload_ids"): [str],
    vol.Optional("titel"): vol.Any(None, str),
})
async def ws_foto_ablegen(hass, connection, msg, kb) -> dict:
    rezept_id = await kb.foto_ablegen(connection.user, msg.get("titel"), "dialog", uploads=msg["upload_ids"])
    return {"rezept_id": rezept_id}


@_befehl({vol.Required("type"): "recipe_kladde/ki_auslesen", vol.Required("rezept_id"): int})
async def ws_ki_auslesen(hass, connection, msg, kb) -> dict:
    return {"rezept_id": await kb.ki_auslesen(msg["rezept_id"], connection.user)}


@_befehl({vol.Required("type"): "recipe_kladde/ki_aus_text", vol.Required("text"): vol.All(str, vol.Length(max=60000))})
async def ws_ki_aus_text(hass, connection, msg, kb) -> dict:
    return {"rezept_id": await kb.ki_aus_text(msg["text"], connection.user)}


@_befehl({vol.Required("type"): "recipe_kladde/hinweise_bestaetigen", vol.Required("rezept_id"): int})
async def ws_hinweise_bestaetigen(hass, connection, msg, kb) -> dict:
    await kb.hinweise_bestaetigen(msg["rezept_id"], connection.user)
    return {"rezept_id": msg["rezept_id"]}


@_befehl({
    vol.Required("type"): "recipe_kladde/gekocht",
    vol.Required("rezept_id"): int,
    vol.Optional("bewertung"): vol.Any(None, int),
})
async def ws_gekocht(hass, connection, msg, kb) -> dict:
    return await kb.gekocht(msg["rezept_id"], connection.user, msg.get("bewertung"))


@_befehl({vol.Required("type"): "recipe_kladde/papierkorb", vol.Required("rezept_id"): int})
async def ws_papierkorb(hass, connection, msg, kb) -> dict:
    await kb.status_setzen(msg["rezept_id"], "papierkorb", connection.user)
    return {"rezept_id": msg["rezept_id"]}


@_befehl({vol.Required("type"): "recipe_kladde/wiederherstellen", vol.Required("rezept_id"): int})
async def ws_wiederherstellen(hass, connection, msg, kb) -> dict:
    r = await kb.rezept(msg["rezept_id"])
    # Ein Eingangs-Foto kehrt in den Eingang zurück, alles andere wird Entwurf.
    ziel = "eingang" if not r.get("zutaten") and not r.get("schritte") else "entwurf"
    await kb.status_setzen(msg["rezept_id"], ziel, connection.user)
    return {"rezept_id": msg["rezept_id"], "status": ziel}


@_befehl({vol.Required("type"): "recipe_kladde/endgueltig_loeschen", vol.Required("rezept_id"): int})
async def ws_endgueltig_loeschen(hass, connection, msg, kb) -> dict:
    await kb.endgueltig_loeschen(msg["rezept_id"], connection.user)
    return {"rezept_id": msg["rezept_id"]}


@_befehl({
    vol.Required("type"): "recipe_kladde/einkaufsliste",
    vol.Required("rezept_id"): int,
    vol.Optional("portionen"): vol.Any(None, vol.All(vol.Coerce(float), vol.Range(min=0.1, max=1000))),
    vol.Optional("auswahl"): vol.Any(None, [int]),
    vol.Optional("vorschau", default=False): bool,
    vol.Optional("ziel"): vol.Any(None, str),
})
async def ws_einkaufsliste(hass, connection, msg, kb) -> dict:
    return await kb.einkaufsliste(msg["rezept_id"], msg.get("portionen"), msg.get("auswahl"), msg["vorschau"],
                                  msg.get("ziel"), connection.context(msg))


@_befehl({vol.Required("type"): "recipe_kladde/kochmodus", vol.Required("rezept_id"): int,
          vol.Optional("schritt"): vol.Any(None, int)})
async def ws_kochmodus(hass, connection, msg, kb) -> dict:
    return await kb.kochmodus(msg["rezept_id"], msg.get("schritt"))


@_befehl({
    vol.Required("type"): "recipe_kladde/timer",
    vol.Required("aktion"): vol.In(["start", "abbrechen"]),
    vol.Optional("rezept_id"): vol.Any(None, int),
    vol.Optional("schritt"): vol.Any(None, int),
    vol.Optional("minuten"): vol.Any(None, vol.Coerce(float)),
})
async def ws_timer(hass, connection, msg, kb) -> dict:
    return await kb.timer(msg["aktion"], msg.get("rezept_id"), msg.get("schritt"), msg.get("minuten"),
                          connection.context(msg))


@callback
def registrieren(hass: HomeAssistant) -> None:
    for befehl in (ws_status, ws_liste, ws_rezept, ws_speichern, ws_foto_ablegen, ws_ki_auslesen, ws_ki_aus_text,
                   ws_hinweise_bestaetigen,
                   ws_gekocht, ws_papierkorb, ws_wiederherstellen, ws_endgueltig_loeschen,
                   ws_einkaufsliste, ws_kochmodus, ws_timer):
        websocket_api.async_register_command(hass, befehl)


__all__: list[Any] = ["registrieren"]
