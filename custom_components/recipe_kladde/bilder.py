"""Bilder des Kochbuchs: prüfen, Metadaten entfernen, drehen, verkleinern, ablegen.

Blockierend, läuft im Executor. Fotos werden immer neu als JPEG geschrieben; dabei gehen EXIF, GPS,
XMP und IPTC verloren (Pillow schreibt sie nur, wenn man sie ausdrücklich übergibt).
"""

from __future__ import annotations

import io
import re
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_BYTES = 15 * 1024 * 1024
GROSS = 1600
KLEIN = 480
_MAX_PIXEL = 60_000_000

_SVG_VERBOTEN = re.compile(
    r"<\s*script|<\s*foreignObject|<\s*iframe|<\s*object|<\s*embed|javascript:|\bon[a-z]+\s*=|"
    r"(?:xlink:)?href\s*=\s*[\"']\s*(?!#|data:image/)",
    re.IGNORECASE,
)


class BildFehler(ValueError):
    """Bild nicht verwendbar, Meldung zum Anzeigen."""


@dataclass
class Verarbeitet:
    typ: str
    gross: bytes
    klein: bytes | None
    breite: int | None
    hoehe: int | None
    endung: str


def _jpeg(bild: Image.Image, kante: int, qualitaet: int) -> bytes:
    kopie = bild.copy()
    kopie.thumbnail((kante, kante), Image.Resampling.LANCZOS)
    puffer = io.BytesIO()
    kopie.save(puffer, "JPEG", quality=qualitaet, optimize=True, progressive=True)
    return puffer.getvalue()


def svg_pruefen(roh: bytes) -> str:
    if len(roh) > 2 * 1024 * 1024:
        raise BildFehler("Die Zeichnung ist größer als 2 MB.")
    try:
        text = roh.decode("utf-8")
    except UnicodeDecodeError as err:
        raise BildFehler("Die Zeichnung ist kein UTF-8-Text.") from err
    if not re.match(r"^\s*(<\?xml[^>]*>\s*)?(<!--.*?-->\s*)*<svg[\s>]", text, re.DOTALL):
        raise BildFehler("Die Datei ist keine SVG-Zeichnung.")
    treffer = _SVG_VERBOTEN.search(text)
    if treffer:
        raise BildFehler(f"Die Zeichnung enthält nicht erlaubte Teile ({treffer.group(0)[:30]}).")
    return text


def verarbeiten(roh: bytes, svg_erlaubt: bool = False) -> Verarbeitet:
    if len(roh) > MAX_BYTES:
        raise BildFehler("Die Datei ist größer als 15 MB.")
    if roh[:5] == b"%PDF-":
        return Verarbeitet("application/pdf", roh, None, None, None, ".pdf")
    kopf = roh[:300].lstrip().lower()
    if kopf.startswith(b"<?xml") or kopf.startswith(b"<svg") or kopf.startswith(b"<!--"):
        if not svg_erlaubt:
            raise BildFehler("Zeichnungen (SVG) kann nur Claude über die Dienste ablegen.")
        svg_pruefen(roh)
        return Verarbeitet("image/svg+xml", roh, None, None, None, ".svg")
    try:
        with Image.open(io.BytesIO(roh)) as bild:
            if bild.width * bild.height > _MAX_PIXEL:
                raise BildFehler("Das Bild hat zu viele Pixel.")
            bild = ImageOps.exif_transpose(bild)
            if bild.mode in ("RGBA", "LA", "P"):
                bild = bild.convert("RGBA")
                grund = Image.new("RGB", bild.size, (255, 255, 255))
                grund.paste(bild, mask=bild.split()[-1])
                bild = grund
            elif bild.mode != "RGB":
                bild = bild.convert("RGB")
            gross = _jpeg(bild, GROSS, 85)
            klein = _jpeg(bild, KLEIN, 80)
            with Image.open(io.BytesIO(gross)) as fertig:
                breite, hoehe = fertig.size
    except UnidentifiedImageError as err:
        raise BildFehler(
            "Das Bildformat kenne ich nicht. JPEG, PNG oder WebP gehen; am iPhone in den Kamera-Einstellungen "
            "„Maximale Kompatibilität“ wählen."
        ) from err
    except (OSError, Image.DecompressionBombError) as err:
        raise BildFehler(f"Das Bild ist beschädigt oder zu groß: {err}") from err
    return Verarbeitet("image/jpeg", gross, klein, breite, hoehe, ".jpg")


def ablegen(basis: Path, rezept_id: int, v: Verarbeitet) -> tuple[str, str | None]:
    """Schreibt die Dateien unter bilder/<rezept_id>/ und gibt die Pfade relativ zu basis zurück."""
    ordner = basis / "bilder" / str(rezept_id)
    ordner.mkdir(parents=True, exist_ok=True)
    kennung = uuid.uuid4().hex[:12]
    gross = ordner / f"{kennung}-gross{v.endung}"
    gross.write_bytes(v.gross)
    klein_rel = None
    if v.klein is not None:
        klein = ordner / f"{kennung}-klein.jpg"
        klein.write_bytes(v.klein)
        klein_rel = str(klein.relative_to(basis))
    return str(gross.relative_to(basis)), klein_rel


def entfernen(basis: Path, dateien: list[str]) -> None:
    for rel in dateien:
        pfad = (basis / rel).resolve()
        if basis.resolve() in pfad.parents and pfad.is_file():
            pfad.unlink()
    # leere Rezeptordner aufräumen
    for ordner in (basis / "bilder").iterdir():
        if ordner.is_dir() and not any(ordner.iterdir()):
            ordner.rmdir()


def eingang_lesen(basis: Path, datei: str) -> bytes:
    if not re.match(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$", datei):
        raise BildFehler(f"„{datei}“: nur ein einfacher Dateiname ohne Pfad ist erlaubt.")
    eingang = (basis / "eingang").resolve()
    pfad = (eingang / datei).resolve()
    if pfad.parent != eingang or not pfad.is_file():
        raise BildFehler(f"„{datei}“ liegt nicht im Eingang (/config/recipe_kladde/eingang).")
    if pfad.stat().st_size > MAX_BYTES:
        raise BildFehler(f"„{datei}“ ist größer als 15 MB.")
    return pfad.read_bytes()


def eingang_entfernen(basis: Path, datei: str) -> None:
    pfad = (basis / "eingang" / datei)
    if pfad.is_file():
        pfad.unlink()


# ---------------------------------------------------------------------- Uploads der Seite

def upload_ablegen(basis: Path, v: Verarbeitet) -> str:
    upload_id = "u-" + uuid.uuid4().hex
    ordner = basis / "eingang" / ".uploads"
    ordner.mkdir(parents=True, exist_ok=True)
    (ordner / f"{upload_id}-gross{v.endung}").write_bytes(v.gross)
    if v.klein is not None:
        (ordner / f"{upload_id}-klein.jpg").write_bytes(v.klein)
    return upload_id


def upload_dateien(basis: Path, upload_id: str) -> tuple[Path | None, Path | None]:
    if not re.match(r"^u-[0-9a-f]{32}$", upload_id):
        return None, None
    ordner = basis / "eingang" / ".uploads"
    gross = next(iter(sorted(ordner.glob(f"{upload_id}-gross.*"))), None)
    klein = ordner / f"{upload_id}-klein.jpg"
    return gross, (klein if klein.is_file() else None)


def uploads_aufraeumen(basis: Path, alter_s: int = 24 * 3600) -> int:
    ordner = basis / "eingang" / ".uploads"
    grenze = time.time() - alter_s
    anzahl = 0
    for datei in ordner.glob("u-*"):
        if datei.stat().st_mtime < grenze:
            datei.unlink()
            anzahl += 1
    return anzahl
