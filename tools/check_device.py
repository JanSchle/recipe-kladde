#!/usr/bin/env python3
"""Checks device catalog files (JSON) the same way the integration does when it loads them.

Usage:   python3 tools/check_device.py [file.json ...]
Without arguments every file in custom_components/recipe_kladde/katalog/ is checked.
Exit code 0 = all fine, 1 = at least one file is invalid.

Needs nothing but Python 3.9+; it imports the integration's own geraete.py, so the rules cannot drift.
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

WURZEL = Path(__file__).resolve().parents[1]
KATALOG = WURZEL / "custom_components" / "recipe_kladde" / "katalog"

spec = importlib.util.spec_from_file_location("geraete", WURZEL / "custom_components" / "recipe_kladde" / "geraete.py")
geraete = importlib.util.module_from_spec(spec)
spec.loader.exec_module(geraete)


def main(argumente: list[str]) -> int:
    dateien = [Path(a) for a in argumente] or sorted(KATALOG.glob("*.json"))
    if not dateien:
        print("No files to check.")
        return 0
    fehler = 0
    for pfad in dateien:
        try:
            v = geraete.katalog_datei_pruefen(pfad)
            geraete.geraet_bauen({"vorlage": pfad.stem}, {pfad.stem: geraete._vorlage_laden(v)})
            art = v["art"]
            umfang = (
                f"{len(v.get('betriebsarten', []))} modes" if art in ("ofen", "dampf")
                else f"{len(v.get('stufen', []))} levels"
            )
            print(f"ok    {pfad.name}: {v['titel']} ({art}, {umfang})")
        except geraete.VorlagenFehler as err:
            fehler += 1
            print(f"FAIL  {pfad.name}: {err}")
        except Exception as err:  # noqa: BLE001 - report every problem, never crash the whole check
            fehler += 1
            print(f"FAIL  {pfad.name}: unexpected error {err!r}")
    return 1 if fehler else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
