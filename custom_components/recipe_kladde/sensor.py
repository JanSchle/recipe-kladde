"""Sensoren: Anzahl der Rezepte und der Fotos im Eingang."""

from __future__ import annotations

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, SIGNAL_GEAENDERT, SIGNAL_KUECHE


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    async_add_entities([
        KochbuchZaehler(entry, "rezepte", "Recipe Kladde Rezepte", "fertig", "mdi:book-open-page-variant"),
        KochbuchZaehler(entry, "eingang", "Recipe Kladde Eingang", "eingang", "mdi:tray-arrow-down"),
        KochbuchKueche(entry),
    ])


class KochbuchKueche(SensorEntity):
    """sensor.recipe_kladde_kuche: zuletzt im Kochmodus geöffnetes Rezept (Karte im Küchen-Dashboard); nachts geleert."""

    _attr_should_poll = False
    _attr_name = "Recipe Kladde Küche"
    _attr_icon = "mdi:chef-hat"

    def __init__(self, entry: ConfigEntry) -> None:
        self._attr_unique_id = f"{entry.entry_id}_kueche"

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_KUECHE, self._aktualisieren))
        self._aktualisieren()

    @callback
    def _aktualisieren(self) -> None:
        kb = self.hass.data.get(DOMAIN, {}).get("recipe_kladde")
        if kb is None:
            return
        self._attr_native_value = kb.kueche.titel
        self._attr_extra_state_attributes = kb.kueche.attribute()
        self.async_write_ha_state()


class KochbuchZaehler(SensorEntity):
    _attr_should_poll = False
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = None

    def __init__(self, entry: ConfigEntry, schluessel: str, name: str, status: str, icon: str) -> None:
        self._status = status
        self._attr_unique_id = f"{entry.entry_id}_{schluessel}"
        self._attr_name = name
        self._attr_icon = icon
        self._attr_native_value = None

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_GEAENDERT, self._neu_zaehlen))
        await self._zaehlen()

    @callback
    def _neu_zaehlen(self) -> None:
        self.hass.async_create_task(self._zaehlen())

    async def _zaehlen(self) -> None:
        kb = self.hass.data.get(DOMAIN, {}).get("recipe_kladde")
        if kb is None:
            return
        self._attr_native_value = await self.hass.async_add_executor_job(kb.db.anzahl, self._status)
        self.async_write_ha_state()
