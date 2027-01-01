"""Einrichtungsassistent, Einstellungen und Küchengeräte.

- Assistent (erste Einrichtung): Name → KI-Anbindung → Zugang zur KI → Geräte aus dem Katalog → je Gerät Name und
  Zubehör → wahlweise eigene Geräte → Einkaufsliste und Timer. Die Geräte werden Unter-Einträge.
- Einstellungen (Konfigurieren): Menü mit Beschreibungen; jeder Bereich springt ins Menü zurück, gespeichert wird
  mit „Speichern und schließen“. Formulare mit einklappbaren Abschnitten.
- Küchengeräte: je Gerät ein Unter-Eintrag „geraet“ auf der Seite der Integration („Küchengerät hinzufügen“,
  „Neu konfigurieren“, „Löschen“). Ein neuer Name wird in allen Rezepten nachgezogen.
"""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant import data_entry_flow
from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    ConfigSubentryData,
    ConfigSubentryFlow,
    OptionsFlow,
    SubentryFlowResult,
)
from homeassistant.core import callback
from homeassistant.helpers.selector import (
    BooleanSelector,
    EntitySelector,
    EntitySelectorConfig,
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)

from . import ki
from .const import (
    DATA_KI,
    DOMAIN,
    OPT_EINKAUFSLISTE,
    OPT_HANDSCHRIFT,
    OPT_NAME,
    OPT_NUR_LESEN,
    OPT_TIMER,
    OPT_UEBERSCHRIFT,
    standard_name,
)
from .geraete import (ARTEN, EIGEN, STANDARD, SUBENTRY_TYP, VORLAGEN, VorlagenFehler, sprache_von, vorlage_pruefen,
                      vorlagen_fuer)

TITEL = "Recipe Kladde"
ANBIETER_AUSWAHL = ["mcp", "anthropic", "openai", "keine"]
ABSCHNITT_OFFEN = {"collapsed": False}
ABSCHNITT_ZU = {"collapsed": True}


def _namen_text(namen: list[str]) -> str:
    return ", ".join(namen)


def _namen_liste(text: str | None) -> list[str]:
    return [n.strip()[:40] for n in (text or "").split(",") if n.strip()][:10]


def _kueche_felder(opt: dict) -> dict:
    return {
        vol.Optional(OPT_EINKAUFSLISTE, description={"suggested_value": opt.get(OPT_EINKAUFSLISTE)}):
            EntitySelector(EntitySelectorConfig(domain="todo")),
        vol.Optional(OPT_TIMER, description={"suggested_value": opt.get(OPT_TIMER)}):
            EntitySelector(EntitySelectorConfig(domain="timer")),
    }


# ------------------------------------------------------------------------------------ Geräte: Formulare

def _details_schema(vorlage: dict, bisher: dict) -> vol.Schema:
    """Name und Zubehör eines Katalog-Geräts."""
    felder: dict[Any, Any] = {vol.Required("name", default=bisher.get("name", vorlage["name"])): str}
    if vorlage["art"] in ("ofen", "dampf"):
        felder[vol.Required("ebenen", default=int(bisher.get("ebenen", vorlage.get("ebenen") or 4)))] = NumberSelector(
            NumberSelectorConfig(min=1, max=8, step=1, mode=NumberSelectorMode.BOX)
        )
    if vorlage["art"] == "kuechenmaschine":
        alle_r = vorlage.get("ruehrelemente") or []
        alle_a = [a["name"] for a in vorlage.get("aufsaetze") or []]
        if alle_r:
            felder[vol.Optional("ruehrelemente", default=bisher.get("ruehrelemente", alle_r))] = SelectSelector(
                SelectSelectorConfig(options=alle_r, multiple=True)
            )
        if alle_a:
            felder[vol.Optional("aufsaetze", default=bisher.get("aufsaetze", alle_a))] = SelectSelector(
                SelectSelectorConfig(options=alle_a, multiple=True)
            )
    return vol.Schema(felder)


def _details_daten(schluessel: str, vorlage: dict, eingabe: dict, sprache: str) -> dict:
    """Daten eines Katalog-Geräts; „sprache“ legt fest, in welcher Sprache Betriebsarten und Zubehör heißen."""
    daten: dict[str, Any] = {"vorlage": schluessel, "sprache": sprache,
                             "name": (eingabe.get("name") or "").strip()[:60] or vorlage["name"]}
    if vorlage["art"] in ("ofen", "dampf"):
        daten["ebenen"] = int(eingabe.get("ebenen") or vorlage.get("ebenen") or 4)
    if vorlage["art"] == "kuechenmaschine":
        daten["ruehrelemente"] = list(eingabe.get("ruehrelemente", []))
        daten["aufsaetze"] = list(eingabe.get("aufsaetze", []))
    return daten


def _sichtbar(*arten: str) -> dict:
    return {"field": "art", "operator": "in", "value": list(arten)}


def _eigen_schema(werte: dict, weiteres: bool) -> vol.Schema:
    """Eigenes Gerät: nur die Felder, die zur gewählten Art passen, sind sichtbar."""
    def vorschlag(feld: str) -> dict:
        wert = werte.get(feld)
        return {"suggested_value": wert} if wert not in (None, "", []) else {}

    mehrzeilig = TextSelector(TextSelectorConfig(multiline=True))
    felder: dict[Any, Any] = {
        vol.Required("name", description=vorschlag("name")): str,
        vol.Required("art", default=werte.get("art", "ofen")): SelectSelector(
            SelectSelectorConfig(options=list(ARTEN), translation_key="art")
        ),
        data_entry_flow.Optional("betriebsarten", description=vorschlag("betriebsarten"),
                                 visible=_sichtbar("ofen", "dampf")): mehrzeilig,
        data_entry_flow.Optional("ebenen", description=vorschlag("ebenen"), visible=_sichtbar("ofen", "dampf")):
            NumberSelector(NumberSelectorConfig(min=1, max=8, step=1, mode=NumberSelectorMode.BOX)),
        data_entry_flow.Optional("zonen", description=vorschlag("zonen"), visible=_sichtbar("kochfeld")): str,
        data_entry_flow.Optional("stufen", description=vorschlag("stufen"),
                                 visible=_sichtbar("kochfeld", "kuechenmaschine")): str,
        data_entry_flow.Optional("ruehrelemente", description=vorschlag("ruehrelemente"),
                                 visible=_sichtbar("kuechenmaschine")): str,
        data_entry_flow.Optional("aufsaetze", description=vorschlag("aufsaetze"),
                                 visible=_sichtbar("kuechenmaschine")): str,
    }
    if weiteres:
        felder[vol.Optional("weiteres", default=False)] = BooleanSelector()
    return vol.Schema(felder)


def _werte_aus_vorlage(v: dict) -> dict:
    """Gespeicherte eigene Vorlage zurück in die Formularfelder."""
    zeilen = []
    for b in v.get("betriebsarten") or []:
        teile = [b.get("name", "")] + ["" if b.get(k) is None else str(b[k]) for k in ("vorschlag_c", "min_c", "max_c")]
        zeilen.append("; ".join(teile).rstrip("; "))
    return {
        "name": v.get("name"), "art": v.get("art"), "betriebsarten": "\n".join(zeilen), "ebenen": v.get("ebenen"),
        "zonen": ", ".join(v.get("zonen") or []), "stufen": ", ".join(v.get("stufen") or []),
        "ruehrelemente": ", ".join(v.get("ruehrelemente") or []),
        "aufsaetze": ", ".join(a["name"] for a in v.get("aufsaetze") or []),
    }


def _eigen_pruefen(eingabe: dict) -> dict:
    """Formularwerte → geprüfte eigene Vorlage (wirft VorlagenFehler)."""
    return vorlage_pruefen({
        "name": eingabe.get("name"), "art": eingabe.get("art"),
        "betriebsarten": eingabe.get("betriebsarten") or "", "ebenen": eingabe.get("ebenen"),
        "zonen": eingabe.get("zonen") or "", "stufen": eingabe.get("stufen") or "",
        "ruehrelemente": eingabe.get("ruehrelemente") or "", "aufsaetze": eingabe.get("aufsaetze") or "",
        "quelle": "von Hand eingegeben",
    })


def _eigen_daten(vorlage: dict) -> dict:
    daten = {"vorlage": EIGEN, "name": vorlage["name"], "geraet": vorlage}
    if vorlage["art"] in ("ofen", "dampf"):
        daten["ebenen"] = vorlage["ebenen"]
    return daten


def _katalog_optionen(mit_eigen: bool) -> list[SelectOptionDict]:
    optionen = [SelectOptionDict(value=k, label=v["titel"]) for k, v in VORLAGEN.items()]
    if mit_eigen:
        optionen.append(SelectOptionDict(value=EIGEN, label="✎ Eigenes Gerät von Hand"))
    return optionen


# ------------------------------------------------------------------------------------ KI-Schritte (Assistent + Menü)

class _KiSchritte:
    """KI-Anbindung und Zugang; Assistent und Einstellungen teilen sie."""

    hass: Any
    _ki: dict

    async def _ki_fertig(self) -> Any:
        raise NotImplementedError

    async def async_step_ki(self, user_input: dict[str, Any] | None = None) -> Any:
        if user_input is not None:
            anbieter = user_input["anbieter"]
            if anbieter in ("anthropic", "openai"):
                if self._ki.get("anbieter") != anbieter:
                    self._ki = {"anbieter": anbieter}
                return await self.async_step_ki_zugang()
            self._ki = {"anbieter": anbieter}
            return await self._ki_fertig()
        return self.async_show_form(
            step_id="ki",
            data_schema=vol.Schema({
                vol.Required("anbieter", default=self._ki.get("anbieter") or "mcp"): SelectSelector(
                    SelectSelectorConfig(options=ANBIETER_AUSWAHL, mode=SelectSelectorMode.LIST, translation_key="anbieter")
                ),
            }),
        )

    async def async_step_ki_zugang(self, user_input: dict[str, Any] | None = None) -> Any:
        anbieter = self._ki["anbieter"]
        fehler: dict[str, str] = {}
        platzhalter = {"fehler": ""}
        if user_input is not None:
            erweitert = user_input.get("erweitert") or {}
            url = user_input.get("url") or erweitert.get("url") or ki.STANDARD_URL[anbieter]
            einstellung = {
                "anbieter": anbieter,
                "url": url.strip().rstrip("/"),
                "modell": (user_input.get("modell") or ki.STANDARD_MODELL.get(anbieter, "")).strip(),
                "schluessel": (user_input.get("schluessel") or self._ki.get("schluessel") or "").strip(),
                "nur_pq": bool(erweitert.get("nur_pq", False)),
            }
            if anbieter == "openai" and not einstellung["modell"]:
                fehler["modell"] = "modell_fehlt"
            else:
                try:
                    await ki.verbindung_testen(self.hass, einstellung)
                except ki.KiFehler as err:
                    fehler["base"] = "verbindung"
                    platzhalter["fehler"] = str(err)
                else:
                    self._ki = einstellung
                    return await self._ki_fertig()
        felder: dict[Any, Any] = {}
        if anbieter == "openai":
            felder[vol.Required("url", default=self._ki.get("url") or ki.STANDARD_URL["openai"])] = str
        felder[vol.Optional("schluessel")] = TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD))
        felder[vol.Optional(
            "modell", description={"suggested_value": self._ki.get("modell") or ki.STANDARD_MODELL.get(anbieter, "")}
        )] = str
        erweitert: dict[Any, Any] = {}
        if anbieter == "anthropic":
            erweitert[vol.Optional("url", default=self._ki.get("url") or ki.STANDARD_URL["anthropic"])] = str
        erweitert[vol.Required("nur_pq", default=self._ki.get("nur_pq", False))] = BooleanSelector()
        felder[vol.Required("erweitert")] = data_entry_flow.section(vol.Schema(erweitert), ABSCHNITT_ZU)
        return self.async_show_form(
            step_id="ki_zugang", data_schema=vol.Schema(felder), errors=fehler, description_placeholders=platzhalter,
        )


# ------------------------------------------------------------------------------------ Einrichtungsassistent

class KochbuchConfigFlow(_KiSchritte, ConfigFlow, domain=DOMAIN):
    """Assistent für die erste Einrichtung."""

    VERSION = 3

    def __init__(self) -> None:
        self._ki: dict = {}
        self._allgemein: dict[str, Any] = {}
        self._auswahl: list[str] = []
        self._geraete: list[dict] = []
        self._eigen_anlegen = False

    @classmethod
    @callback
    def async_get_supported_subentry_types(cls, config_entry: ConfigEntry) -> dict[str, type[ConfigSubentryFlow]]:
        return {SUBENTRY_TYP: GeraetSubentryFlow}

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return KochbuchOptionsFlow()

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            self._allgemein = {
                OPT_NAME: ((user_input.get(OPT_NAME) or "").strip() or standard_name(self.hass.config.language))[:40],
                OPT_UEBERSCHRIFT: (user_input.get(OPT_UEBERSCHRIFT) or "").strip()[:80],
            }
            return await self.async_step_ki()
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema({
                vol.Required(OPT_NAME, default=standard_name(self.hass.config.language)): str,
                vol.Optional(OPT_UEBERSCHRIFT): str,
            }),
        )

    async def _ki_fertig(self) -> ConfigFlowResult:
        return await self.async_step_geraete()

    def _name_frei(self, name: str) -> bool:
        return not any(g["name"].casefold() == name.casefold() for g in self._geraete)

    async def async_step_geraete(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            self._auswahl = [v for v in user_input.get("vorlagen", []) if v in VORLAGEN]
            self._geraete = []
            self._eigen_anlegen = bool(user_input.get("eigenes"))
            if self._auswahl:
                return await self.async_step_geraet()
            return await self._nach_auswahl()
        return self.async_show_form(
            step_id="geraete",
            data_schema=vol.Schema({
                vol.Optional("vorlagen", default=[g["vorlage"] for g in STANDARD]):
                    SelectSelector(SelectSelectorConfig(options=_katalog_optionen(False), multiple=True,
                                                        translation_key="vorlage")),
                vol.Optional("eigenes", default=False): BooleanSelector(),
            }),
        )

    async def async_step_geraet(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        schluessel = self._auswahl[len(self._geraete)]
        sprache = sprache_von(self.hass.config.language)
        vorlage = vorlagen_fuer(sprache)[schluessel]
        fehler: dict[str, str] = {}
        if user_input is not None:
            daten = _details_daten(schluessel, vorlage, user_input, sprache)
            if not self._name_frei(daten["name"]):
                fehler["name"] = "name_doppelt"
            else:
                self._geraete.append(daten)
                if len(self._geraete) < len(self._auswahl):
                    return await self.async_step_geraet()
                return await self._nach_auswahl()
        return self.async_show_form(
            step_id="geraet", data_schema=_details_schema(vorlage, {}), errors=fehler,
            description_placeholders={"geraet": vorlage["titel"]},
        )

    async def _nach_auswahl(self) -> ConfigFlowResult:
        if self._eigen_anlegen:
            return await self.async_step_eigenes_geraet()
        return await self.async_step_kueche()

    async def async_step_eigenes_geraet(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        fehler: dict[str, str] = {}
        platzhalter = {"fehler": ""}
        if user_input is not None:
            try:
                vorlage = _eigen_pruefen(user_input)
            except VorlagenFehler as err:
                fehler["base"] = "vorlage"
                platzhalter["fehler"] = str(err)
            else:
                if not self._name_frei(vorlage["name"]):
                    fehler["name"] = "name_doppelt"
                else:
                    self._geraete.append(_eigen_daten(vorlage))
                    if user_input.get("weiteres"):
                        return self.async_show_form(step_id="eigenes_geraet", data_schema=_eigen_schema({}, True),
                                                    description_placeholders={"fehler": ""})
                    return await self.async_step_kueche()
        return self.async_show_form(step_id="eigenes_geraet", data_schema=_eigen_schema(user_input or {}, True),
                                    errors=fehler, description_placeholders=platzhalter)

    async def async_step_kueche(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            unter = [
                ConfigSubentryData(data=g, subentry_type=SUBENTRY_TYP, title=g["name"], unique_id=g["name"].casefold())
                for g in self._geraete
            ]
            return self.async_create_entry(
                title=TITEL,
                data={DATA_KI: self._ki},
                options={
                    **self._allgemein,
                    OPT_NUR_LESEN: [],
                    OPT_HANDSCHRIFT: [],
                    OPT_EINKAUFSLISTE: user_input.get(OPT_EINKAUFSLISTE) or None,
                    OPT_TIMER: user_input.get(OPT_TIMER) or None,
                },
                subentries=unter,
            )
        return self.async_show_form(step_id="kueche", data_schema=vol.Schema(_kueche_felder({})))


# ------------------------------------------------------------------------------------ Einstellungen (Menü)

class KochbuchOptionsFlow(_KiSchritte, OptionsFlow):
    """Menü mit Rücksprung: Änderungen sammeln, am Ende einmal speichern."""

    def __init__(self) -> None:
        self._bereit = False

    def _start(self) -> None:
        if not self._bereit:
            self._optionen: dict[str, Any] = dict(self.config_entry.options)
            self._ki = dict(self.config_entry.data.get(DATA_KI, {}))
            self._ki_geaendert = False
            self._geaendert: list[str] = []
            self._bereit = True

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        self._start()
        offen = ", ".join(self._geaendert)
        return self.async_show_menu(
            step_id="init",
            menu_options=["allgemein", "ki", "speichern"],
            description_placeholders={"offen": offen or "–"},
        )

    async def async_step_allgemein(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        self._start()
        opt = self._optionen
        if user_input is not None:
            seite = user_input.get("seite") or {}
            rechte = user_input.get("rechte") or {}
            kueche = user_input.get("kueche") or {}
            name = (seite.get(OPT_NAME) or "").strip() or standard_name(self.hass.config.language)
            self._optionen.update({
                OPT_NAME: name[:40],
                OPT_UEBERSCHRIFT: (seite.get(OPT_UEBERSCHRIFT) or "").strip()[:80],
                OPT_HANDSCHRIFT: _namen_liste(seite.get(OPT_HANDSCHRIFT)),
                OPT_NUR_LESEN: rechte.get(OPT_NUR_LESEN, []),
                OPT_EINKAUFSLISTE: kueche.get(OPT_EINKAUFSLISTE) or None,
                OPT_TIMER: kueche.get(OPT_TIMER) or None,
            })
            if "Allgemein" not in self._geaendert:
                self._geaendert.append("Allgemein")
            return await self.async_step_init()
        benutzer = [u for u in await self.hass.auth.async_get_users() if not u.system_generated and u.is_active]
        optionen = [
            SelectOptionDict(value=u.id, label=u.name or u.id) for u in sorted(benutzer, key=lambda u: u.name or "")
        ]
        return self.async_show_form(
            step_id="allgemein",
            data_schema=vol.Schema({
                vol.Required("seite"): data_entry_flow.section(vol.Schema({
                    vol.Required(OPT_NAME, default=opt.get(OPT_NAME, standard_name(self.hass.config.language))): str,
                    vol.Optional(OPT_UEBERSCHRIFT, description={"suggested_value": opt.get(OPT_UEBERSCHRIFT, "")}): str,
                    vol.Optional(
                        OPT_HANDSCHRIFT, description={"suggested_value": _namen_text(opt.get(OPT_HANDSCHRIFT, []))}
                    ): TextSelector(TextSelectorConfig()),
                }), ABSCHNITT_OFFEN),
                vol.Required("kueche"): data_entry_flow.section(vol.Schema(_kueche_felder(opt)), ABSCHNITT_OFFEN),
                vol.Required("rechte"): data_entry_flow.section(vol.Schema({
                    vol.Optional(OPT_NUR_LESEN, default=opt.get(OPT_NUR_LESEN, [])): SelectSelector(
                        SelectSelectorConfig(options=optionen, multiple=True)
                    ),
                }), ABSCHNITT_ZU),
            }),
        )

    async def _ki_fertig(self) -> ConfigFlowResult:
        self._ki_geaendert = True
        if "KI-Anbindung" not in self._geaendert:
            self._geaendert.append("KI-Anbindung")
        return await self.async_step_init()

    async def async_step_speichern(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        self._start()
        if self._ki_geaendert:
            self.hass.config_entries.async_update_entry(
                self.config_entry, data={**self.config_entry.data, DATA_KI: self._ki}
            )
        return self.async_create_entry(data=self._optionen)


# ------------------------------------------------------------------------------------ Küchengerät (Unter-Eintrag)

class GeraetSubentryFlow(ConfigSubentryFlow):
    """Ein Küchengerät hinzufügen (aus dem Katalog oder eigenes) oder ändern."""

    def __init__(self) -> None:
        self._schluessel: str | None = None

    def _namen_belegt(self, name: str, ausser: str | None = None) -> bool:
        return any(
            s.subentry_type == SUBENTRY_TYP and s.subentry_id != ausser and s.title.casefold() == name.casefold()
            for s in self._get_entry().subentries.values()
        )

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> SubentryFlowResult:
        if user_input is not None:
            self._schluessel = user_input["vorlage"]
            if self._schluessel == EIGEN:
                return await self.async_step_eigen()
            return await self.async_step_details()
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema({
                vol.Required("vorlage"): SelectSelector(
                    SelectSelectorConfig(options=_katalog_optionen(True), translation_key="vorlage")
                ),
            }),
        )

    async def async_step_details(self, user_input: dict[str, Any] | None = None) -> SubentryFlowResult:
        aendern = self.source == "reconfigure"
        sub = self._get_reconfigure_subentry() if aendern else None
        schluessel = sub.data["vorlage"] if sub else self._schluessel
        # Ein bestehendes Gerät behält seine Sprache (ohne Angabe deutsch), ein neues nimmt die der Installation.
        sprache = sprache_von(sub.data.get("sprache")) if sub else sprache_von(self.hass.config.language)
        vorlage = vorlagen_fuer(sprache)[schluessel]
        fehler: dict[str, str] = {}
        if user_input is not None:
            daten = _details_daten(schluessel, vorlage, user_input, sprache)
            if self._namen_belegt(daten["name"], sub.subentry_id if sub else None):
                fehler["name"] = "name_doppelt"
            elif sub is not None:
                return self._geaendert(sub, daten)
            else:
                return self.async_create_entry(title=daten["name"], data=daten, unique_id=daten["name"].casefold())
        return self.async_show_form(
            step_id="details", data_schema=_details_schema(vorlage, dict(sub.data) if sub else {}), errors=fehler,
            description_placeholders={"geraet": vorlage["titel"]},
        )

    async def async_step_eigen(self, user_input: dict[str, Any] | None = None) -> SubentryFlowResult:
        aendern = self.source == "reconfigure"
        sub = self._get_reconfigure_subentry() if aendern else None
        fehler: dict[str, str] = {}
        platzhalter = {"fehler": ""}
        if user_input is not None:
            try:
                vorlage = _eigen_pruefen(user_input)
            except VorlagenFehler as err:
                fehler["base"] = "vorlage"
                platzhalter["fehler"] = str(err)
            else:
                if self._namen_belegt(vorlage["name"], sub.subentry_id if sub else None):
                    fehler["name"] = "name_doppelt"
                elif sub is not None:
                    return self._geaendert(sub, _eigen_daten(vorlage))
                else:
                    return self.async_create_entry(title=vorlage["name"], data=_eigen_daten(vorlage),
                                                   unique_id=vorlage["name"].casefold())
        werte = user_input or (_werte_aus_vorlage(dict(sub.data).get("geraet") or {}) if sub else {})
        return self.async_show_form(step_id="eigen", data_schema=_eigen_schema(werte, False), errors=fehler,
                                    description_placeholders=platzhalter)

    async def async_step_reconfigure(self, user_input: dict[str, Any] | None = None) -> SubentryFlowResult:
        sub = self._get_reconfigure_subentry()
        if sub.data.get("vorlage") == EIGEN:
            return await self.async_step_eigen()
        if sub.data.get("vorlage") not in VORLAGEN:
            return self.async_abort(reason="vorlage_unbekannt")
        return await self.async_step_details()

    def _geaendert(self, sub, daten: dict) -> SubentryFlowResult:
        """Gerät speichern; bei neuem Namen die Rezepte nachziehen (Dienst-Logik „Gerät umbenennen“)."""
        alt, neu = sub.title, daten["name"]
        ergebnis = self.async_update_and_abort(self._get_entry(), sub, data=daten, title=neu, unique_id=neu.casefold())
        if alt != neu:
            kb = self.hass.data.get(DOMAIN, {}).get("recipe_kladde")
            if kb is not None:
                self.hass.async_create_task(kb.geraet_umbenennen(alt, neu, None), "recipe_kladde_geraet_umbenennen")
        return ergebnis
