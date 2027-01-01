"""KI-Anbindung: liest Rezepte aus Fotos, PDFs oder Text und gibt sie im Rezeptformat zurück.

Anbieter:
- „anthropic“: Claude über die Anthropic-API (Messages-API).
- „openai“: jede OpenAI-kompatible API (Chat Completions): OpenAI selbst oder lokale KI wie Ollama,
  LM Studio, vLLM oder LocalAI (Adresse z. B. http://192.168.1.20:11434/v1).
- „mcp“: keine Verbindung aus Home Assistant; ein KI-Assistent (z. B. Claude Code mit ha-mcp) steuert das
  Kochbuch über die Dienste von außen.

TLS bietet zuerst den quantensicheren Schlüsselaustausch X25519MLKEM768 an (OpenSSL ab 3.5) und fällt sonst auf
klassische Verfahren zurück. Mit „nur_pq“ (Einstellung, Standard aus) werden Gegenstellen ohne X25519MLKEM768
abgewiesen. Unverschlüsseltes HTTP ist nur für Adressen im eigenen Netz erlaubt.
"""

from __future__ import annotations

import base64
import ctypes
import ipaddress
import json
import logging
import re
import ssl
from typing import Any
from urllib.parse import urlparse

import aiohttp

from homeassistant.core import HomeAssistant

from .const import KATEGORIEN, QUELLARTEN, SCHWIERIGKEITEN, einheiten_fuer

_LOGGER = logging.getLogger(__name__)

ANBIETER = ("keine", "mcp", "anthropic", "openai")
ANTHROPIC_URL = "https://api.anthropic.com"
ANTHROPIC_VERSION = "2023-06-01"
STANDARD_MODELL = {"anthropic": "claude-sonnet-5-6"}
STANDARD_URL = {"anthropic": ANTHROPIC_URL, "openai": "https://api.openai.com/v1"}
ZEITLIMIT = aiohttp.ClientTimeout(total=180)
MAX_BILDER = 8
_SSL_CTRL_SET_GROUPS_LIST = 92  # OpenSSL: SSL_CTX_set1_groups_list ist ein Makro für SSL_CTX_ctrl(…, 92, …)


class KiFehler(Exception):
    """Die KI ist nicht erreichbar, nicht eingestellt oder hat keine brauchbare Antwort gegeben."""


# ---------------------------------------------------------------------------------------------- Verbindung

def _pq_kontext() -> ssl.SSLContext:
    """TLS-Kontext, der nur X25519MLKEM768 anbietet: Gegenstellen ohne Post-Quanten-Verfahren werden abgewiesen.

    Pythons ssl-Modul (3.14) kann die Gruppen nicht selbst setzen; deshalb direkt über OpenSSL. Schlägt das fehl,
    gibt es keinen Rückfall auf klassische Verfahren.
    """
    import _ssl  # noqa: PLC0415 – dieselbe OpenSSL-Bibliothek wie ssl

    kontext = ssl.create_default_context()
    kontext.minimum_version = ssl.TLSVersion.TLSv1_3
    try:
        lib = ctypes.CDLL(_ssl.__file__)
        lib.SSL_CTX_ctrl.restype = ctypes.c_long
        lib.SSL_CTX_ctrl.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_long, ctypes.c_void_p]
        zeiger = ctypes.c_void_p.from_address(id(kontext) + object.__basicsize__).value
        ergebnis = lib.SSL_CTX_ctrl(zeiger, _SSL_CTRL_SET_GROUPS_LIST, 0, ctypes.c_char_p(b"X25519MLKEM768"))
    except (OSError, AttributeError, ValueError) as err:
        raise KiFehler(f"Quantensicheres TLS ist hier nicht einstellbar ({err}).") from err
    if ergebnis != 1:
        raise KiFehler("Quantensicheres TLS ist hier nicht einstellbar (OpenSSL kennt X25519MLKEM768 nicht).")
    return kontext


def _im_eigenen_netz(host: str) -> bool:
    if host in ("localhost",) or host.endswith((".local", ".lan", ".home.arpa", ".internal")):
        return True
    try:
        adresse = ipaddress.ip_address(host)
    except ValueError:
        return False
    return adresse.is_private or adresse.is_loopback or adresse.is_link_local


def _ssl_fuer(url: str, nur_pq: bool) -> ssl.SSLContext | bool:
    teile = urlparse(url)
    if teile.scheme == "http":
        if not _im_eigenen_netz(teile.hostname or ""):
            raise KiFehler("Unverschlüsseltes http:// ist nur für Adressen im eigenen Netz erlaubt.")
        return False
    if teile.scheme != "https":
        raise KiFehler("Die Adresse muss mit https:// (oder im eigenen Netz http://) beginnen.")
    return _pq_kontext() if nur_pq else True


async def _anfrage(hass: HomeAssistant, methode: str, url: str, nur_pq: bool, kopf: dict,
                   koerper: bytes | None = None) -> dict:
    """Schickt eine Anfrage an die KI. koerper: fertig kodiertes JSON (im Executor gebaut, siehe _json_koerper)."""
    ssl_einstellung = await hass.async_add_executor_job(_ssl_fuer, url, nur_pq)
    verbinder = aiohttp.TCPConnector(ssl=ssl_einstellung)
    try:
        async with aiohttp.ClientSession(connector=verbinder, timeout=ZEITLIMIT) as sitzung:
            async with sitzung.request(methode, url, headers=kopf, data=koerper) as antwort:
                text = await antwort.text()
                if antwort.status >= 400:
                    raise KiFehler(f"Die KI antwortet mit Fehler {antwort.status}: {_kurz(text)}")
                try:
                    return json.loads(text)
                except ValueError as err:
                    raise KiFehler(f"Die KI-Antwort ist kein JSON: {_kurz(text)}") from err
    except aiohttp.ClientSSLError as err:
        zusatz = " Ist „nur quantensicher“ an und kann die Gegenstelle kein X25519MLKEM768?" if nur_pq else ""
        raise KiFehler(f"Die TLS-Verbindung zur KI ist gescheitert.{zusatz} ({err})") from err
    except (aiohttp.ClientError, TimeoutError) as err:
        raise KiFehler(f"Die KI ist nicht erreichbar: {err}") from err


def _kurz(text: str, laenge: int = 300) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    return text[:laenge] + ("…" if len(text) > laenge else "")


def _basis(einstellung: dict) -> str:
    anbieter = einstellung.get("anbieter")
    return (einstellung.get("url") or STANDARD_URL.get(anbieter, "")).rstrip("/")


def _kopf(einstellung: dict) -> dict:
    schluessel = einstellung.get("schluessel") or ""
    if einstellung.get("anbieter") == "anthropic":
        return {"x-api-key": schluessel, "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json"}
    kopf = {"content-type": "application/json"}
    if schluessel:
        kopf["authorization"] = f"Bearer {schluessel}"
    return kopf


async def verbindung_testen(hass: HomeAssistant, einstellung: dict) -> list[str]:
    """Fragt die Modellliste ab; gibt die Modellnamen zurück oder wirft KiFehler."""
    anbieter = einstellung.get("anbieter")
    if anbieter not in ("anthropic", "openai"):
        return []
    if anbieter == "anthropic" and not einstellung.get("schluessel"):
        raise KiFehler("Für Claude braucht es einen API-Schlüssel.")
    basis = _basis(einstellung)
    url = f"{basis}/v1/models" if anbieter == "anthropic" else f"{basis}/models"
    antwort = await _anfrage(hass, "GET", url, einstellung.get("nur_pq", False), _kopf(einstellung))
    return [str(m.get("id")) for m in antwort.get("data", []) if isinstance(m, dict) and m.get("id")]


# ---------------------------------------------------------------------------------------------- Rezept lesen

def _anweisung(geraete: list[dict], sprache: str | None = None) -> str:
    """Systemanweisung: Format, Regeln und die eingestellten Geräte mit Betriebsarten und Zubehör."""
    zeilen = []
    for g in geraete:
        teile = [f"- „{g['name']}“ (Art {g['art']})"]
        if g.get("betriebsarten"):
            teile.append("Betriebsarten: " + ", ".join(g["betriebsarten"]))
        if g.get("ebenen"):
            teile.append(f"Ebenen 1–{g['ebenen']}")
        if g.get("ruehrelemente"):
            teile.append("Rührelemente: " + ", ".join(g["ruehrelemente"]))
        if g.get("aufsaetze"):
            teile.append("Aufsätze: " + ", ".join(a["name"] for a in g["aufsaetze"]))
        if g.get("zonen"):
            teile.append("Zonen: " + ", ".join(g["zonen"]))
        if g.get("stufen"):
            teile.append("Stufen: " + ", ".join(g["stufen"]))
        if g.get("stufen_info"):
            teile.append("Temperatur je Stufe: " + ", ".join(
                f"{x['name']}={x['temperatur_c']} °C" for x in g["stufen_info"] if x.get("temperatur_c") is not None))
        zeilen.append("; ".join(teile))
    geraete_text = "\n".join(zeilen) or "- (keine Geräte eingestellt: Feld geraet weglassen)"
    deutsch = str(sprache or "de").lower().startswith("de")
    if deutsch:
        sprachregel = "- Alle Texte auf Deutsch.\n- Amerikanische Maße (cups, oz, °F) in Gramm, Milliliter und °C umrechnen."
    else:
        sprachregel = (
            "- Alle Texte (titel, untertitel, beschreibung, schlagworte, gruppe, Zutatennamen, notiz, Schritte, "
            "hinweis.text, Notizen) auf Englisch, auch wenn das Original eine andere Sprache hat. Die Werte für "
            "kategorie, schwierigkeit, quelle.art und hinweis.art bleiben genau die deutschen Schlüssel von oben.\n"
            "- Temperaturen immer in °C (°F umrechnen); cups und oz dürfen bleiben."
        )
    return f"""Du überträgst Rezepte in ein Familienkochbuch. Antworte ausschließlich mit einem JSON-Objekt, ohne Text davor oder danach.

Format (Felder ohne Wert weglassen):
{{"titel": "…", "untertitel": "…", "beschreibung": "…", "kategorie": "…", "schlagworte": ["…"],
 "portionen": {{"menge": 4, "einheit": "Personen"}},
 "zeiten": {{"vorbereiten_min": 20, "garen_min": 40, "garen_bis_min": 45, "ruhen_min": 30}},
 "schwierigkeit": "leicht|mittel|aufwendig",
 "quelle": {{"art": "{'|'.join(QUELLARTEN)}", "text": "…", "url": null}},
 "zutaten": [{{"gruppe": "Für den Teig", "menge": 200, "menge_bis": null, "einheit": "g", "name": "Mehl", "notiz": "…",
   "hinweis": {{"art": "unsicher|ergänzt", "text": "…"}}}}],
 "schritte": [{{"nr": 1, "text": "…", "geraet": {{"name": "…", "betriebsart": "…", "temperatur_c": 180, "ebene": 2,
   "vorheizen": true, "dauer_min": 30, "dauer_bis_min": 35, "ruehrelement": "…", "aufsatz": "…", "stufe": "…", "zone": "…"}},
   "hinweis": {{"art": "unsicher|ergänzt", "text": "…"}}}}],
 "notizen": [{{"person": "…", "text": "…"}}]}}

Regeln:
- Kategorie eine von: {', '.join(KATEGORIEN)}. Schwierigkeit eine von: {', '.join(SCHWIERIGKEITEN)}.
- Mengen und Zeiten als Zahlen (Dezimalpunkt), Spannen mit menge_bis bzw. dauer_bis_min. Einheiten möglichst aus: {', '.join(einheiten_fuer(sprache))}.
{sprachregel}
- Schritte in eigenen Worten, vollständig, in der Reihenfolge des Originals.
- Geräte nur aus dieser Liste, Namen genau so schreiben:
{geraete_text}
- Bei Geräten der Art ofen oder dampf ist die Betriebsart Pflicht; steht sie nicht im Original, eine passende wählen
  und am Schritt hinweis {{"art": "ergänzt", "text": "Betriebsart ist ein Vorschlag."}} setzen.
- Alles, was nicht im Original steht (Geräte, Stufen, Zubehör), als „ergänzt“ markieren; Unleserliches oder
  Widersprüchliches als „unsicher“ mit kurzer Begründung. Nichts erfinden.
- Notizen nur, wenn das Original handschriftliche Anmerkungen enthält."""


def _json_aus(text: str) -> dict:
    text = (text or "").strip()
    treffer = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, re.S)
    if treffer:
        text = treffer.group(1)
    else:
        anfang, ende = text.find("{"), text.rfind("}")
        if anfang >= 0 and ende > anfang:
            text = text[anfang:ende + 1]
    try:
        daten = json.loads(text)
    except ValueError as err:
        raise KiFehler(f"Die KI hat kein gültiges JSON geliefert: {_kurz(text)}") from err
    if not isinstance(daten, dict):
        raise KiFehler("Die KI hat kein Rezept-Objekt geliefert.")
    return daten


def _json_koerper(daten: dict) -> bytes:
    return json.dumps(daten, ensure_ascii=False).encode()


def _anthropic_koerper(einstellung: dict, system: str, inhalt: list, verlauf: list[dict]) -> bytes:
    """Baut den Anfrage-Körper samt Base64 der Dateien. Rechenlastig bei großen Dateien: im Executor aufrufen."""
    teile = []
    for art, mime, daten in inhalt:
        if art == "text":
            teile.append({"type": "text", "text": daten})
        elif mime == "application/pdf":
            teile.append({"type": "document", "source": {"type": "base64", "media_type": mime,
                                                         "data": base64.b64encode(daten).decode()}})
        else:
            teile.append({"type": "image", "source": {"type": "base64", "media_type": mime,
                                                      "data": base64.b64encode(daten).decode()}})
    nachrichten = [{"role": "user", "content": teile}] + verlauf
    return _json_koerper({
        "model": einstellung.get("modell") or STANDARD_MODELL["anthropic"],
        "max_tokens": 8000, "system": system, "messages": nachrichten,
    })


async def _anthropic(hass: HomeAssistant, einstellung: dict, system: str, inhalt: list,
                     verlauf: list[dict]) -> str:
    koerper = await hass.async_add_executor_job(_anthropic_koerper, einstellung, system, inhalt, verlauf)
    antwort = await _anfrage(hass, "POST", f"{_basis(einstellung)}/v1/messages", einstellung.get("nur_pq", False),
                             _kopf(einstellung), koerper)
    return "".join(t.get("text", "") for t in antwort.get("content", []) if t.get("type") == "text")


def _openai_koerper(einstellung: dict, system: str, inhalt: list, verlauf: list[dict]) -> bytes:
    """Wie _anthropic_koerper, im Format der OpenAI-kompatiblen Schnittstelle. Im Executor aufrufen."""
    teile = []
    for art, mime, daten in inhalt:
        if art == "text":
            teile.append({"type": "text", "text": daten})
        elif mime == "application/pdf":
            raise KiFehler("PDF-Dateien liest nur Claude. Bitte die Seiten als Foto ablegen.")
        else:
            teile.append({"type": "image_url",
                          "image_url": {"url": f"data:{mime};base64,{base64.b64encode(daten).decode()}"}})
    nachrichten = [{"role": "system", "content": system}, {"role": "user", "content": teile}] + verlauf
    return _json_koerper({"model": einstellung["modell"], "messages": nachrichten})


async def _openai(hass: HomeAssistant, einstellung: dict, system: str, inhalt: list,
                  verlauf: list[dict]) -> str:
    if not einstellung.get("modell"):
        raise KiFehler("Für die OpenAI-kompatible KI ist kein Modell eingestellt.")
    koerper = await hass.async_add_executor_job(_openai_koerper, einstellung, system, inhalt, verlauf)
    antwort = await _anfrage(hass, "POST", f"{_basis(einstellung)}/chat/completions", einstellung.get("nur_pq", False),
                             _kopf(einstellung), koerper)
    try:
        return antwort["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError, TypeError) as err:
        raise KiFehler(f"Unerwartete Antwort der KI: {_kurz(json.dumps(antwort))}") from err


async def rezept_lesen(hass: HomeAssistant, einstellung: dict, geraete: list[dict], *,
                       dateien: list[tuple[str, bytes]] | None = None, text: str | None = None,
                       pruefen: Any = None) -> dict:
    """Liest ein Rezept aus Fotos/PDFs (mime, bytes) und/oder Text. pruefen(dict) wirft bei ungültigem Rezept;
    dann bekommt die KI die Fehlermeldung einmal zum Nachbessern."""
    anbieter = einstellung.get("anbieter")
    if anbieter not in ("anthropic", "openai"):
        raise KiFehler(
            "Keine KI-Anbindung in Home Assistant eingestellt. Einstellungen → Kochbuch → Konfigurieren → "
            "KI-Anbindung, oder den Eingang per MCP (z. B. Claude Code) abarbeiten lassen."
        )
    inhalt: list[tuple[str, str, Any]] = [("datei", mime, daten) for mime, daten in (dateien or [])[:MAX_BILDER]]
    auftrag = "Übertrage dieses Rezept in das Format."
    if text:
        auftrag += "\n\nRezepttext:\n" + text[:30000]
    inhalt.append(("text", "", auftrag))
    if len(inhalt) == 1 and not text:
        raise KiFehler("Es gibt nichts zum Auslesen (kein Foto und kein Text).")
    system = _anweisung(geraete, hass.config.language)
    aufruf = _anthropic if anbieter == "anthropic" else _openai
    verlauf: list[dict] = []
    for versuch in (1, 2):
        roh = await aufruf(hass, einstellung, system, inhalt, verlauf)
        rezept = _json_aus(roh)
        if pruefen is None:
            return rezept
        try:
            pruefen(rezept)
            return rezept
        except Exception as err:  # noqa: BLE001 – Fehlermeldung geht zum Nachbessern an die KI
            if versuch == 2:
                raise KiFehler(f"Die KI-Antwort passt nicht ins Rezeptformat: {err}") from err
            _LOGGER.debug("KI-Antwort ungültig (%s), zweiter Versuch", err)
            verlauf = [{"role": "assistant", "content": roh},
                       {"role": "user", "content": f"Das JSON ist ungültig: {err}. Bitte vollständig korrigiert erneut senden."}]
    raise KiFehler("Die KI hat kein brauchbares Rezept geliefert.")
