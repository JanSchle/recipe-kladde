"""SQLite-Datenbank des Kochbuchs (/config/recipe_kladde/recipe_kladde.db).

Alle Methoden sind blockierend und laufen im Executor von Home Assistant. Zutaten, Schritte und
Notizen liegen als JSON im Rezept (sie werden immer zusammen gelesen und geschrieben); Bilder und
„gekocht“ haben eigene Tabellen. Volltextsuche über FTS5.
"""

from __future__ import annotations

import json
import re
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .pruefen import volltext, zaehle_hinweise

SCHEMA_VERSION = 1

_SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (schluessel TEXT PRIMARY KEY, wert TEXT);
CREATE TABLE IF NOT EXISTS rezept (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titel TEXT NOT NULL,
  kategorie TEXT,
  status TEXT NOT NULL,
  herkunft TEXT NOT NULL,
  daten TEXT NOT NULL,
  erstellt_von TEXT,
  erstellt_am TEXT NOT NULL,
  geaendert_von TEXT,
  geaendert_am TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS rezept_status ON rezept(status);
CREATE TABLE IF NOT EXISTS bild (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rezept_id INTEGER NOT NULL REFERENCES rezept(id) ON DELETE CASCADE,
  art TEXT NOT NULL,
  typ TEXT NOT NULL,
  datei_gross TEXT NOT NULL,
  datei_klein TEXT,
  breite INTEGER,
  hoehe INTEGER,
  reihenfolge INTEGER NOT NULL DEFAULT 0,
  erstellt_am TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS bild_rezept ON bild(rezept_id);
CREATE TABLE IF NOT EXISTS gekocht (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rezept_id INTEGER NOT NULL REFERENCES rezept(id) ON DELETE CASCADE,
  datum TEXT NOT NULL,
  person TEXT,
  bewertung INTEGER
);
CREATE INDEX IF NOT EXISTS gekocht_rezept ON gekocht(rezept_id);
CREATE VIRTUAL TABLE IF NOT EXISTS rezept_fts USING fts5(
  titel, inhalt, tokenize='unicode61 remove_diacritics 2'
);
"""

# Reihenfolge, in der ein Bild als Vorschau gewählt wird.
_VORSCHAU = {"gericht": 0, "zeichnung": 1, "original": 2, "schritt": 3}


def jetzt() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _suchausdruck(text: str) -> str | None:
    woerter = re.findall(r"[\wäöüÄÖÜß]+", text, flags=re.UNICODE)
    if not woerter:
        return None
    return " AND ".join(f'"{w}"*' for w in woerter[:10])


class Datenbank:
    """Zugriff auf recipe_kladde.db. Thread-sicher über eine Sperre."""

    def __init__(self, pfad: Path) -> None:
        self._pfad = pfad
        self._sperre = threading.Lock()
        self._con = sqlite3.connect(str(pfad), check_same_thread=False, isolation_level=None)
        self._con.row_factory = sqlite3.Row
        self._con.execute("PRAGMA foreign_keys = ON")
        self._con.execute("PRAGMA journal_mode = WAL")
        self._con.executescript(_SCHEMA)
        zeile = self._con.execute("SELECT wert FROM meta WHERE schluessel = 'schema'").fetchone()
        if zeile is None:
            self._con.execute("INSERT INTO meta VALUES ('schema', ?)", (str(SCHEMA_VERSION),))
        # Spätere Migrationen: hier nach int(zeile["wert"]) schrittweise anheben.

    def schliessen(self) -> None:
        with self._sperre:
            self._con.close()

    # ------------------------------------------------------------------ Rezepte

    def _rezept_zeile(self, rezept_id: int) -> sqlite3.Row | None:
        return self._con.execute("SELECT * FROM rezept WHERE id = ?", (rezept_id,)).fetchone()

    def _fts_setzen(self, rezept_id: int, rezept: dict) -> None:
        self._con.execute("DELETE FROM rezept_fts WHERE rowid = ?", (rezept_id,))
        self._con.execute(
            "INSERT INTO rezept_fts(rowid, titel, inhalt) VALUES (?, ?, ?)",
            (rezept_id, rezept["titel"], volltext(rezept)),
        )

    def anlegen(self, rezept: dict, status: str, herkunft: str, person: str | None) -> int:
        zeit = jetzt()
        with self._sperre:
            self._con.execute("BEGIN")
            try:
                cur = self._con.execute(
                    "INSERT INTO rezept (titel, kategorie, status, herkunft, daten, erstellt_von, erstellt_am,"
                    " geaendert_von, geaendert_am) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (rezept["titel"], rezept.get("kategorie"), status, herkunft,
                     json.dumps(rezept, ensure_ascii=False), person, zeit, person, zeit),
                )
                rezept_id = int(cur.lastrowid)
                self._fts_setzen(rezept_id, rezept)
                self._con.execute("COMMIT")
            except Exception:
                self._con.execute("ROLLBACK")
                raise
        return rezept_id

    def aendern(self, rezept_id: int, rezept: dict, status: str | None, person: str | None) -> None:
        with self._sperre:
            alt = self._rezept_zeile(rezept_id)
            if alt is None:
                raise KeyError(rezept_id)
            self._con.execute("BEGIN")
            try:
                self._con.execute(
                    "UPDATE rezept SET titel = ?, kategorie = ?, status = ?, daten = ?, geaendert_von = ?,"
                    " geaendert_am = ? WHERE id = ?",
                    (rezept["titel"], rezept.get("kategorie"), status or alt["status"],
                     json.dumps(rezept, ensure_ascii=False), person, jetzt(), rezept_id),
                )
                self._fts_setzen(rezept_id, rezept)
                self._con.execute("COMMIT")
            except Exception:
                self._con.execute("ROLLBACK")
                raise

    def status_setzen(self, rezept_id: int, status: str, person: str | None) -> None:
        with self._sperre:
            cur = self._con.execute(
                "UPDATE rezept SET status = ?, geaendert_von = ?, geaendert_am = ? WHERE id = ?",
                (status, person, jetzt(), rezept_id),
            )
            if cur.rowcount == 0:
                raise KeyError(rezept_id)

    def loeschen(self, rezept_id: int) -> list[str]:
        """Löscht das Rezept endgültig und gibt die Bilddateien zurück, die weg müssen."""
        with self._sperre:
            dateien = [
                d for z in self._con.execute(
                    "SELECT datei_gross, datei_klein FROM bild WHERE rezept_id = ?", (rezept_id,)
                ) for d in (z["datei_gross"], z["datei_klein"]) if d
            ]
            self._con.execute("BEGIN")
            self._con.execute("DELETE FROM rezept_fts WHERE rowid = ?", (rezept_id,))
            self._con.execute("DELETE FROM rezept WHERE id = ?", (rezept_id,))
            self._con.execute("COMMIT")
        return dateien

    def rezept(self, rezept_id: int) -> dict | None:
        with self._sperre:
            zeile = self._rezept_zeile(rezept_id)
            if zeile is None:
                return None
            bilder = [dict(b) for b in self._con.execute(
                "SELECT * FROM bild WHERE rezept_id = ? ORDER BY reihenfolge, id", (rezept_id,)
            )]
            gekocht = self._con.execute(
                "SELECT COUNT(*) AS anzahl, MAX(datum) AS zuletzt FROM gekocht WHERE rezept_id = ?",
                (rezept_id,),
            ).fetchone()
            zuletzt_von = self._con.execute(
                "SELECT person FROM gekocht WHERE rezept_id = ? ORDER BY datum DESC, id DESC LIMIT 1",
                (rezept_id,),
            ).fetchone()
        daten = json.loads(zeile["daten"])
        daten.update({
            "id": zeile["id"], "status": zeile["status"], "herkunft": zeile["herkunft"],
            "erstellt_von": zeile["erstellt_von"], "erstellt_am": zeile["erstellt_am"],
            "geaendert_von": zeile["geaendert_von"], "geaendert_am": zeile["geaendert_am"],
            "hinweise_offen": zaehle_hinweise(daten),
            "gekocht": {
                "anzahl": gekocht["anzahl"], "zuletzt": gekocht["zuletzt"],
                "zuletzt_von": zuletzt_von["person"] if zuletzt_von else None,
            },
        })
        daten["_bilder"] = bilder
        return daten

    def liste(self, status: list[str], text: str | None = None) -> list[dict]:
        sql = "SELECT * FROM rezept WHERE status IN (%s)" % ",".join("?" * len(status))
        werte: list[Any] = list(status)
        ausdruck = _suchausdruck(text) if text else None
        if text and not ausdruck:
            return []
        if ausdruck:
            sql += " AND id IN (SELECT rowid FROM rezept_fts WHERE rezept_fts MATCH ?)"
            werte.append(ausdruck)
        sql += " ORDER BY titel COLLATE NOCASE"
        with self._sperre:
            zeilen = self._con.execute(sql, werte).fetchall()
            bilder: dict[int, list[dict]] = {}
            if zeilen:
                ids = [z["id"] for z in zeilen]
                for b in self._con.execute(
                    "SELECT * FROM bild WHERE rezept_id IN (%s) ORDER BY reihenfolge, id" % ",".join("?" * len(ids)),
                    ids,
                ):
                    bilder.setdefault(b["rezept_id"], []).append(dict(b))
        ergebnis = []
        for z in zeilen:
            daten = json.loads(z["daten"])
            kandidaten = sorted(
                (b for b in bilder.get(z["id"], []) if b["typ"] != "application/pdf"),
                key=lambda b: (_VORSCHAU.get(b["art"], 9), b["reihenfolge"], b["id"]),
            )
            ergebnis.append({
                "id": z["id"], "titel": z["titel"], "untertitel": daten.get("untertitel"),
                "kategorie": z["kategorie"], "geraete": daten.get("geraete", []), "status": z["status"],
                "herkunft": z["herkunft"], "portionen": daten.get("portionen"), "zeiten": daten.get("zeiten"),
                "hinweise_offen": zaehle_hinweise(daten), "geaendert_am": z["geaendert_am"],
                "erstellt_am": z["erstellt_am"],
                "_bild": kandidaten[0] if kandidaten else None,
            })
        return ergebnis

    def anzahl(self, status: str) -> int:
        with self._sperre:
            return self._con.execute("SELECT COUNT(*) FROM rezept WHERE status = ?", (status,)).fetchone()[0]

    def alle_daten(self) -> list[dict]:
        with self._sperre:
            ids = [z["id"] for z in self._con.execute("SELECT id FROM rezept ORDER BY id")]
        return [r for r in (self.rezept(i) for i in ids) if r]

    # ------------------------------------------------------------------ Bilder

    def bild_hinzufuegen(self, rezept_id: int, art: str, typ: str, datei_gross: str, datei_klein: str | None,
                         breite: int | None, hoehe: int | None) -> int:
        with self._sperre:
            naechste = self._con.execute(
                "SELECT COALESCE(MAX(reihenfolge), -1) + 1 FROM bild WHERE rezept_id = ?", (rezept_id,)
            ).fetchone()[0]
            cur = self._con.execute(
                "INSERT INTO bild (rezept_id, art, typ, datei_gross, datei_klein, breite, hoehe, reihenfolge,"
                " erstellt_am) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (rezept_id, art, typ, datei_gross, datei_klein, breite, hoehe, naechste, jetzt()),
            )
            return int(cur.lastrowid)

    def bild(self, bild_id: int) -> dict | None:
        with self._sperre:
            zeile = self._con.execute("SELECT * FROM bild WHERE id = ?", (bild_id,)).fetchone()
        return dict(zeile) if zeile else None

    def bild_entfernen(self, rezept_id: int, bild_id: int) -> list[str]:
        with self._sperre:
            zeile = self._con.execute(
                "SELECT * FROM bild WHERE id = ? AND rezept_id = ?", (bild_id, rezept_id)
            ).fetchone()
            if zeile is None:
                return []
            self._con.execute("DELETE FROM bild WHERE id = ?", (bild_id,))
        return [d for d in (zeile["datei_gross"], zeile["datei_klein"]) if d]

    # ------------------------------------------------------------------ Gekocht

    def gekocht(self, rezept_id: int, person: str | None, bewertung: int | None) -> dict:
        with self._sperre:
            if self._rezept_zeile(rezept_id) is None:
                raise KeyError(rezept_id)
            self._con.execute(
                "INSERT INTO gekocht (rezept_id, datum, person, bewertung) VALUES (?, ?, ?, ?)",
                (rezept_id, jetzt(), person, bewertung),
            )
            zeile = self._con.execute(
                "SELECT COUNT(*) AS anzahl, MAX(datum) AS zuletzt FROM gekocht WHERE rezept_id = ?", (rezept_id,)
            ).fetchone()
        return {"anzahl": zeile["anzahl"], "zuletzt": zeile["zuletzt"]}

    # ------------------------------------------------------------------ Sicherung

    def sicherung(self, ziel: Path) -> None:
        """Konsistente Kopie der Datenbank (VACUUM INTO)."""
        if ziel.exists():
            ziel.unlink()
        with self._sperre:
            self._con.execute("VACUUM INTO ?", (str(ziel),))
