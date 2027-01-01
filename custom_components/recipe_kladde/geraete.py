"""Gerätekatalog: Vorlagen, aus denen man in den Optionen die eigenen Küchengeräte wählt.

Je Gerät speichern die Optionen nur die Vorlage und die eigenen Angaben, z. B.
{"vorlage": "miele_do6860", "name": "Dialoggarer", "ebenen": 4}. Rezeptschritte verweisen auf den
Namen des Geräts; Betriebsarten, Temperaturen und Zubehör kommen aus der Vorlage.
"""

from __future__ import annotations

from typing import Any

# Betriebsart: (Vorschlag, Minimum, Maximum) in °C; None = ohne Temperatur.
OFEN_ALLGEMEIN = {
    "Ober-/Unterhitze": (180, 50, 275),
    "Umluft": (160, 50, 250),
    "Oberhitze": (180, 50, 275),
    "Unterhitze": (180, 50, 275),
    "Grill": (240, 150, 275),
    "Umluftgrill": (200, 100, 250),
    "Pizzastufe": (200, 50, 275),
    "Auftauen": (None, None, None),
    "Warmhalten": (70, 50, 100),
}

# Miele Dialoggarer DO 6860: wörtlich aus der Gebrauchsanweisung (M.-Nr. 11 580 160, S. 52/53,
# „Haupt- und Untermenüs“), Schreibweise mit ß.
OFEN_MIELE_DO6860 = {
    "Heißluft Plus": (160, 30, 250),
    "Ober-/Unterhitze": (180, 30, 280),
    "Klimagaren": (160, 130, 250),
    "Intensivbacken": (170, 50, 250),
    "Bratautomatik": (160, 100, 230),
    "Unterhitze": (190, 100, 280),
    "Oberhitze": (190, 100, 250),
    "Grill groß": (240, 200, 300),
    "Grill klein": (240, 200, 300),
    "Umluftgrill": (200, 100, 260),
    "M Chef + Heißluft Plus": (180, 30, 250),
    "M Chef + Ober-/Unterhitze": (200, 30, 280),
    "M Chef + Klimagaren": (180, 130, 250),
    "M Chef + Intensivbacken": (190, 50, 250),
    "M Chef + Bratautomatik": (180, 100, 230),
    "M Chef + Grill groß": (240, 200, 300),
    "M Chef + Umluftgrill": (200, 100, 260),
    "Auftauen": (None, None, None),
    "Dörren": (80, 50, 100),
    "Geschirr wärmen": (50, 50, 80),
    "Hefeteig gehen lassen": (35, 30, 50),
    "Niedertemperaturgaren": (100, 80, 120),
}

# BSH-Backöfen: Name und Temperaturbereich wörtlich aus „5.1 Heizarten“ bzw. „4.5 Heizarten“ der jeweiligen
# Gebrauchs- und Montageanleitung (Download 01.01.2027 von media3.bsh-group.com bzw. media3.neff-international.com).
# Die Vorschlagstemperaturen (erste Zahl) sind übliche Werte und stehen nicht in der Anleitung. Grill, große/kleine
# Fläche haben bei Siemens/Bosch nur Grillstufen 1–3 (schwach/mittel/stark) und daher keine Temperatur.
# Siemens HB774G1.1, Anleitung 9002039065 B (5 Einschubhöhen).
OFEN_SIEMENS_HB774G1 = {
    "3D Heißluft": (160, 30, 275),
    "Ober-/Unterhitze": (180, 30, 300),
    "Heißluft Sanft": (170, 125, 250),
    "Ober-/Unterhitze Sanft": (180, 150, 250),
    "Umluftgrillen": (200, 30, 300),
    "Grill, große Fläche": (None, None, None),
    "Grill, kleine Fläche": (None, None, None),
    "Pizzastufe": (200, 30, 275),
    "coolStart-Funktion": (200, 30, 275),
    "Sanftgaren": (90, 70, 120),
    "Unterhitze": (180, 30, 250),
    "Warmhalten": (70, 50, 100),
    "Geschirr vorwärmen": (50, 30, 90),
    "Air Fry": (200, 30, 300),
}

# Bosch HBG774K.1F, Anleitung 9001938561 B (5 Einschubhöhen).
OFEN_BOSCH_HBG774K = {
    "3D Heißluft": (160, 30, 275),
    "Ober-/Unterhitze": (180, 30, 300),
    "Sanfte Heißluft": (170, 125, 250),
    "Air Fry": (200, 30, 300),
    "Sanfte Ober-/Unterhitze": (180, 150, 250),
    "Umluftgrillen": (200, 30, 300),
    "Grill, große Fläche": (None, None, None),
    "Grill, kleine Fläche": (None, None, None),
    "Pizzastufe": (200, 30, 275),
    "Sanftgaren": (90, 70, 120),
    "Auftauen": (40, 30, 60),
    "Unterhitze": (180, 30, 250),
    "Warmhalten": (70, 50, 100),
    "Geschirr vorwärmen": (50, 30, 90),
}

# Neff B57CR22.0 (Slide&Hide), Anleitung 9001612390 D (4 Einschubhöhen).
OFEN_NEFF_B57CR22 = {
    "CircoTherm Heißluft": (160, 40, 200),
    "Ober-/Unterhitze": (180, 50, 275),
    "Thermogrillen": (200, 50, 250),
    "Pizzastufe": (200, 50, 275),
    "Brotbackstufe": (220, 180, 240),
    "Grill große Fläche": (240, 50, 290),
    "Grill kleine Fläche": (240, 50, 290),
    "Unterhitze": (180, 50, 250),
    "Sanftgaren": (90, 70, 120),
    "Gärstufe": (40, 35, 55),
    "Ober-/Unterhitze Eco": (180, 50, 275),
    "CircoTherm Eco": (160, 40, 200),
}

DAMPF_ALLGEMEIN = {
    "Dampfgaren": (100, 40, 100),
    "Erhitzen": (100, 80, 100),
    "Auftauen": (60, 50, 60),
    "Einkochen": (90, 80, 100),
}

# Miele Dampfgarer DG 7140/7240 (Gebrauchsanweisung M.-Nr. 11 084 600, S. 42); gilt laut Nutzerbestätigung
# auch für den DG 6600, für den Miele keine Anleitung mehr anbietet. Menügaren, Entsaften, Joghurt u. a. sind
# dort Anwendungen der Betriebsart Dampfgaren, keine eigenen.
DAMPF_MIELE = {
    "Dampfgaren": (100, 40, 100),
    "Erhitzen": (100, 80, 100),
    "Auftauen": (60, 50, 60),
    "Eco-Dampfgaren": (100, 40, 100),
    "Blanchieren": (None, None, None),
    "Einkochen": (90, 80, 100),
    "Geschirr entkeimen": (None, None, None),
    "Hefeteig gehen lassen": (None, None, None),
}

STUFEN_KOCHFELD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "P"]

# BORA Tepan-Edelstahlgrill PKT11 (Professional 2.0): Bedienungsanleitung PKT11UMDE-001, Tab. 3.1 und 5.9.
# Stufen 1–9 = 150–230 °C in 10-Grad-Schritten, P = 250 °C; niedrige Stufen 80–140 °C, Reinigung 70 °C.
TEPAN_PKT11_STUFEN = [{"name": str(i), "temperatur_c": 140 + 10 * i} for i in range(1, 10)] + [
    {"name": "P", "temperatur_c": 250}
]

STUFEN_KUECHENMASCHINE = ["min", "1", "2", "3", "4", "5", "6", "7", "8", "max", "Puls"]

VORLAGEN: dict[str, dict[str, Any]] = {
    "backofen": {
        "titel": "Backofen (allgemein)", "name": "Backofen", "art": "ofen", "ebenen": 4,
        "betriebsarten": OFEN_ALLGEMEIN, "quelle": "übliche Betriebsarten eines Backofens",
    },
    "miele_do6860": {
        "titel": "Miele Dialoggarer DO 6860", "name": "Dialoggarer", "art": "ofen", "ebenen": 4,
        "betriebsarten": OFEN_MIELE_DO6860, "quelle": "Miele DO 6860, Gebrauchsanweisung",
    },
    "siemens_hb774g1": {
        "titel": "Siemens Einbaubackofen HB774G1.1 (iQ700)", "name": "Backofen", "art": "ofen", "ebenen": 5,
        "betriebsarten": OFEN_SIEMENS_HB774G1, "quelle": "Siemens HB774G1.1, Anleitung 9002039065 B",
    },
    "bosch_hbg774k1f": {
        "titel": "Bosch Einbaubackofen HBG774K.1F", "name": "Backofen", "art": "ofen", "ebenen": 5,
        "betriebsarten": OFEN_BOSCH_HBG774K, "quelle": "Bosch HBG774K.1F, Anleitung 9001938561 B",
    },
    "neff_b57cr22": {
        "titel": "Neff Einbaubackofen B57CR22.0", "name": "Backofen", "art": "ofen", "ebenen": 4,
        "betriebsarten": OFEN_NEFF_B57CR22, "quelle": "Neff B57CR22.0, Anleitung 9001612390 D",
    },
    "dampfgarer": {
        "titel": "Dampfgarer (allgemein)", "name": "Dampfgarer", "art": "dampf", "ebenen": 3,
        "betriebsarten": DAMPF_ALLGEMEIN, "quelle": "übliche Betriebsarten eines Dampfgarers",
    },
    "miele_dg7x40": {
        "titel": "Miele Dampfgarer DG 7140 / DG 7240 / DG 6600", "name": "Dampfgarer", "art": "dampf", "ebenen": 4,
        "betriebsarten": DAMPF_MIELE, "quelle": "Miele DG 7140/7240, Gebrauchsanweisung",
    },
    "kuechenmaschine": {
        "titel": "Küchenmaschine (allgemein)", "name": "Küchenmaschine", "art": "kuechenmaschine",
        "ruehrelemente": ["Flachrührer", "Schneebesen", "Knethaken"],
        "aufsaetze": [],
        "stufen": STUFEN_KUECHENMASCHINE,
    },
    "kenwood_cooking_chef_xl": {
        "titel": "Kenwood Cooking Chef XL", "name": "Cooking Chef XL", "art": "kuechenmaschine",
        "ruehrelemente": ["K-Haken", "Schneebesen", "Flexi-Rührelement", "Knethaken"],
        "aufsaetze": [
            {
                "name": "MultiPro-Zerkleinerer",
                "einsaetze": [
                    "Messer", "Scheibe A (verstellbar)", "Scheibe B (extrafein)", "Scheibe C (fein raspeln)",
                    "Scheibe D (grob raspeln)", "Scheibe E (Julienne)", "Würfeln",
                ],
            },
            {"name": "Würfelschneider", "einsaetze": []},
            {
                "name": "Trommelraffel",
                "einsaetze": [
                    "Trommel 1 (fein raspeln)", "Trommel 2 (grob raspeln)", "Trommel 3 (dünne Scheiben)",
                    "Trommel 4 (dicke Scheiben)", "Trommel 5 (reiben)",
                ],
            },
        ],
        "stufen": STUFEN_KUECHENMASCHINE,
    },
    # Bosch MUM5 (MUM5..7.): Gebrauchsanleitung 8001109363 A, „Teile und Bedienelemente“ (Drehschalter 1–7 und
    # Momentschaltung) und „Zubehör“. Bei MUM5..4. reicht der Drehschalter nur bis 4.
    "bosch_mum5": {
        "titel": "Bosch Universal-Küchenmaschine MUM5 (MUM5..7.)", "name": "MUM5", "art": "kuechenmaschine",
        "ruehrelemente": ["Rührbesen", "Schlagbesen", "Knethaken", "Profi Flexi-Rührbesen", "Profi Schlagbesen"],
        "aufsaetze": [
            {"name": "Durchlaufschnitzler MUZ5DS1", "einsaetze": [
                "Schneidwendescheibe (dick / dünn)", "Raspelwendescheibe (grob / fein)", "Reibscheibe mittelfein",
                "Reibscheibe grob", "Asia-Gemüse-Scheibe", "Pommes-Frites-Scheibe", "Kartoffelpuffer-Rösti-Scheibe",
            ]},
            {"name": "Würfelschneider MUZ5CC2", "einsaetze": []},
            {"name": "Multimixer MUZ5MM1", "einsaetze": []},
            {"name": "Mixer-Aufsatz", "einsaetze": []},
            {"name": "Multi-Zerkleinerer MUZ45XCG1", "einsaetze": []},
            {"name": "Zitruspresse MUZ5ZP1", "einsaetze": []},
            {"name": "Fleischwolf MUZ5FW1", "einsaetze": [
                "Lochscheibe fein (3 mm)", "Lochscheibe mittel (5 mm)", "Lochscheibe grob (6 mm)",
            ]},
            {"name": "Nudelvorsatz", "einsaetze": []},
        ],
        "stufen": ["1", "2", "3", "4", "5", "6", "7", "Momentschaltung"],
        "quelle": "Bosch MUM5, Gebrauchsanleitung 8001109363 A",
    },
    "herd": {"titel": "Herd (ohne Stufen)", "name": "Herd", "art": "herd"},
    # Bosch PIF...F... (u. a. PIF64RBB5E): Gebrauchsanleitung 9001725963 A: Leistungsstufen 1–9 und PowerBoost.
    "bosch_pif": {
        "titel": "Bosch Induktionskochfeld PIF...F... (z. B. PIF64RBB5E)", "name": "Kochfeld", "art": "kochfeld",
        "zonen": ["vorn links", "vorn rechts", "hinten links", "hinten rechts"],
        "stufen": ["1", "2", "3", "4", "5", "6", "7", "8", "9", "PowerBoost"],
        "quelle": "Bosch PIF...F..., Gebrauchsanleitung 9001725963 A",
    },
    "kochfeld": {
        "titel": "Induktionskochfeld (allgemein)", "name": "Kochfeld", "art": "kochfeld",
        "zonen": ["vorn links", "vorn rechts", "hinten links", "hinten rechts"],
        "stufen": STUFEN_KOCHFELD, "quelle": "übliche Leistungsstufen 1–9 und Powerstufe",
    },
    "bora_pkfi11": {
        "titel": "BORA Professional 2.0 Flächeninduktion PKFI11", "name": "Flächeninduktion", "art": "kochfeld",
        "zonen": ["vorn", "hinten", "Brücke (beide Zonen)"],
        "stufen": ["Warmhaltestufe"] + STUFEN_KOCHFELD,
        "quelle": "BORA-Datenblatt Flächeninduktion (Leistungsregelung 1–9, P; Warmhaltestufe, Brückenfunktion)",
    },
    "bora_pkt11": {
        "titel": "BORA Professional 2.0 Tepan-Edelstahlgrill PKT11", "name": "Tepan", "art": "kochfeld",
        "zonen": ["vorn", "hinten", "Brücke (beide Zonen)"],
        "stufen": ["Reinigung"] + STUFEN_KOCHFELD,
        "stufen_info": [{"name": "Reinigung", "temperatur_c": 70}] + TEPAN_PKT11_STUFEN,
        "temperatur_min_c": 70, "temperatur_max_c": 250,
        "quelle": "BORA PKT11, Bedienungsanleitung PKT11UMDE-001",
    },
}

# Englische Fassung des Katalogs: gilt für Geräte, die in einer nicht deutschen HA-Installation angelegt werden
# (Unter-Eintrag mit "sprache": "en"). Die Miele-Namen folgen den britischen Miele-Bezeichnungen, sind aber
# nicht aus einer englischen Anleitung abgeglichen; Temperaturen bleiben gleich.
ENGLISCH = {
    # Backofen
    "Backofen (allgemein)": "Oven (generic)", "Backofen": "Oven",
    "Ober-/Unterhitze": "Conventional heat", "Umluft": "Fan oven", "Oberhitze": "Top heat",
    "Unterhitze": "Bottom heat", "Grill": "Grill", "Umluftgrill": "Fan grill", "Pizzastufe": "Pizza setting",
    "Auftauen": "Defrost", "Warmhalten": "Keep warm",
    "übliche Betriebsarten eines Backofens": "common oven functions",
    # Miele Dialoggarer
    "Miele Dialoggarer DO 6860": "Miele Dialog oven DO 6860", "Dialoggarer": "Dialog oven",
    "Heißluft Plus": "Fan Plus", "Klimagaren": "Moisture Plus", "Intensivbacken": "Intensive bake",
    "Bratautomatik": "Auto roast", "Grill groß": "Full grill", "Grill klein": "Economy grill",
    "M Chef + Heißluft Plus": "M Chef + Fan Plus", "M Chef + Ober-/Unterhitze": "M Chef + Conventional heat",
    "M Chef + Klimagaren": "M Chef + Moisture Plus", "M Chef + Intensivbacken": "M Chef + Intensive bake",
    "M Chef + Bratautomatik": "M Chef + Auto roast", "M Chef + Grill groß": "M Chef + Full grill",
    "M Chef + Umluftgrill": "M Chef + Fan grill", "Dörren": "Drying", "Geschirr wärmen": "Warm crockery",
    "Hefeteig gehen lassen": "Prove dough", "Niedertemperaturgaren": "Low temperature cooking",
    "Miele DO 6860, Gebrauchsanweisung": "Miele DO 6860, operating instructions",
    # Siemens, Bosch, Neff (Bezeichnungen der englischen BSH-Anleitungen nicht abgeglichen)
    "Siemens Einbaubackofen HB774G1.1 (iQ700)": "Siemens built-in oven HB774G1.1 (iQ700)",
    "Bosch Einbaubackofen HBG774K.1F": "Bosch built-in oven HBG774K.1F",
    "Neff Einbaubackofen B57CR22.0": "Neff built-in oven B57CR22.0",
    "Siemens HB774G1.1, Anleitung 9002039065 B": "Siemens HB774G1.1, instructions 9002039065 B",
    "Bosch HBG774K.1F, Anleitung 9001938561 B": "Bosch HBG774K.1F, instructions 9001938561 B",
    "Neff B57CR22.0, Anleitung 9001612390 D": "Neff B57CR22.0, instructions 9001612390 D",
    "3D Heißluft": "3D hot air", "Heißluft Sanft": "Gentle hot air", "Sanfte Heißluft": "Gentle hot air",
    "Ober-/Unterhitze Sanft": "Gentle top/bottom heat", "Sanfte Ober-/Unterhitze": "Gentle top/bottom heat",
    "Umluftgrillen": "Hot-air grilling", "Grill, große Fläche": "Grill, large area",
    "Grill, kleine Fläche": "Grill, small area", "coolStart-Funktion": "coolStart function",
    "Sanftgaren": "Slow cooking", "Geschirr vorwärmen": "Warm plates", "Air Fry": "Air fry",
    "CircoTherm Heißluft": "CircoTherm hot air", "Thermogrillen": "Thermo grilling",
    "Brotbackstufe": "Bread baking setting", "Grill große Fläche": "Grill, large area",
    "Grill kleine Fläche": "Grill, small area", "Gärstufe": "Proving setting",
    "Ober-/Unterhitze Eco": "Top/bottom heat Eco", "CircoTherm Eco": "CircoTherm Eco",
    # Bosch MUM5 und Induktionskochfeld
    "Bosch Universal-Küchenmaschine MUM5 (MUM5..7.)": "Bosch MUM5 stand mixer (MUM5..7.)",
    "Bosch MUM5, Gebrauchsanleitung 8001109363 A": "Bosch MUM5, instructions 8001109363 A",
    "Rührbesen": "Beater", "Schlagbesen": "Whisk", "Profi Flexi-Rührbesen": "Pro flexible beater",
    "Profi Schlagbesen": "Pro whisk", "Momentschaltung": "Momentary switch",
    "Durchlaufschnitzler MUZ5DS1": "Continuous slicer MUZ5DS1",
    "Schneidwendescheibe (dick / dünn)": "Reversible slicing disc (thick / thin)",
    "Raspelwendescheibe (grob / fein)": "Reversible shredding disc (coarse / fine)",
    "Reibscheibe mittelfein": "Medium grating disc", "Reibscheibe grob": "Coarse grating disc",
    "Asia-Gemüse-Scheibe": "Asian vegetable disc", "Pommes-Frites-Scheibe": "French fries disc",
    "Kartoffelpuffer-Rösti-Scheibe": "Potato pancake / rösti disc", "Würfelschneider MUZ5CC2": "Dicing attachment MUZ5CC2",
    "Multimixer MUZ5MM1": "Multi mixer MUZ5MM1", "Mixer-Aufsatz": "Blender attachment",
    "Multi-Zerkleinerer MUZ45XCG1": "Multi chopper MUZ45XCG1", "Zitruspresse MUZ5ZP1": "Citrus press MUZ5ZP1",
    "Fleischwolf MUZ5FW1": "Meat grinder MUZ5FW1", "Lochscheibe fein (3 mm)": "Fine disc (3 mm)",
    "Lochscheibe mittel (5 mm)": "Medium disc (5 mm)", "Lochscheibe grob (6 mm)": "Coarse disc (6 mm)",
    "Nudelvorsatz": "Pasta attachment",
    "Bosch Induktionskochfeld PIF...F... (z. B. PIF64RBB5E)": "Bosch induction hob PIF...F... (e.g. PIF64RBB5E)",
    "Bosch PIF...F..., Gebrauchsanleitung 9001725963 A": "Bosch PIF...F..., instructions 9001725963 A",
    # Dampfgarer
    "Dampfgarer (allgemein)": "Steam oven (generic)", "Dampfgarer": "Steam oven",
    "Miele Dampfgarer DG 7140 / DG 7240 / DG 6600": "Miele steam oven DG 7140 / DG 7240 / DG 6600",
    "Dampfgaren": "Steam cooking", "Erhitzen": "Reheat", "Einkochen": "Bottling",
    "Eco-Dampfgaren": "Eco steam cooking", "Blanchieren": "Blanching", "Geschirr entkeimen": "Sterilise crockery",
    "übliche Betriebsarten eines Dampfgarers": "common steam oven functions",
    "Miele DG 7140/7240, Gebrauchsanweisung": "Miele DG 7140/7240, operating instructions",
    # Küchenmaschine
    "Küchenmaschine (allgemein)": "Stand mixer (generic)", "Küchenmaschine": "Stand mixer",
    "Flachrührer": "Flat beater", "Schneebesen": "Whisk", "Knethaken": "Dough hook", "K-Haken": "K-beater",
    "Flexi-Rührelement": "Flexible beater", "Puls": "Pulse",
    "MultiPro-Zerkleinerer": "MultiPro food processor", "Messer": "Knife blade",
    "Scheibe A (verstellbar)": "Disc A (adjustable slicing)", "Scheibe B (extrafein)": "Disc B (extra fine)",
    "Scheibe C (fein raspeln)": "Disc C (fine grating)", "Scheibe D (grob raspeln)": "Disc D (coarse grating)",
    "Scheibe E (Julienne)": "Disc E (julienne)", "Würfeln": "Dicing",
    "Würfelschneider": "Dicing attachment", "Trommelraffel": "Drum grater",
    "Trommel 1 (fein raspeln)": "Drum 1 (fine grating)", "Trommel 2 (grob raspeln)": "Drum 2 (coarse grating)",
    "Trommel 3 (dünne Scheiben)": "Drum 3 (thin slicing)", "Trommel 4 (dicke Scheiben)": "Drum 4 (thick slicing)",
    "Trommel 5 (reiben)": "Drum 5 (hard grating)",
    # Herd und Kochfelder
    "Herd (ohne Stufen)": "Stove (without levels)", "Herd": "Stove",
    "Induktionskochfeld (allgemein)": "Induction hob (generic)", "Kochfeld": "Induction hob",
    "vorn links": "front left", "vorn rechts": "front right", "hinten links": "rear left", "hinten rechts": "rear right",
    "übliche Leistungsstufen 1–9 und Powerstufe": "common power levels 1–9 and boost",
    "BORA Professional 2.0 Flächeninduktion PKFI11": "BORA Professional 2.0 surface induction PKFI11",
    "Flächeninduktion": "Surface induction", "vorn": "front", "hinten": "rear",
    "Brücke (beide Zonen)": "Bridge (both zones)", "Warmhaltestufe": "Keep warm",
    "BORA-Datenblatt Flächeninduktion (Leistungsregelung 1–9, P; Warmhaltestufe, Brückenfunktion)":
        "BORA data sheet surface induction (power levels 1–9, P; keep-warm level, bridge function)",
    "BORA Professional 2.0 Tepan-Edelstahlgrill PKT11": "BORA Professional 2.0 Tepan stainless steel grill PKT11",
    "Reinigung": "Cleaning", "BORA PKT11, Bedienungsanleitung PKT11UMDE-001": "BORA PKT11, operating instructions PKT11UMDE-001",
}


def sprache_von(sprache: str | None) -> str:
    """„de“ für deutsche Installationen (und Einträge ohne Angabe), sonst „en“."""
    return "de" if str(sprache or "de").lower().startswith("de") else "en"


def _en(text: Any) -> Any:
    return ENGLISCH.get(text, text) if isinstance(text, str) else text


def _vorlage_en(v: dict) -> dict:
    e: dict[str, Any] = {}
    for k, w in v.items():
        if k == "betriebsarten":
            e[k] = {_en(n): t for n, t in w.items()}
        elif k in ("ruehrelemente", "zonen", "stufen"):
            e[k] = [_en(x) for x in w]
        elif k == "aufsaetze":
            e[k] = [{"name": _en(a["name"]), "einsaetze": [_en(x) for x in a["einsaetze"]]} for a in w]
        elif k == "stufen_info":
            e[k] = [{**x, "name": _en(x["name"])} for x in w]
        elif k in ("titel", "name", "quelle"):
            e[k] = _en(w)
        else:
            e[k] = w
    return e


VORLAGEN_EN: dict[str, dict[str, Any]] = {k: _vorlage_en(v) for k, v in VORLAGEN.items()}


def vorlagen_fuer(sprache: str | None) -> dict[str, dict[str, Any]]:
    """Eingebaute Vorlagen in der Sprache eines Geräts bzw. der Installation."""
    return VORLAGEN if sprache_von(sprache) == "de" else VORLAGEN_EN


# Neue Einrichtung: ein allgemeiner Backofen und der Herd.
STANDARD = [{"vorlage": "backofen", "name": "Backofen"}, {"vorlage": "herd", "name": "Herd"}]

# Bis Version 0.2 waren die Geräte fest eingebaut; die Migration auf Optionen (Eintrag Version 2)
# übernimmt genau diesen Stand, damit vorhandene Rezepte gültig bleiben.
BIS_0_2 = [
    {"vorlage": "miele_do6860", "name": "Dialoggarer", "ebenen": 4},
    {"vorlage": "miele_dg7x40", "name": "Dampfgarer", "ebenen": 4},
    {
        "vorlage": "kenwood_cooking_chef_xl", "name": "Cooking Chef XL",
        "ruehrelemente": ["K-Haken", "Schneebesen", "Flexi-Rührelement", "Knethaken"],
        "aufsaetze": ["MultiPro-Zerkleinerer", "Würfelschneider", "Trommelraffel"],
    },
    {"vorlage": "herd", "name": "Herd"},
]


ARTEN = ("ofen", "dampf", "kuechenmaschine", "kochfeld", "herd")


class VorlagenFehler(ValueError):
    """Eine eigene Gerätevorlage ist unvollständig oder fehlerhaft."""


def _text(wert: Any, feld: str, laenge: int = 80, pflicht: bool = False) -> str | None:
    if wert is None or (isinstance(wert, str) and not wert.strip()):
        if pflicht:
            raise VorlagenFehler(f"{feld} fehlt.")
        return None
    if not isinstance(wert, (str, int, float)):
        raise VorlagenFehler(f"{feld}: Text erwartet.")
    return str(wert).strip()[:laenge]


def _liste(wert: Any, feld: str) -> list[str]:
    if wert is None:
        return []
    if isinstance(wert, str):
        wert = [w for w in wert.replace("\n", ",").split(",")]
    if not isinstance(wert, list):
        raise VorlagenFehler(f"{feld}: Liste erwartet.")
    ergebnis = [t for t in (_text(w, feld) for w in wert[:50]) if t]
    return list(dict.fromkeys(ergebnis))


def _zahl(wert: Any, feld: str) -> int | None:
    if wert is None or wert == "":
        return None
    try:
        zahl = float(str(wert).replace(",", "."))
    except ValueError as err:
        raise VorlagenFehler(f"{feld}: Zahl erwartet.") from err
    if not -50 <= zahl <= 500:
        raise VorlagenFehler(f"{feld}: {zahl} liegt außerhalb von -50 bis 500.")
    return int(round(zahl))


def betriebsarten_aus_text(text: str) -> list[dict]:
    """Eine Betriebsart je Zeile: „Name; Vorschlag °C; Minimum; Maximum“ (Zahlen wahlweise)."""
    ergebnis = []
    for zeile in (text or "").splitlines():
        teile = [t.strip() for t in zeile.split(";")]
        if not teile or not teile[0]:
            continue
        teile += [""] * (4 - len(teile))
        ergebnis.append({"name": teile[0], "vorschlag_c": teile[1], "min_c": teile[2], "max_c": teile[3]})
    return ergebnis


def vorlage_pruefen(roh: Any) -> dict:
    """Prüft eine eigene Gerätevorlage (von Hand oder per MCP) und gibt sie gespeichert werdbar zurück."""
    if not isinstance(roh, dict):
        raise VorlagenFehler("Gerätevorlage: Objekt erwartet.")
    name = _text(roh.get("name"), "Name", 60, pflicht=True)
    art = _text(roh.get("art"), "Art", 20, pflicht=True)
    if art not in ARTEN:
        raise VorlagenFehler(f"Art muss eine von {', '.join(ARTEN)} sein.")
    v: dict[str, Any] = {"titel": _text(roh.get("titel"), "Titel", 80) or name, "name": name, "art": art,
                         "quelle": _text(roh.get("quelle"), "Quelle", 160) or "eigene Angaben", "eigen": True}
    if art in ("ofen", "dampf"):
        arten = roh.get("betriebsarten") or []
        if isinstance(arten, str):
            arten = betriebsarten_aus_text(arten)
        if not isinstance(arten, list) or not arten:
            raise VorlagenFehler("Bei Backofen und Dampfgarer braucht es mindestens eine Betriebsart.")
        liste = []
        for i, b in enumerate(arten[:40], 1):
            if isinstance(b, str):
                b = {"name": b}
            if not isinstance(b, dict):
                raise VorlagenFehler(f"Betriebsart {i}: Objekt erwartet.")
            liste.append({
                "name": _text(b.get("name"), f"Betriebsart {i}", 60, pflicht=True),
                "vorschlag_c": _zahl(b.get("vorschlag_c"), f"Betriebsart {i} Vorschlag"),
                "min_c": _zahl(b.get("min_c"), f"Betriebsart {i} Minimum"),
                "max_c": _zahl(b.get("max_c"), f"Betriebsart {i} Maximum"),
            })
        v["betriebsarten"] = liste
        v["ebenen"] = max(1, min(8, _zahl(roh.get("ebenen"), "Ebenen") or (4 if art == "ofen" else 3)))
    elif art == "kuechenmaschine":
        v["ruehrelemente"] = _liste(roh.get("ruehrelemente"), "Rührelemente")
        aufsaetze = roh.get("aufsaetze") or []
        if isinstance(aufsaetze, str):
            aufsaetze = _liste(aufsaetze, "Aufsätze")
        v["aufsaetze"] = [
            {"name": a, "einsaetze": []} if isinstance(a, str)
            else {"name": _text(a.get("name"), "Aufsatz", 60, pflicht=True), "einsaetze": _liste(a.get("einsaetze"), "Einsätze")}
            for a in aufsaetze[:20]
        ]
        if not v["ruehrelemente"] and not v["aufsaetze"]:
            raise VorlagenFehler("Eine Küchenmaschine braucht mindestens ein Rührelement oder einen Aufsatz.")
        v["stufen"] = _liste(roh.get("stufen"), "Stufen") or list(STUFEN_KUECHENMASCHINE)
    elif art == "kochfeld":
        v["zonen"] = _liste(roh.get("zonen"), "Zonen")
        v["stufen"] = _liste(roh.get("stufen"), "Stufen") or list(STUFEN_KOCHFELD)
        info = roh.get("stufen_info") or []
        if isinstance(info, list) and info:
            v["stufen_info"] = [
                {"name": _text(x.get("name"), "Stufe", 20, pflicht=True), "temperatur_c": _zahl(x.get("temperatur_c"), "Temperatur")}
                for x in info[:30] if isinstance(x, dict)
            ]
    return v


def schluessel_fuer(name: str) -> str:
    """Schlüssel einer eigenen Vorlage aus dem Namen, z. B. „Mein Ofen“ → eigen_mein_ofen."""
    erlaubt = "".join(c if c.isalnum() else "_" for c in name.casefold().replace("ä", "ae").replace("ö", "oe")
                      .replace("ü", "ue").replace("ß", "ss"))
    return "eigen_" + "_".join(t for t in erlaubt.split("_") if t)[:40]


def _vorlage_laden(v: dict) -> dict:
    """Eigene Vorlage (Betriebsarten als Liste) in die Form der eingebauten bringen."""
    v = dict(v)
    if isinstance(v.get("betriebsarten"), list):
        v["betriebsarten"] = {b["name"]: (b.get("vorschlag_c"), b.get("min_c"), b.get("max_c")) for b in v["betriebsarten"]}
    return v


def alle_vorlagen(eigene: dict | None = None, sprache: str | None = None) -> dict[str, dict]:
    """Eingebaute und eigene Vorlagen; eigene stehen mit Schlüssel „eigen_…“ dahinter."""
    alle = dict(vorlagen_fuer(sprache))
    for schluessel, v in (eigene or {}).items():
        if isinstance(v, dict) and str(schluessel).startswith("eigen_"):
            alle[schluessel] = _vorlage_laden(v)
    return alle


def _betriebsarten(tabelle: dict) -> list[dict]:
    return [{"name": n, "vorschlag_c": v, "min_c": lo, "max_c": hi} for n, (v, lo, hi) in tabelle.items()]


def geraet_bauen(eintrag: dict, vorlagen: dict | None = None) -> dict | None:
    """Ein Gerät aus den Optionen in der Form, wie Seite und Prüfung es brauchen; None bei unbekannter Vorlage."""
    vorlage = (vorlagen or vorlagen_fuer(eintrag.get("sprache"))).get(eintrag.get("vorlage", ""))
    if vorlage is None:
        return None
    name = str(eintrag.get("name") or vorlage["name"]).strip()[:60] or vorlage["name"]
    g: dict[str, Any] = {"name": name, "art": vorlage["art"], "vorlage": eintrag["vorlage"]}
    if vorlage["art"] in ("ofen", "dampf"):
        g["betriebsarten"] = list(vorlage["betriebsarten"])
        g["betriebsarten_info"] = _betriebsarten(vorlage["betriebsarten"])
        g["ebenen"] = int(eintrag.get("ebenen") or vorlage.get("ebenen") or 4)
        g["quelle"] = vorlage.get("quelle", "")
    elif vorlage["art"] == "kuechenmaschine":
        gewaehlt = eintrag.get("ruehrelemente")
        g["ruehrelemente"] = [r for r in vorlage["ruehrelemente"] if gewaehlt is None or r in gewaehlt]
        gewaehlt = eintrag.get("aufsaetze")
        g["aufsaetze"] = [a for a in vorlage["aufsaetze"] if gewaehlt is None or a["name"] in gewaehlt]
        g["stufen"] = list(vorlage["stufen"])
    elif vorlage["art"] == "kochfeld":
        g["zonen"] = list(vorlage.get("zonen") or [])
        g["stufen"] = list(vorlage.get("stufen") or [])
        for schluessel in ("stufen_info", "temperatur_min_c", "temperatur_max_c"):
            if schluessel in vorlage:
                g[schluessel] = vorlage[schluessel]
        g["quelle"] = vorlage.get("quelle", "")
    return g


def geraete_bauen(eintraege: list[dict] | None, eigene: dict | None = None, sprache: str | None = None) -> list[dict]:
    """Alle Geräte aus den Optionen; ohne Eintrag die Standardausstattung. eigene: eigene Vorlagen."""
    if eintraege is None:
        eintraege = [{"vorlage": e["vorlage"]} for e in STANDARD]  # Namen aus der Vorlage, also in der Sprache
    vorlagen = alle_vorlagen(eigene, sprache)
    ergebnis: list[dict] = []
    namen: set[str] = set()
    for e in eintraege:
        g = geraet_bauen(e, vorlagen) if isinstance(e, dict) else None
        if g is not None and g["name"] not in namen:
            namen.add(g["name"])
            ergebnis.append(g)
    return ergebnis


SUBENTRY_TYP = "geraet"
EIGEN = "eigen"  # Vorlage eines eigenen Geräts: die Vorlage selbst steht im Unter-Eintrag unter „geraet“


def eintrag_aus_subentry(daten: dict) -> dict:
    """Daten eines Unter-Eintrags „geraet“ in die Form der bisherigen Optionen (vorlage, name, Zubehör)."""
    return {k: v for k, v in daten.items() if k != "geraet"}


def geraete_aus_eintraegen(eintraege: list[tuple[str, dict]]) -> list[dict]:
    """Geräte aus Unter-Einträgen (id, daten); eigene Geräte bringen ihre Vorlage mit.

    Katalog-Geräte nehmen die Vorlage in ihrer Sprache („sprache“ im Unter-Eintrag, ohne Angabe deutsch)."""
    eigene: dict[str, dict] = {}
    liste: list[dict] = []
    ids: list[str] = []
    for eintrag_id, daten in eintraege:
        d = dict(daten)
        if d.get("vorlage") == EIGEN and isinstance(d.get("geraet"), dict):
            schluessel = f"eigen_{eintrag_id}"
            eigene[schluessel] = _vorlage_laden(d["geraet"])
            d["vorlage"] = schluessel
        liste.append(eintrag_aus_subentry(d))
        ids.append(eintrag_id)
    ergebnis: list[dict] = []
    namen: set[str] = set()
    for eintrag_id, e in zip(ids, liste):
        g = geraet_bauen(e, {**vorlagen_fuer(e.get("sprache")), **eigene})
        if g is not None and g["name"] not in namen:
            namen.add(g["name"])
            g["id"] = eintrag_id
            ergebnis.append(g)
    return ergebnis


def finden(geraete: list[dict], name: str | None) -> dict | None:
    for g in geraete:
        if g["name"] == name:
            return g
    return None


# --- Katalog-Dateien -------------------------------------------------------------------------------------
# Weitere Geräte liegen als je eine JSON-Datei in katalog/ (Schlüssel = Dateiname ohne .json). Das Format ist
# das der eigenen Vorlagen (siehe vorlage_pruefen und docs/geraete-hinzufuegen.md). Fehlerhafte Dateien werden
# übersprungen und stehen in KATALOG_FEHLER; eingebaute Vorlagen haben Vorrang vor gleichnamigen Dateien.
import json
import re
from pathlib import Path

KATALOG_ORDNER = Path(__file__).parent / "katalog"
KATALOG_FEHLER: dict[str, str] = {}
_SCHLUESSEL = re.compile(r"^[a-z0-9][a-z0-9_]{1,60}$")


def katalog_datei_pruefen(pfad: Path) -> dict:
    """Liest und prüft eine Katalog-Datei; wirft VorlagenFehler (auch bei ungültigem JSON oder Dateinamen)."""
    if not _SCHLUESSEL.match(pfad.stem):
        raise VorlagenFehler("Dateiname: nur a–z, 0–9 und _ (z. B. hersteller_modell.json).")
    try:
        roh = json.loads(pfad.read_text(encoding="utf-8"))
    except (OSError, ValueError) as err:
        raise VorlagenFehler(f"JSON nicht lesbar: {err}") from err
    v = vorlage_pruefen(roh)
    if v["quelle"] == "eigene Angaben":
        raise VorlagenFehler("Quelle fehlt: Anleitung mit Dokumentnummer angeben.")
    v.pop("eigen", None)
    v["katalog"] = True
    return v


def _katalog_einlesen(ordner: Path = KATALOG_ORDNER) -> None:
    if not ordner.is_dir():
        return
    for pfad in sorted(ordner.glob("*.json")):
        if pfad.stem in VORLAGEN and not VORLAGEN[pfad.stem].get("katalog"):
            KATALOG_FEHLER[pfad.name] = "Schlüssel schon durch eine eingebaute Vorlage belegt."
            continue
        try:
            v = _vorlage_laden(katalog_datei_pruefen(pfad))
        except VorlagenFehler as err:
            KATALOG_FEHLER[pfad.name] = str(err)
            continue
        VORLAGEN[pfad.stem] = v
        VORLAGEN_EN[pfad.stem] = _vorlage_en(v)


_katalog_einlesen()
