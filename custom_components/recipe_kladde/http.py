"""HTTP-Endpunkte: Bilder ausliefern (nur angemeldet oder signiert) und Upload der Seite."""

from __future__ import annotations

from http import HTTPStatus
from pathlib import Path

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.components.http.const import KEY_HASS_REFRESH_TOKEN_ID, KEY_HASS_USER
from homeassistant.core import HomeAssistant

from . import bilder
from .const import DOMAIN, SCHRIFT_DATEI, SCHRIFT_URL

_SVG_KOPF = {
    # Eine SVG-Datei direkt geöffnet darf nichts ausführen.
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
}


def _recipe_kladde(hass: HomeAssistant):
    return hass.data.get(DOMAIN, {}).get("recipe_kladde")


def _bild_pfad(basis: Path, rel: str) -> Path | None:
    """Pfad einer Bilddatei unterhalb von basis, oder None. Greift aufs Dateisystem zu: im Executor aufrufen."""
    pfad = (basis / rel).resolve()
    if basis.resolve() not in pfad.parents or not pfad.is_file():
        return None
    return pfad


class BildView(HomeAssistantView):
    """GET /api/recipe_kladde/bild/<id>/<gross|klein> – nur mit Anmeldung oder signierter Adresse."""

    url = "/api/recipe_kladde/bild/{bild_id}/{groesse}"
    name = "api:recipe_kladde:bild"
    requires_auth = True

    async def get(self, request: web.Request, bild_id: str, groesse: str) -> web.StreamResponse:
        hass: HomeAssistant = request.app["hass"]
        kb = _recipe_kladde(hass)
        if kb is None or groesse not in ("gross", "klein") or not bild_id.isdigit():
            return web.Response(status=HTTPStatus.NOT_FOUND)
        b = await hass.async_add_executor_job(kb.db.bild, int(bild_id))
        if b is None:
            return web.Response(status=HTTPStatus.NOT_FOUND)
        rel = b["datei_klein"] if groesse == "klein" and b["datei_klein"] else b["datei_gross"]
        pfad = await hass.async_add_executor_job(_bild_pfad, kb.basis, rel)
        if pfad is None:
            return web.Response(status=HTTPStatus.NOT_FOUND)
        kopf = {"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"}
        typ = "image/jpeg" if rel.endswith(".jpg") else b["typ"]
        if typ == "image/svg+xml":
            kopf.update(_SVG_KOPF)
        if typ == "application/pdf":
            kopf["Content-Disposition"] = f'inline; filename="rezept-{b["rezept_id"]}-original.pdf"'
        antwort = web.FileResponse(pfad, headers=kopf)
        antwort.content_type = typ
        return antwort


class UploadVorschauView(HomeAssistantView):
    """GET /api/recipe_kladde/upload/<upload_id> – Vorschau eines noch nicht gespeicherten Uploads."""

    url = "/api/recipe_kladde/upload/{upload_id}"
    name = "api:recipe_kladde:upload_vorschau"
    requires_auth = True

    async def get(self, request: web.Request, upload_id: str) -> web.StreamResponse:
        hass: HomeAssistant = request.app["hass"]
        kb = _recipe_kladde(hass)
        if kb is None:
            return web.Response(status=HTTPStatus.NOT_FOUND)
        gross, klein = await hass.async_add_executor_job(bilder.upload_dateien, kb.basis, upload_id)
        pfad = klein or gross
        if pfad is None or pfad.suffix == ".pdf":
            return web.Response(status=HTTPStatus.NOT_FOUND)
        antwort = web.FileResponse(pfad, headers={"Cache-Control": "private, max-age=3600"})
        antwort.content_type = "image/jpeg"
        return antwort


def schrift_pfad(basis: Path) -> Path | None:
    """Die Handschrift: eigene im Datenordner, sonst die mitgelieferte. Dateisystem: im Executor aufrufen."""
    for pfad in (basis / "schrift" / SCHRIFT_DATEI, Path(__file__).parent / "schrift" / SCHRIFT_DATEI):
        if pfad.is_file():
            return pfad
    return None


class SchriftView(HomeAssistantView):
    """GET /api/recipe_kladde/schrift – die Handschrift „Kladde Hand“, angemeldet (Seite: fetchWithAuth → FontFace)."""

    url = SCHRIFT_URL
    name = "api:recipe_kladde:schrift"
    requires_auth = True

    async def get(self, request: web.Request) -> web.StreamResponse:
        hass: HomeAssistant = request.app["hass"]
        kb = _recipe_kladde(hass)
        if kb is None or request.get(KEY_HASS_USER) is None:
            return web.Response(status=HTTPStatus.NOT_FOUND)
        pfad = await hass.async_add_executor_job(schrift_pfad, kb.basis)
        if pfad is None:
            return web.Response(status=HTTPStatus.NOT_FOUND)
        antwort = web.FileResponse(pfad, headers={
            "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff",
        })
        antwort.content_type = "font/woff2"
        return antwort


class UploadView(HomeAssistantView):
    """POST /api/recipe_kladde/upload – Feld „datei“, eine Datei je Aufruf."""

    url = "/api/recipe_kladde/upload"
    name = "api:recipe_kladde:upload"
    requires_auth = True

    async def post(self, request: web.Request) -> web.Response:
        hass: HomeAssistant = request.app["hass"]
        kb = _recipe_kladde(hass)
        if kb is None:
            return self.json_message("Das Kochbuch ist nicht eingerichtet.", HTTPStatus.SERVICE_UNAVAILABLE)
        user = request[KEY_HASS_USER]
        if not kb.darf_bearbeiten(user):
            return self.json_message("Du darfst hier nur lesen.", HTTPStatus.FORBIDDEN)
        try:
            reader = await request.multipart()
        except (ValueError, AssertionError):
            return self.json_message("Erwartet wird ein Formular mit dem Feld „datei“.", HTTPStatus.BAD_REQUEST)
        roh = b""
        while True:
            feld = await reader.next()
            if feld is None:
                break
            if getattr(feld, "name", None) != "datei":
                continue
            teile = []
            groesse = 0
            while chunk := await feld.read_chunk(256 * 1024):
                groesse += len(chunk)
                if groesse > bilder.MAX_BYTES:
                    return self.json_message("Die Datei ist größer als 15 MB.", HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
                teile.append(chunk)
            roh = b"".join(teile)
            break
        if not roh:
            return self.json_message("Es kam keine Datei an.", HTTPStatus.BAD_REQUEST)
        try:
            v = await hass.async_add_executor_job(bilder.verarbeiten, roh, False)
        except bilder.BildFehler as err:
            return self.json_message(str(err), HTTPStatus.UNPROCESSABLE_ENTITY)
        upload_id = await hass.async_add_executor_job(bilder.upload_ablegen, kb.basis, v)
        from homeassistant.components.http.auth import async_sign_path
        from .kern import GUELTIG

        url_klein = None
        if v.klein is not None:
            url_klein = async_sign_path(
                hass, f"/api/recipe_kladde/upload/{upload_id}", GUELTIG,
                refresh_token_id=request.get(KEY_HASS_REFRESH_TOKEN_ID),
            )
        return self.json({"upload_id": upload_id, "typ": v.typ, "breite": v.breite, "hoehe": v.hoehe,
                          "url_klein": url_klein})
