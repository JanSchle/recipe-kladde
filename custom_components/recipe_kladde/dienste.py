"""HA-Dienste des Kochbuchs (für Claude über ha-mcp, Automationen, Signal). Alle mit Rückgabedaten."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.core import HomeAssistant, ServiceCall, ServiceResponse, SupportsResponse
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.service import async_register_admin_service

from . import bilder
from .const import BILDARTEN, DOMAIN, HERKUNFT, STATUS
from .pruefen import RezeptFehler

_BILD_DATEI = vol.Schema({vol.Required("datei"): str, vol.Optional("art", default="gericht"): vol.In(BILDARTEN)})

SCHEMATA = {
    "rezept_anlegen": vol.Schema({
        vol.Required("rezept"): dict,
        vol.Optional("status", default="fertig"): vol.In(["fertig", "entwurf"]),
        vol.Optional("herkunft", default="claude"): vol.In(HERKUNFT),
        vol.Optional("bild_dateien", default=list): [_BILD_DATEI],
    }),
    "rezept_aendern": vol.Schema({
        vol.Required("id"): vol.Coerce(int),
        vol.Required("rezept"): dict,
        vol.Optional("status"): vol.In(["fertig", "entwurf"]),
        vol.Optional("bild_dateien", default=list): [_BILD_DATEI],
    }),
    "rezept_holen": vol.Schema({vol.Required("id"): vol.Coerce(int)}),
    "rezept_suchen": vol.Schema({
        vol.Optional("text"): str,
        vol.Optional("status"): vol.All(vol.Coerce(list), [vol.In(STATUS)]),
    }),
    "foto_ablegen": vol.Schema({
        vol.Required("bild_dateien"): vol.All(vol.Coerce(list), [str]),
        vol.Optional("titel"): str,
        vol.Optional("herkunft", default="claude"): vol.In(HERKUNFT),
    }),
    "gekocht": vol.Schema({vol.Required("id"): vol.Coerce(int), vol.Optional("bewertung"): vol.All(int, vol.Range(1, 5))}),
    "in_papierkorb": vol.Schema({vol.Required("id"): vol.Coerce(int)}),
    "auf_einkaufsliste": vol.Schema({
        vol.Required("id"): vol.Coerce(int),
        vol.Optional("portionen"): vol.All(vol.Coerce(float), vol.Range(min=0.1, max=1000)),
        vol.Optional("ziel"): str,
    }),
    "import_dateien": vol.Schema({
        vol.Required("dateien"): vol.All(vol.Coerce(list), [str], vol.Length(min=1, max=200)),
    }),
    "geraet_umbenennen": vol.Schema({
        vol.Required("alt"): vol.All(str, vol.Length(min=1, max=60)),
        vol.Required("neu"): vol.All(str, vol.Length(min=1, max=60)),
        vol.Optional("probe", default=False): bool,
    }),
    "geraete_katalog": vol.Schema({}),
    "geraet_hinzufuegen": vol.Schema({
        vol.Required("vorlage"): str,
        vol.Optional("name"): vol.All(str, vol.Length(max=60)),
        vol.Optional("ebenen"): vol.All(vol.Coerce(int), vol.Range(1, 8)),
        vol.Optional("ruehrelemente"): [str],
        vol.Optional("aufsaetze"): [str],
    }),
    "geraet_vorlage_speichern": vol.Schema({vol.Required("vorlage"): dict}),
    "geraet_entfernen": vol.Schema({vol.Required("name"): vol.All(str, vol.Length(min=1, max=60))}),
    "ki_auslesen": vol.Schema({vol.Required("id"): vol.Coerce(int)}),
    "ki_aus_text": vol.Schema({vol.Required("text"): vol.All(str, vol.Length(min=20, max=60000))}),
    "sicherung": vol.Schema({}),
    "export": vol.Schema({}),
    "bild_pruefen": vol.Schema({vol.Required("datei"): str}),
}


async def _benutzer(hass: HomeAssistant, call: ServiceCall):
    if call.context.user_id is None:
        return None
    return await hass.auth.async_get_user(call.context.user_id)


def registrieren(hass: HomeAssistant) -> None:
    def kb():
        k = hass.data.get(DOMAIN, {}).get("recipe_kladde")
        if k is None:
            raise ServiceValidationError("Das Kochbuch ist nicht eingerichtet.")
        return k

    def dienst(name: str, admin: bool = False):
        """Registriert einen Dienst. admin=True: nur für Admins (ändert die Einstellungen der Integration)."""

        def dekorator(funktion):
            async def handler(call: ServiceCall) -> ServiceResponse:
                try:
                    return await funktion(call, kb(), await _benutzer(hass, call))
                except (RezeptFehler, bilder.BildFehler) as err:
                    raise ServiceValidationError(str(err)) from err

            if admin:
                async_register_admin_service(
                    hass, DOMAIN, name, handler, schema=SCHEMATA[name], supports_response=SupportsResponse.ONLY
                )
            else:
                hass.services.async_register(
                    DOMAIN, name, handler, schema=SCHEMATA[name], supports_response=SupportsResponse.ONLY
                )
            return funktion

        return dekorator

    @dienst("rezept_anlegen")
    async def rezept_anlegen(call, k, user) -> dict[str, Any]:
        rezept_id = await k.speichern(
            call.data["rezept"], user, status=call.data["status"], herkunft=call.data["herkunft"],
            eingang_dateien=call.data["bild_dateien"],
        )
        r = await k.rezept(rezept_id)
        return {"id": rezept_id, "titel": r["titel"], "link": f"/recipe_kladde/rezept/{rezept_id}",
                "bilder": len(r.get("_bilder", [])), "hinweise_offen": r["hinweise_offen"]}

    @dienst("rezept_aendern")
    async def rezept_aendern(call, k, user) -> dict[str, Any]:
        alt = await k.rezept(call.data["id"])
        neu = {key: v for key, v in alt.items() if not key.startswith("_")}
        neu.update(call.data["rezept"])
        await k.speichern(
            neu, user, rezept_id=call.data["id"], status=call.data.get("status"),
            eingang_dateien=call.data["bild_dateien"],
        )
        return {"id": call.data["id"], "titel": neu["titel"], "link": f"/recipe_kladde/rezept/{call.data['id']}"}

    @dienst("rezept_holen")
    async def rezept_holen(call, k, user) -> dict[str, Any]:
        return k.rezept_ausgabe(await k.rezept(call.data["id"]), None, signieren=False)

    @dienst("rezept_suchen")
    async def rezept_suchen(call, k, user) -> dict[str, Any]:
        liste = await k.liste(call.data.get("status"), call.data.get("text"))
        return {"rezepte": [{"id": r["id"], "titel": r["titel"], "kategorie": r["kategorie"], "status": r["status"],
                             "hinweise_offen": r["hinweise_offen"]} for r in liste]}

    @dienst("foto_ablegen")
    async def foto_ablegen(call, k, user) -> dict[str, Any]:
        rezept_id = await k.foto_ablegen(user, call.data.get("titel"), call.data["herkunft"],
                                         eingang_dateien=call.data["bild_dateien"])
        return {"id": rezept_id, "link": f"/recipe_kladde/rezept/{rezept_id}"}

    @dienst("gekocht")
    async def gekocht(call, k, user) -> dict[str, Any]:
        return await k.gekocht(call.data["id"], user, call.data.get("bewertung"))

    @dienst("in_papierkorb")
    async def in_papierkorb(call, k, user) -> dict[str, Any]:
        await k.status_setzen(call.data["id"], "papierkorb", user)
        return {"id": call.data["id"]}

    @dienst("auf_einkaufsliste")
    async def auf_einkaufsliste(call, k, user) -> dict[str, Any]:
        return await k.einkaufsliste(call.data["id"], call.data.get("portionen"), None, False,
                                     call.data.get("ziel"), call.context)

    @dienst("import_dateien")
    async def import_dateien(call, k, user) -> dict[str, Any]:
        """Sammel-Import: je Rezept eine JSON-Datei im Eingang {rezept, status?, bild_dateien?}.

        Bilder liegen daneben im Eingang. Eine Quelle (url), die es schon gibt, wird übersprungen.
        Fehler bei einer Datei halten die anderen nicht auf; die JSON-Datei bleibt dann liegen.
        """
        import json as _json

        vorhanden = {
            (r.get("quelle") or {}).get("url"): r["id"]
            for r in await hass.async_add_executor_job(k.db.alle_daten)
            if (r.get("quelle") or {}).get("url")
        }
        angelegt, uebersprungen, fehler = [], [], []
        for datei in call.data["dateien"]:
            try:
                if not datei.endswith(".json"):
                    raise RezeptFehler("nur .json-Dateien")
                roh = await hass.async_add_executor_job(bilder.eingang_lesen, k.basis, datei)
                inhalt = _json.loads(roh.decode("utf-8"))
                if not isinstance(inhalt, dict) or not isinstance(inhalt.get("rezept"), dict):
                    raise RezeptFehler("erwartet {\"rezept\": {...}}")
                url = (inhalt["rezept"].get("quelle") or {}).get("url")
                if url and url in vorhanden:
                    uebersprungen.append({"datei": datei, "id": vorhanden[url], "grund": "Quelle schon im Kochbuch"})
                    await hass.async_add_executor_job(bilder.eingang_entfernen, k.basis, datei)
                    continue
                status = inhalt.get("status", "fertig")
                if status not in ("fertig", "entwurf"):
                    raise RezeptFehler("status muss fertig oder entwurf sein")
                bild_dateien = [_BILD_DATEI(b) for b in inhalt.get("bild_dateien") or []]
                rezept_id = await k.speichern(inhalt["rezept"], user, status=status, herkunft="claude",
                                              eingang_dateien=bild_dateien)
                await hass.async_add_executor_job(bilder.eingang_entfernen, k.basis, datei)
                if url:
                    vorhanden[url] = rezept_id
                r = await k.rezept(rezept_id)
                angelegt.append({"datei": datei, "id": rezept_id, "titel": r["titel"], "kategorie": r.get("kategorie"),
                                 "bilder": len(r.get("_bilder", [])), "hinweise_offen": r["hinweise_offen"]})
            except (RezeptFehler, bilder.BildFehler, ValueError, vol.Invalid) as err:
                fehler.append({"datei": datei, "meldung": str(err)})
        return {"angelegt": angelegt, "uebersprungen": uebersprungen, "fehler": fehler}

    @dienst("geraet_umbenennen")
    async def geraet_umbenennen(call, k, user) -> dict[str, Any]:
        return await k.geraet_umbenennen(call.data["alt"], call.data["neu"], user, call.data["probe"])

    @dienst("geraete_katalog")
    async def geraete_katalog(call, k, user) -> dict[str, Any]:
        return k.katalog()

    @dienst("geraet_hinzufuegen", admin=True)
    async def geraet_hinzufuegen(call, k, user) -> dict[str, Any]:
        return k.geraet_hinzufuegen(dict(call.data), user)

    @dienst("geraet_vorlage_speichern", admin=True)
    async def geraet_vorlage_speichern(call, k, user) -> dict[str, Any]:
        return k.vorlage_speichern(call.data["vorlage"], user)

    @dienst("geraet_entfernen", admin=True)
    async def geraet_entfernen(call, k, user) -> dict[str, Any]:
        return k.geraet_entfernen(call.data["name"], user)

    @dienst("ki_auslesen")
    async def ki_auslesen(call, k, user) -> dict[str, Any]:
        rezept_id = await k.ki_auslesen(call.data["id"], user)
        r = await k.rezept(rezept_id)
        return {"id": rezept_id, "titel": r["titel"], "hinweise_offen": r["hinweise_offen"], "link": r["link"]}

    @dienst("ki_aus_text")
    async def ki_aus_text(call, k, user) -> dict[str, Any]:
        rezept_id = await k.ki_aus_text(call.data["text"], user)
        r = await k.rezept(rezept_id)
        return {"id": rezept_id, "titel": r["titel"], "hinweise_offen": r["hinweise_offen"], "link": r["link"]}

    @dienst("sicherung")
    async def sicherung(call, k, user) -> dict[str, Any]:
        return {"datei": await k.sicherung()}

    @dienst("export")
    async def export(call, k, user) -> dict[str, Any]:
        return {"datei": await k.export()}

    @dienst("bild_pruefen")
    async def bild_pruefen(call, k, user) -> dict[str, Any]:
        def _pruefen() -> dict:
            roh = bilder.eingang_lesen(k.basis, call.data["datei"])
            if roh[:5] == b"%PDF-":
                return {"datei": call.data["datei"], "bytes": len(roh), "format": "PDF"}
            import io
            from PIL import Image
            with Image.open(io.BytesIO(roh)) as b:
                return {"datei": call.data["datei"], "bytes": len(roh), "format": b.format, "breite": b.width,
                        "hoehe": b.height, "exif_eintraege": len(b.getexif()),
                        "weitere_metadaten": sorted(x for x in b.info if x in ("exif", "xmp", "photoshop", "icc_profile"))}
        try:
            return await hass.async_add_executor_job(_pruefen)
        except Exception as err:  # noqa: BLE001 – Prüfdienst meldet jeden Lesefehler verständlich
            raise ServiceValidationError(f"Kein lesbares Bild: {err}") from err


def abmelden(hass: HomeAssistant) -> None:
    for name in SCHEMATA:
        hass.services.async_remove(DOMAIN, name)
