# Geräte im Katalog

*English: [devices.md](devices.md)*

Automatisch erzeugt. Jedes Gerät mit Betriebsarten, Stufen und Zubehör aus der Anleitung des Herstellers (siehe Quelle). Vorschlagstemperaturen bei Backöfen sind übliche Werte, sofern die Anleitung keinen nennt. Fehlt ein Gerät: [geraete-hinzufuegen.md](geraete-hinzufuegen.md).

## Backöfen und Dampfbacköfen

| Gerät | Umfang | Quelle | Schlüssel |
|---|---|---|---|
| Backofen (allgemein) | 9 Betriebsarten, 4 Ebenen | übliche Betriebsarten eines Backofens | `backofen` |
| Bosch Einbau-Dampfbackofen HSG7361.1 (Serie 8) | 17 Betriebsarten, 5 Ebenen | Bosch HSG7361.1, Anleitung 9001682161 H | `bosch_hsg7361` |
| Bosch Einbaubackofen HBG774K.1F | 14 Betriebsarten, 5 Ebenen | Bosch HBG774K.1F, Anleitung 9001938561 B | `bosch_hbg774k1f` |
| Bosch Standherd HKS79U2.0 (Backofenteil) | 10 Betriebsarten, 5 Ebenen | Bosch HKS79U2.0/HKS79U220C, Gebrauchsanleitung 9001639547 H | `herd_bosch_hks79u2` |
| Gaggenau Backofen BO 470/471 (Serie 400) | 17 Betriebsarten, 4 Ebenen | Gaggenau BO 470/471, BO 480/481, Anleitung 9000801328 (921220); 3 Namen nach Beschreibung | `ofen_gaggenau_bo470` |
| Miele Backofen H 2760-2 BP / H 2860 BP (Serie H 2xxx) | 8 Betriebsarten, 5 Ebenen | Miele H 2760-2 BP, H 2765 BP, H 2850 BP, H 2860 BP, H 2860-2 BP, Gebrauchs- und Montageanweisung M.-Nr. 11 163 000 / 20 (de-DE, AT) | `ofen_miele_h2860` |
| Miele Backofen H 7164 B / H 7165 B / H 7264 B (Serie H 7xxx) | 10 Betriebsarten, 5 Ebenen | Miele H 7164 B, H 7165 B, H 7264 B, Gebrauchs- und Montageanweisung M.-Nr. 11 177 741 / 01 (de-DE, AT) | `ofen_miele_h7264` |
| Miele Dialoggarer DO 6860 | 22 Betriebsarten, 4 Ebenen | Miele DO 6860, Gebrauchsanweisung | `miele_do6860` |
| Miele Kompakt-Dampfbackofen DGC 7250 / DGC 7150 / DGC 7151 | 11 Betriebsarten, 5 Ebenen | Miele DGC 7250, DGC 7150, DGC 7151, Gebrauchs- und Montageanweisung M.-Nr. 12 821 820 / 00 (de-DE, AT) | `ofen_miele_dgc7250` |
| Miele Kompakt-Dampfbackofen DGC 7460 HC Pro | 19 Betriebsarten, 4 Ebenen | Miele DGC 7460 HC Pro, Gebrauchs- und Montageanweisung M.-Nr. 12 198 040 / 03 (de-DE, AT) | `ofen_miele_dgc7460` |
| Neff Einbau-Kompakt-Dampfbackofen C17FS22.0 | 16 Betriebsarten, 3 Ebenen | Neff C17FS22.0, Anleitung 9001613302 C | `ofen_neff_c17fs22` |
| Neff Einbau-Kompakt-Dampfbackofen C18FT28.0 | 17 Betriebsarten, 3 Ebenen | Neff C18FT28.0, Anleitung 9001613815 B; Ebenen 3 abgeleitet | `ofen_neff_c18ft28` |
| Neff Einbaubackofen B57CR22.0 | 12 Betriebsarten, 4 Ebenen | Neff B57CR22.0, Anleitung 9001612390 D | `neff_b57cr22` |
| Samsung Einbaubackofen Dual Cook Flex NV7B45 (Serie 4) | 10 Betriebsarten, 5 Ebenen | Samsung NV7B441/442/443/444/445/451-455, Benutzer- und Installationshandbuch DG68-01413A-06; Händler-Kopie hoeffner.de | `ofen_samsung_nv7b45` |
| Siemens Einbaubackofen HB774G1.1 (iQ700) | 14 Betriebsarten, 5 Ebenen | Siemens HB774G1.1, Anleitung 9002039065 B | `siemens_hb774g1` |
| Siemens iQ700 Einbau-Kompaktdampfbackofen CS736G1.1 | 17 Betriebsarten, 3 Ebenen | Siemens CS736G1.1, Anleitung 9001647846 (040320), Revision H | `ofen_siemens_cs736g1` |

## Dampfgarer

| Gerät | Umfang | Quelle | Schlüssel |
|---|---|---|---|
| Dampfgarer (allgemein) | 4 Betriebsarten, 3 Ebenen | übliche Betriebsarten eines Dampfgarers | `dampfgarer` |
| Miele Dampfgarer DG 7140 / DG 7240 / DG 6600 | 8 Betriebsarten, 4 Ebenen | Miele DG 7140/7240, Gebrauchsanweisung | `miele_dg7x40` |

## Kochfelder

| Gerät | Umfang | Quelle | Schlüssel |
|---|---|---|---|
| AEG Induktionskochfeld KID6644AB | 15 Stufen | AEG KID6644AB, Benutzerinformation Kochfeld 867385838-A-242024; Stufen 10–14 aus der Abschaltzeit-Tabelle abgeleitet | `kochfeld_aeg_kid6644ab` |
| BORA Professional 2.0 Flächeninduktion PKFI11 | 11 Stufen | BORA-Datenblatt Flächeninduktion (Leistungsregelung 1–9, P; Warmhaltestufe, Brückenfunktion) | `bora_pkfi11` |
| BORA Professional 2.0 Tepan-Edelstahlgrill PKT11 | 11 Stufen | BORA PKT11, Bedienungsanleitung PKT11UMDE-001 | `bora_pkt11` |
| Bosch Gaskochfeld PCH6A.I9.. | 9 Stufen | Bosch PCC6A/PCH6A/PCI6A/PCP6A/PCQ7A/PCQ9A.I9.., Gebrauchsanleitung 8001327335 D; Brenneranordnung allgemein; Stufen 2–8 ergänzt (Anleitung nennt nur 1 und 9) | `kochfeld_bosch_pch6a` |
| Bosch Glaskeramik-Kochfeld PKE61.AA.. | 9 Stufen | Bosch PKE61.AA.., Gebrauchs- und Montageanleitung 9002045136 A; Zonenanordnung allgemein | `kochfeld_bosch_pke61` |
| Bosch Induktionskochfeld PIF...F... (z. B. PIF64RBB5E) | 10 Stufen | Bosch PIF...F..., Gebrauchsanleitung 9001725963 A | `bosch_pif` |
| Gaggenau Induktionskochfeld CI 292 (TwistPad) | 12 Stufen | Gaggenau CI 292, Gebrauchsanleitung 9001741826 B; Zonenanordnung allgemein | `kochfeld_gaggenau_ci292` |
| Induktionskochfeld (allgemein) | 10 Stufen | übliche Leistungsstufen 1–9 und Powerstufe | `kochfeld` |
| Miele Induktionskochfeld KM 75xx (z. B. KM 7564 FL) | 11 Stufen | Miele KM 75xx/76xx, Gebrauchs- und Montageanweisung M.-Nr. 11 163 880 | `miele_km75` |
| Miele Induktionskochfeld mit Dunstabzug KMDA 7473-1 | 11 Stufen | Miele KMDA 7473-1 FL/FR, Gebrauchs- und Montageanweisung M.-Nr. 12 953 790 | `kochfeld_miele_kmda7473` |
| Neff N 70 Induktionskochfeld T58..F4.. (Twist Pad) | 12 Stufen | Neff T58..F4.., Gebrauchsanleitung 9001764253 J; Zonenanordnung allgemein | `kochfeld_neff_t58f4` |
| Neff N 90 Induktionskochfeld T68.H.4L.. (Twist Pad) | 12 Stufen | Neff T68.H.4L.., Gebrauchsanleitung 9001794579 G; Zonenanordnung allgemein | `kochfeld_neff_t68h4l` |
| Samsung Glaskeramik-Kochfeld NZ64R3525CK (Strahlheizkörper) | 6 Stufen | Samsung NZ64R3525CK/EG, Bedienungs- & Installationsanleitung; Zonenanordnung allgemein; Händler-Kopie hoeffner.de, ohne Dokumentnummer | `kochfeld_samsung_nz64r3525` |
| Siemens iQ700 Induktionskochfeld EX8..KY... | 11 Stufen | Siemens EX8..KY..., Gebrauchsanleitung 9001725951 E; Zonenanordnung allgemein | `kochfeld_siemens_ex8ky` |
| Siemens iQ700 Induktionskochfeld mit integriertem Lüftungssystem EX8..HL26.. | 11 Stufen | Siemens EX8..HL26.., Gebrauchsanleitung 9001982183 E; Zonenanordnung allgemein | `kochfeld_siemens_ex8hl26_dunstabzug` |

## Küchenmaschinen und Mixer

| Gerät | Umfang | Quelle | Schlüssel |
|---|---|---|---|
| Bosch OptiMUM MUM9 | 3 Werkzeuge, 16 Aufsätze, 12 Stufen | Bosch Universal-Küchenmaschine MUM9..., Gebrauchsanleitung 8001205908 (A), media3.bosch-home.com | `maschine_bosch_mum9` |
| Bosch Universal-Küchenmaschine MUM5 (MUM5..7.) | 5 Werkzeuge, 8 Aufsätze, 8 Stufen | Bosch MUM5, Gebrauchsanleitung 8001109363 A | `bosch_mum5` |
| Braun PowerBlend 1 (JB 1000/1050/1051) | 3 Werkzeuge, 3 Aufsätze, 3 Stufen | Braun PowerBlend 1 JB 1000/1050/1051 (Typ JB101AI), Gebrauchsanleitung 5722310505/12.21 (dls.delonghigroup.com) | `maschine_braun_powerblend1_jb1000` |
| Kenwood Cooking Chef XL | 4 Werkzeuge, 3 Aufsätze, 11 Stufen |  | `kenwood_cooking_chef_xl` |
| Kenwood kMix (KMX-Serie) | 3 Werkzeuge, 2 Aufsätze, 6 Stufen | Kenwood KMX series, Bedienungsanleitung (Abschnitt Deutsch, S. 24–31; Händler-Kopie lidl.de) | `maschine_kenwood_kmix_kmx` |
| KitchenAid Artisan 5KSM125 / 5KSM175 | 5 Werkzeuge, 3 Aufsätze, 11 Stufen | KitchenAid Artisan Küchenmaschine, Benutzerhandbuch DE (Reihen 5KSM125–5KSM200; Händler-Kopie weitz-porzellan.de) | `maschine_kitchenaid_artisan_5ksm125_175` |
| Küchenmaschine (allgemein) | 3 Werkzeuge, 0 Aufsätze, 11 Stufen |  | `kuechenmaschine` |
| Monsieur Cuisine Connect SKMC 1200 A1 | 3 Werkzeuge, 4 Aufsätze, 15 Stufen | SilverCrest Monsieur Cuisine Connect SKMC 1200 A1, Bedienungsanleitung IAN 290976, V1.11 12/2017 (lidl.de) | `maschine_silvercrest_monsieur_cuisine_connect` |
| Thermomix TM5 | 2 Werkzeuge, 3 Aufsätze, 14 Stufen | Vorwerk Thermomix TM5, Gebrauchsanleitung ID 20646 DE V4 (vorwerk.ch) | `maschine_thermomix_tm5` |
| Thermomix TM6 | 2 Werkzeuge, 2 Aufsätze, 13 Stufen | Vorwerk Thermomix TM6, Gebrauchsanleitung V 4.1 (DE AT 25340 11/19) | `thermomix_tm6` |
| Vitamix Ascent A3300 / A3500 | 2 Werkzeuge, 3 Aufsätze, 16 Stufen | Vitamix Ascent Series A3300/A3500 Owner's Manual (VM0185), 131659 Rev A 5/19, vitamix.com (englisch) | `maschine_vitamix_ascent_a3500` |
| Vitamix Explorian E320 | 2 Werkzeuge, 2 Aufsätze, 11 Stufen | Vitamix Explorian E320 (VM0201), Bedienungsanleitung 129695 GER Rev D 10/23, vitamix.com | `maschine_vitamix_e320` |

## Herde

| Gerät | Umfang | Quelle | Schlüssel |
|---|---|---|---|
| Herd (ohne Stufen) | – |  | `herd` |
