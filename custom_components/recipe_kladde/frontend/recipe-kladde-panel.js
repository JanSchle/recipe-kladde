// Kochbuch – Seite (Stufe 1 und 2). Name und Überschrift kommen aus den Optionen der Integration.
// Web Component ohne Build-Schritt, keine Bibliotheken. Stil: Landhaus-Rahmen, innen Rezeptkladde
// (docs/konzept-kochbuch.md, Abschnitt 6/6.1, Referenz docs/entwuerfe/kochbuch-stil/rezeptkladde.html).
// Schnittstelle: ../SCHNITTSTELLE.md. Daten nur über hass.callWS und hass.fetchWithAuth (Upload).

const BASIS = "/recipe_kladde";
const UPLOAD_URL = "/api/recipe_kladde/upload";
const SCHRIFT_URL = "/api/recipe_kladde/schrift";
const MAX_BYTES = 15 * 1024 * 1024;

// Rückfall, falls recipe_kladde/status keine Einstellungen liefert (Standardausstattung aus geraete.py).
const STANDARD = {
  kategorien: ["Vorspeisen", "Hauptgerichte", "Beilagen", "Soßen", "Süßes", "Backen", "Getränke", "Grundrezepte"],
  geraete: [
    { name: "Backofen", art: "ofen", betriebsarten: ["Ober-/Unterhitze", "Umluft"], ebenen: 4 },
    { name: "Herd", art: "herd" },
  ],
  einheiten: ["g", "kg", "ml", "l", "TL", "EL", "Prise", "Prisen", "Stück", "Packung", "Becher", "Bund", "Zehe", "Dose", "Tasse"],
  schwierigkeiten: ["leicht", "mittel", "aufwendig"],
  quellarten: ["Familie", "Webseite", "Buch", "eigenes", "unbekannt"],
};
const BILDARTEN = [["gericht", "Gericht"], ["schritt", "Schritt"], ["original", "Original"]];
const HERKUNFT = { signal: "über Signal", dialog: "abgelegt", claude: "von Claude", ki: "per KI" };
const SCHRITTNAMEN = ["Grunddaten", "Zutaten", "Zubereitung", "Bilder & Notizen"];
const STATUSNAMEN = { eingang: "Eingang", entwurf: "Entwurf", fertig: "Fertig", papierkorb: "Papierkorb" };

// Einheiten, bei denen Brüche (½, ¼ …) sinnvoll sind. Leere Einheit = Stückzahl („5 Eier“).
// Die englischen Einheiten (englische Installation, einstellungen.einheiten) stehen jeweils mit dabei.
const BRUCH_EINHEITEN = new Set(["", "TL", "EL", "Stück", "Becher", "Packung", "Prise", "Prisen", "Zehe", "Dose", "Tasse", "Bund", "Scheibe", "Blatt",
  "tsp", "tbsp", "cup", "pinch", "pinches", "piece", "pack", "pot", "bunch", "clove", "can", "slice", "leaf", "lb"]);
const MEHRZAHL = { Packung: "Packungen", Dose: "Dosen", Tasse: "Tassen", Zehe: "Zehen", Prise: "Prisen", Scheibe: "Scheiben", Blatt: "Blätter",
  piece: "pieces", pack: "packs", cup: "cups", clove: "cloves", can: "cans", slice: "slices", leaf: "leaves", bunch: "bunches",
  pinch: "pinches", pot: "pots" };
const BRUCHZEICHEN = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };
const BRUECHE = [[0, ""], [0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"], [1, ""]];
const EINHEIT_ALIAS = {
  "pck": "Packung", "pkg": "Packung", "päckchen": "Packung", "packungen": "Packung", "stk": "Stück", "st": "Stück",
  "gramm": "g", "gr": "g", "liter": "l", "esslöffel": "EL", "teelöffel": "TL", "msp": "Msp.", "zehen": "Zehe",
  "dosen": "Dose", "tassen": "Tasse", "scheiben": "Scheibe", "blätter": "Blatt",
};
// Englische Schreibweisen; nur bei englischer Oberfläche im Einfügefeld aktiv, damit sich für Deutsch nichts ändert.
const EINHEIT_ALIAS_EN = {
  "teaspoon": "tsp", "teaspoons": "tsp", "tsps": "tsp", "tablespoon": "tbsp", "tablespoons": "tbsp", "tbsps": "tbsp", "tbs": "tbsp",
  "cups": "cup", "pieces": "piece", "pcs": "piece", "pc": "piece", "packs": "pack", "packet": "pack", "packets": "pack",
  "package": "pack", "packages": "pack", "pots": "pot", "bunches": "bunch", "cloves": "clove", "cans": "can", "tin": "can",
  "tins": "can", "slices": "slice", "leaves": "leaf", "gram": "g", "grams": "g", "kilogram": "kg", "kilograms": "kg",
  "millilitre": "ml", "millilitres": "ml", "milliliter": "ml", "milliliters": "ml", "litre": "l", "litres": "l", "liters": "l",
  "ounce": "oz", "ounces": "oz", "pound": "lb", "pounds": "lb", "lbs": "lb",
};

// ------------------------------------------------------------------ Sprache
// Deutsch, wenn die Sprache des HA-Frontends mit „de“ beginnt, sonst Englisch. Gesetzt in „set hass“.
let SPRACHE = "de";
let GEBIET_EN = "en";

function spracheAus(hass) {
  const s = String((hass && ((hass.locale && hass.locale.language) || hass.language)) || "de");
  return { sprache: /^de(?:[-_]|$)/i.test(s) ? "de" : "en", gebiet: /^en(?:[-_]|$)/i.test(s) ? s.replace("_", "-") : "en" };
}

function istDeutsch() {
  return SPRACHE === "de";
}

// t("Deutscher Text", { name: … }, kontext): Deutsch unverändert, sonst EN (Kontext zuerst: EN["kontext::Text"]).
// Fehlt ein Eintrag, bleibt es beim deutschen Text. Platzhalter {name} werden aus „werte“ gefüllt.
function t(de, werte, kontext) {
  let s = de;
  if (SPRACHE !== "de") {
    if (kontext && Object.prototype.hasOwnProperty.call(EN, `${kontext}::${de}`)) s = EN[`${kontext}::${de}`];
    else if (Object.prototype.hasOwnProperty.call(EN, de)) s = EN[de];
  }
  if (werte) s = String(s).replace(/\{(\w+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(werte, k) ? String(werte[k]) : m));
  return s;
}

// Aufgezählte Werte bleiben in den Daten deutsch; nur die Anzeige wird übersetzt.
const WERTE_EN = {
  kategorie: {
    Vorspeisen: "Starters", Hauptgerichte: "Main dishes", Beilagen: "Sides", "Soßen": "Sauces", "Süßes": "Sweets & desserts",
    Backen: "Baking", "Getränke": "Drinks", Grundrezepte: "Basics",
  },
  schwierigkeit: { leicht: "Easy", mittel: "Medium", aufwendig: "Elaborate" },
  quellart: { Familie: "Family", Webseite: "Website", Buch: "Book", eigenes: "Own recipe", unbekannt: "Unknown" },
  bildart: { gericht: "Dish", zeichnung: "Drawing", schritt: "Step", original: "Original" },
  hinweis: { unsicher: "unsure", "ergänzt": "added" },
  status: { eingang: "Inbox", entwurf: "Draft", fertig: "Done", papierkorb: "Trash" },
};

function wertName(art, wert) {
  if (wert == null) return "";
  if (SPRACHE === "de" || wert === "") return String(wert);
  const m = WERTE_EN[art];
  return m && Object.prototype.hasOwnProperty.call(m, wert) ? m[wert] : String(wert);
}
const kategorieName = (k) => wertName("kategorie", k);
const schwierigkeitName = (s) => wertName("schwierigkeit", s);
const quellartName = (q) => wertName("quellart", q);
const hinweisName = (h) => wertName("hinweis", h);
// Deutsch wie bisher: Beschriftung aus BILDARTEN, „zeichnung“ zeigt „Gericht“.
const bildartName = (a) => (SPRACHE === "de"
  ? (BILDARTEN.find((x) => x[0] === a) || [a, a === "zeichnung" ? "Gericht" : a])[1]
  : wertName("bildart", a));
const statusName = (s) => (SPRACHE === "de" ? STATUSNAMEN[s] || s : wertName("status", s));

const HAUS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"
  stroke-linejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>
  <path d="M16 6V3h2v4.5"/></svg>`;

const STIL = `
  :host {
    --gruen: #4f5d3f; --gruen-dunkel: #3f4a32; --gruen-hell: #8a9a72; --terra: #a4552f; --ocker: #c98a1b;
    --sand: #e9dcbc; --leinen: #fbf8f2; --leinen2: #f4efe5; --rand: #e8e1d2; --rand2: #cfc4ad;
    --braun: #3a3024; --neben: #5f523f; --aus: #8c7f69; --creme: #fffdf8;
    --heft: #fbf6e6; --linie: rgba(80,110,150,.22); --tinte: #34405a; --zeile: 32px;
    --serif: "Cormorant Garamond", Baskerville, Georgia, serif;
    --sans: "Nunito Sans", "Avenir Next", Avenir, Helvetica, Arial, sans-serif;
    --hand: "Kladde Hand", "Playwrite DE LA", "Bradley Hand", "Segoe Print", cursive;
    --hand2: "Playwrite DE LA", "Bradley Hand", "Segoe Print", cursive;
    display: block; min-height: 100vh; color: var(--braun); font: 16px/1.5 var(--sans);
    background: var(--leinen);
    background-image: repeating-linear-gradient(0deg, rgba(79,93,63,.035) 0 1px, transparent 1px 4px),
                      repeating-linear-gradient(90deg, rgba(79,93,63,.035) 0 1px, transparent 1px 4px);
  }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  a { color: var(--gruen); }
  button { font: inherit; color: inherit; }
  img { display: block; }

  /* ---------- Kopf (Landhaus) */
  .kopf { background: var(--gruen); color: var(--creme); display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
          padding: 14px 24px; padding-top: calc(14px + env(safe-area-inset-top, 0px)); }
  .kopf .menue { color: var(--creme); margin-left: -8px; }
  .kopf .haus { color: var(--sand); display: flex; flex: none; }
  .kopf .haus svg { width: 40px; height: 40px; }
  .kopftext { min-width: 0; }
  .kopf h1 { font: 600 1.6rem/1.1 var(--serif); margin: 0; }
  .kopf small { color: var(--sand); }
  .suche { margin-left: auto; display: flex; }
  .suche input { background: rgba(255,253,248,.14); border: 1px solid rgba(233,220,188,.45); border-radius: 20px;
                 padding: 7px 16px; color: var(--creme); font: .95rem var(--sans); min-width: 260px; outline: none; }
  .suche input::placeholder { color: var(--sand); opacity: .85; }
  .suche input:focus { border-color: var(--sand); background: rgba(255,253,248,.22); }

  /* ---------- Knöpfe, Hinweise */
  .knopf { display: inline-flex; align-items: center; gap: 6px; background: var(--terra); color: #fff; border: 1px solid var(--terra);
           border-radius: 18px; padding: 6px 14px; font: 700 .85rem var(--sans); cursor: pointer; text-decoration: none; line-height: 1.3; }
  .knopf.leise { background: transparent; color: var(--gruen); border-color: var(--gruen); }
  .knopf.gruen { background: var(--gruen); border-color: var(--gruen); }
  .knopf.warn { background: transparent; color: var(--terra); border-color: var(--terra); }
  .knopf:disabled { opacity: .45; cursor: default; }
  .knopf.klein { padding: 3px 10px; font-size: .78rem; }
  .knoepfe { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .fehler-hinweis { border: 1px solid var(--terra); border-left-width: 4px; background: #fbefe6; color: var(--terra);
                    border-radius: 6px; padding: 8px 12px; margin: 8px 0; font-size: .92rem; line-height: 1.4; }
  .ruhig { color: var(--neben); font-size: .92rem; line-height: 1.5; }
  .laden { padding: 40px 24px; color: var(--neben); font: 1.3rem var(--hand); }
  .meldung { position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%);
             background: var(--gruen-dunkel); color: var(--creme); border-radius: 20px; padding: 9px 18px; font-size: .92rem;
             box-shadow: 0 6px 18px rgba(58,48,36,.3); z-index: 30; max-width: calc(100% - 32px); }
  .pfad { padding: 12px 24px 0; font-size: .9rem; }
  .pfad a { color: var(--gruen); text-decoration: none; font-weight: 700; }

  /* ---------- Übersicht */
  .laschen { display: flex; gap: 6px; flex-wrap: wrap; align-items: flex-end; padding: 16px 24px 0; }
  .lasche { background: var(--heft); border: 1px solid var(--rand2); border-bottom: none; border-radius: 8px 8px 0 0;
            padding: 5px 14px 4px; font: 600 .9rem var(--sans); color: var(--neben); cursor: pointer; }
  .lasche.an { background: var(--terra); border-color: var(--terra); color: #fff; }
  .lasche.geraet { background: var(--leinen2); font-weight: 400; }
  .lasche.geraet::before { content: "◆ "; color: var(--gruen-hell); }
  .lasche.geraet.an { background: var(--terra); }
  .lasche.geraet.an::before { color: #fff; }
  .trenner { width: 14px; flex: none; }
  .kladdenblatt { margin: 0 24px 24px; background: var(--heft); border: 1px solid var(--rand2); border-radius: 0 6px 6px 6px;
                  padding: 22px 22px 22px 70px; position: relative; min-height: 50vh;
                  background-image: linear-gradient(90deg, transparent 46px, rgba(164,85,47,.5) 46px 48px, transparent 48px); }
  .kladdenblatt.frei { border-radius: 6px; margin-top: 16px; }
  .blattkopf { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: center; justify-content: space-between; margin-bottom: 14px; }
  .kladdenblatt h2, .kladdenblatt h3 { font: 1.6rem/1.2 var(--hand); color: var(--tinte); margin: 0; }
  .kladdenblatt h3 { font-size: 1.3rem; margin: 26px 0 12px; }
  .zettel { display: grid; grid-template-columns: repeat(auto-fill, minmax(178px, 1fr)); gap: 18px; }
  .kachel { display: block; color: inherit; text-decoration: none; background: #fffdf3; padding: 9px 9px 6px; position: relative;
            box-shadow: 0 2px 6px rgba(58,48,36,.16); transition: box-shadow .15s;
            background-image: repeating-linear-gradient(180deg, transparent 0 21px, var(--linie) 21px 22px); background-position: 0 108px; }
  .kachel:hover, .kachel:focus-visible { box-shadow: 0 4px 12px rgba(58,48,36,.28); outline: none; }
  .kachel:nth-child(3n+1) { transform: rotate(-.8deg); } .kachel:nth-child(3n+2) { transform: rotate(.6deg); }
  .kachel .bild { height: 92px; border: 4px solid #fff; box-shadow: 0 1px 3px rgba(0,0,0,.2); overflow: hidden; background: var(--sand); }
  .kachel .bild img { width: 100%; height: 100%; object-fit: cover; }
  .kachel .bild.ohne { background: var(--gruen); color: var(--sand); display: flex; align-items: center; justify-content: center; }
  .kachel .bild.ohne svg { width: 46px; height: 46px; opacity: .85; }
  .kachel b { display: block; font: 1.3rem/22px var(--hand); color: var(--tinte); margin-top: 8px; min-height: 44px; font-weight: 400;
              overflow-wrap: anywhere; }
  .kachel small { display: block; font: .8rem/22px var(--sans); color: var(--neben); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kachel .punkt { position: absolute; top: 4px; right: 4px; width: 12px; height: 12px; border-radius: 50%; background: var(--terra);
                   border: 2px solid #fffdf3; }
  .kachel .marke { position: absolute; top: 14px; left: 14px; background: var(--creme); color: var(--terra); border: 1px solid var(--terra);
                   border-radius: 3px; font: 700 .62rem var(--sans); letter-spacing: .08em; text-transform: uppercase; padding: 1px 5px; }
  .leer { font: 1.25rem/1.6 var(--hand); color: var(--tinte); padding: 12px 0; }
  .eingang-hinweis { display: flex; gap: 16px; align-items: center; margin-top: 22px; padding-top: 14px; border-top: 1px dashed var(--rand2);
                     color: inherit; text-decoration: none; }
  .lose { width: 78px; height: 60px; background: linear-gradient(135deg, #d8c7a6, #a98d63); border: 4px solid #fff; box-shadow: 0 2px 5px rgba(0,0,0,.25); flex: none; }
  .lose:nth-child(2) { transform: rotate(-6deg); margin-left: -40px; } .lose:nth-child(3) { transform: rotate(4deg); margin-left: -40px; }
  .eingang-hinweis p { margin: 0; font-size: .9rem; color: var(--neben); }
  .eingang-hinweis p b { font: 1.15rem var(--hand); color: var(--terra); font-weight: 400; }
  .fuss { margin-top: 30px; font-size: .82rem; }
  .fuss a { color: var(--aus); }

  /* ---------- Rezeptseite */
  .rezept { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 22px; padding: 16px 24px 26px; }
  .heft { background: var(--heft); padding: 16px 30px 30px 88px; position: relative; border-radius: 3px; min-width: 0; container-type: inline-size;
          box-shadow: 0 6px 18px rgba(58,48,36,.18); line-height: var(--zeile);
          background-image: linear-gradient(90deg, transparent 64px, rgba(164,85,47,.55) 64px 66px, transparent 66px),
            repeating-linear-gradient(180deg, transparent 0 31px, var(--linie) 31px 32px);
          background-position: 0 0, 0 16px; }
  .heft::before { content: ""; position: absolute; left: 22px; top: 40px; bottom: 40px; width: 14px;
                  background: radial-gradient(circle, #ddd3bc 0 5px, transparent 6px) 0 0/14px 96px repeat-y; }
  .heft .band { position: absolute; top: -9px; left: 42%; width: 104px; height: 24px; background: rgba(201,138,27,.34); transform: rotate(-2.5deg); }
  .heft h2.titel { font: 2.4rem/64px var(--hand); color: var(--tinte); margin: 0; font-weight: 400; overflow-wrap: anywhere; }
  .heft .untertitel { font: 1.1rem/var(--zeile) var(--hand2); color: var(--tinte); opacity: .8; }
  .mit-foto h2.titel, .mit-foto .untertitel, .mit-foto .meta { padding-right: 210px; }
  .meta { font: .92rem/var(--zeile) var(--sans); color: var(--neben); }
  .meta span + span::before { content: " · "; }
  .entwurf-marke { color: var(--terra); font-weight: 700; }
  .foto { position: absolute; top: 22px; right: 30px; width: 180px; background: #fff; padding: 6px; transform: rotate(2.2deg);
          box-shadow: 0 3px 8px rgba(58,48,36,.25); line-height: 1; margin: 0; cursor: zoom-in; }
  .foto img { width: 100%; height: 130px; object-fit: cover; }
  .foto i { position: absolute; width: 30px; height: 30px; background: var(--braun); opacity: .85; }
  .foto i.a { top: -5px; left: -5px; clip-path: polygon(0 0, 100% 0, 0 100%); }
  .foto i.b { bottom: -5px; right: -5px; clip-path: polygon(100% 0, 100% 100%, 0 100%); }
  .spalten { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.4fr); gap: 30px; margin-top: calc(2 * var(--zeile)); }
  @container (max-width: 640px) { .spalten { grid-template-columns: 1fr; gap: var(--zeile); } }
  .heft h3 { font: 1.4rem/var(--zeile) var(--hand); color: var(--tinte); margin: 0; font-weight: 400; }
  .heft h4 { font: 1.15rem/var(--zeile) var(--hand); color: var(--tinte); margin: 0; font-weight: 400; }
  .portionen { display: flex; align-items: center; gap: 8px; font: .9rem/var(--zeile) var(--sans); }
  .portionen button { display: inline-flex; width: 26px; height: 26px; border-radius: 50%; border: 1px solid var(--gruen); color: var(--gruen);
                      background: var(--creme); align-items: center; justify-content: center; font-size: 1rem; cursor: pointer; padding: 0; }
  .portionen button:disabled { opacity: .35; cursor: default; }
  .portionen b { font-size: 1rem; }
  .portionen .zurueck { border: none; width: auto; height: auto; background: none; color: var(--aus); font-size: .8rem; text-decoration: underline; border-radius: 0; }
  .zutat { display: flex; gap: 10px; font: 1rem/var(--zeile) var(--sans); align-items: baseline; }
  .zutat .m { min-width: 74px; text-align: right; color: var(--neben); white-space: nowrap; flex: none; }
  .zutat .n { min-width: 0; }
  .zutat .nz { color: var(--neben); }
  .unsicher, .ist-unsicher .m, .ist-unsicher .n { color: var(--terra); text-decoration: underline dotted; text-underline-offset: 4px; }
  .ist-unsicher .nz { color: var(--terra); }
  .schild { font: 700 .62rem/1.3 var(--sans); letter-spacing: .08em; text-transform: uppercase; color: var(--terra); border: 1px solid var(--terra);
            border-radius: 3px; padding: 1px 4px; margin-left: 6px; text-decoration: none; display: inline-block; white-space: nowrap; vertical-align: 2px; }
  .schild.ergaenzt { border-style: dashed; }
  .hinweistext { font: .78rem/var(--zeile) var(--sans); color: var(--terra); padding-left: 84px; }
  .schritt .hinweistext { padding-left: 0; }
  .schritt { font: 1rem/var(--zeile) var(--sans); margin: 0; padding-left: 30px; position: relative; }
  .schritt .nr { position: absolute; left: 0; font: 1.25rem/var(--zeile) var(--hand); color: var(--tinte); }
  .stempel { display: inline-block; font: 700 .72rem/1.35 var(--sans); letter-spacing: .06em; text-transform: uppercase; color: var(--gruen);
             border: 1.5px solid var(--gruen); border-radius: 3px; padding: 3px 6px; transform: rotate(-1.5deg) translateY(-2px);
             margin-left: 6px; opacity: .88; max-width: calc(100% - 8px); }
  .stempel .fehlt { color: var(--terra); }
  .stempel.ergaenzt { color: var(--terra); border-color: var(--terra); border-style: dashed; }
  .stempel.ergaenzt::after { content: " · ergänzt"; }
  :host([englisch]) .stempel.ergaenzt::after { content: " · added"; }
  .notizen { margin-top: var(--zeile); }
  .notiz { font: 1.2rem/var(--zeile) var(--hand); color: var(--tinte); transform: rotate(-1.2deg); transform-origin: left; }
  .notiz.andere { font-family: var(--hand2); color: var(--terra); font-size: 1.05rem; }
  .notiz small { font: .7rem var(--sans); color: var(--aus); margin-left: 6px; }
  .weitere { display: flex; flex-wrap: wrap; gap: 14px; margin-top: var(--zeile); }
  .weitere button { background: #fff; padding: 4px; border: none; box-shadow: 0 2px 5px rgba(58,48,36,.2); cursor: zoom-in; }
  .weitere img { width: 110px; height: 80px; object-fit: cover; }
  .seite { background: var(--creme); border: 1px solid var(--rand); border-radius: 10px; padding: 16px 18px; font-size: .9rem; align-self: start; }
  .seite h2 { font: 600 1.15rem var(--serif); margin: 0 0 6px; }
  .seite .zeile { display: flex; justify-content: space-between; gap: 10px; border-top: 1px solid var(--rand); padding: 6px 0; }
  .seite .zeile > span:first-child { color: var(--neben); flex: none; }
  .seite .zeile > span:last-child { text-align: right; overflow-wrap: anywhere; }
  .seite .zeile.hinweise > span:last-child { color: var(--terra); font-weight: 700; }
  .seite .knoepfe { margin-top: 12px; }

  /* ---------- Listen (Eingang, Papierkorb) */
  .liste { display: grid; gap: 14px; }
  .posten { display: flex; gap: 14px; align-items: center; background: #fffdf3; padding: 10px; box-shadow: 0 2px 6px rgba(58,48,36,.14); }
  .posten .vorschau { width: 96px; height: 72px; border: 4px solid #fff; box-shadow: 0 1px 3px rgba(0,0,0,.2); flex: none; background: var(--sand);
                      overflow: hidden; display: flex; align-items: center; justify-content: center; color: var(--neben); font-size: .75rem; }
  .posten .vorschau img { width: 100%; height: 100%; object-fit: cover; }
  .posten .text { flex: 1; min-width: 0; }
  .posten .text b { display: block; font: 1.2rem/1.3 var(--hand); color: var(--tinte); font-weight: 400; overflow-wrap: anywhere; }
  .posten .text small { color: var(--neben); }

  /* ---------- Dialog */
  .dialog { padding-bottom: 90px; }
  .fortschritt { display: flex; gap: 6px; padding: 16px 24px 0; flex-wrap: wrap; }
  .fortschritt button { background: var(--heft); border: 1px solid var(--rand2); border-bottom: none; border-radius: 8px 8px 0 0;
                        padding: 5px 14px 4px; font: 600 .9rem var(--sans); color: var(--neben); cursor: pointer; }
  .fortschritt button.an { background: var(--terra); border-color: var(--terra); color: #fff; }
  .fortschritt button.fehlerhaft:not(.an) { color: var(--terra); border-color: var(--terra); }
  .fortschritt button span { display: inline-block; width: 20px; height: 20px; line-height: 20px; border-radius: 50%; text-align: center;
                             background: rgba(0,0,0,.08); margin-right: 6px; font-size: .78rem; }
  .formblatt { margin: 0 24px 24px; background: var(--heft); border: 1px solid var(--rand2); border-radius: 0 6px 6px 6px;
               padding: 20px 24px 26px 70px; position: relative;
               background-image: linear-gradient(90deg, transparent 46px, rgba(164,85,47,.5) 46px 48px, transparent 48px); }
  .formblatt h2 { font: 1.6rem/1.2 var(--hand); color: var(--tinte); margin: 0 0 14px; font-weight: 400; }
  .formblatt h3 { font: 1.2rem/1.2 var(--hand); color: var(--tinte); margin: 22px 0 10px; font-weight: 400; }
  .raster { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px 16px; }
  .feld { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .feld.breit { grid-column: 1 / -1; }
  .feld > span, .feldname { font: 700 .74rem var(--sans); letter-spacing: .05em; text-transform: uppercase; color: var(--neben); }
  .feld > span em { color: var(--terra); font-style: normal; }
  input[type=text], input[type=search], input[type=url], select, textarea {
    font: .95rem var(--sans); color: var(--braun); background: var(--creme); border: 1px solid var(--rand2); border-radius: 6px;
    padding: 7px 9px; width: 100%; min-width: 0; }
  textarea { resize: vertical; line-height: 1.45; }
  input:focus, select:focus, textarea:focus { outline: 2px solid rgba(79,93,63,.35); border-color: var(--gruen); }
  .fehlerhaft input, .fehlerhaft select, .fehlerhaft textarea, input.fehlerhaft, select.fehlerhaft, textarea.fehlerhaft { border-color: var(--terra); background: #fbefe6; }
  .feldfehler { color: var(--terra); font-size: .8rem; line-height: 1.3; }
  .paar { display: flex; gap: 6px; align-items: center; }
  .paar > * { flex: 1; }
  .paar > .bis { flex: none; color: var(--neben); }
  .portionen-feld { grid-column: span 2; }
  .portionen-feld .paar > input:first-child { flex: 0 0 76px; }
  .haken { display: flex; gap: 8px; align-items: center; font-size: .92rem; }
  .haken.entfernt small { opacity: .7; }
  .haken input { width: 18px; height: 18px; accent-color: var(--gruen); }
  .gruppe-haken { display: flex; flex-wrap: wrap; gap: 6px 18px; }
  .zeilen { display: grid; gap: 8px; }
  .zzeile { display: grid; grid-template-columns: 1.1fr 70px 70px 96px 1.6fr 1.1fr 96px; gap: 6px; align-items: start;
            background: rgba(255,253,248,.6); padding: 6px; border-radius: 6px; border: 1px solid transparent; }
  .zzeile.zeile-fehler { border-color: var(--terra); }
  .zkopf { display: grid; grid-template-columns: 1.1fr 70px 70px 96px 1.6fr 1.1fr 96px; gap: 6px; padding: 0 6px; }
  .zkopf span { font: 700 .7rem var(--sans); letter-spacing: .05em; text-transform: uppercase; color: var(--neben); }
  .zeilenknoepfe { display: flex; gap: 2px; }
  .mini { width: 30px; height: 32px; border: 1px solid var(--rand2); background: var(--creme); border-radius: 6px; cursor: pointer; color: var(--neben); padding: 0; }
  .mini:disabled { opacity: .35; cursor: default; }
  .mini.weg { color: var(--terra); }
  .zhinweis { grid-column: 1 / -1; color: var(--terra); font-size: .8rem; }
  .einfuegen { margin-top: 18px; border: 1px dashed var(--rand2); border-radius: 8px; padding: 10px 12px; background: rgba(255,253,248,.5); }
  .einfuegen summary { cursor: pointer; font-weight: 700; color: var(--gruen); }
  .einfuegen textarea { margin: 10px 0 8px; min-height: 130px; font-family: var(--sans); }
  .szeile { display: grid; grid-template-columns: 36px 1fr auto; gap: 8px 10px; background: rgba(255,253,248,.6); padding: 10px; border-radius: 6px;
            border: 1px solid transparent; }
  .szeile.zeile-fehler { border-color: var(--terra); }
  .szeile .nr { font: 1.4rem/1.2 var(--hand); color: var(--tinte); padding-top: 4px; }
  .szeile .inhalt { display: grid; gap: 8px; min-width: 0; }
  .szeile textarea { min-height: 64px; max-height: 50vh; field-sizing: content; }
  .knopf .lang { display: contents; }
  .geraetfelder { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px 12px; padding: 10px; border-radius: 6px;
                  border: 1.5px solid var(--gruen-hell); background: rgba(138,154,114,.08); }
  .geraetfelder .haken { align-self: end; padding-bottom: 7px; }
  .vorlage { margin: 16px 24px 0; padding: 12px 14px; background: var(--creme); border: 1px solid var(--rand); border-radius: 8px; }
  .vorlage p { margin: 0 0 8px; color: var(--neben); font-size: .9rem; }
  .vorlage .bilder { display: flex; gap: 12px; overflow-x: auto; }
  .vorlage .bilder button, .vorlage .bilder a { flex: none; background: #fff; padding: 4px; border: none; box-shadow: 0 2px 5px rgba(58,48,36,.2); cursor: zoom-in; }
  .vorlage img { height: 180px; width: auto; max-width: 260px; object-fit: contain; }
  .pdf { display: flex; align-items: center; justify-content: center; width: 96px; height: 72px; background: var(--leinen2); color: var(--terra);
         font: 700 .9rem var(--sans); text-decoration: none; }
  .bildraster { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 14px; }
  .bildkarte { background: #fff; padding: 6px; box-shadow: 0 2px 6px rgba(58,48,36,.16); display: grid; gap: 6px; font-size: .82rem; align-content: start; }
  .bildkarte .vorschau { height: 100px; background: var(--leinen2); display: flex; align-items: center; justify-content: center; overflow: hidden; color: var(--neben); }
  .bildkarte .vorschau img { width: 100%; height: 100%; object-fit: cover; }
  .bildkarte.weg .vorschau { opacity: .3; }
  .bildkarte .zustand { color: var(--neben); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bildkarte .zustand.fehler { color: var(--terra); white-space: normal; }
  .laedt::after { content: ""; display: inline-block; width: 10px; height: 10px; margin-left: 6px; border: 2px solid var(--gruen-hell);
                  border-top-color: transparent; border-radius: 50%; animation: drehen .8s linear infinite; vertical-align: -1px; }
  @keyframes drehen { to { transform: rotate(360deg); } }
  .datei-knoepfe { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
  .datei-knoepfe label { cursor: pointer; }
  .datei-knoepfe input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  .notizliste { display: grid; gap: 8px; }
  .notizliste .notizzeile { display: flex; gap: 10px; align-items: baseline; background: rgba(255,253,248,.6); padding: 6px 8px; border-radius: 6px; }
  .notizliste .notizzeile div { flex: 1; font: 1.05rem/1.5 var(--hand); color: var(--tinte); }
  .notizliste .notizzeile.andere div { font-family: var(--hand2); color: var(--terra); font-size: .95rem; }
  .notizliste small { color: var(--aus); font-size: .75rem; white-space: nowrap; }
  .leiste-unten { position: sticky; bottom: 0; z-index: 5; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: flex-end;
                  padding: 12px 24px; padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px));
                  background: rgba(251,248,242,.96); border-top: 1px solid var(--rand2); box-shadow: 0 -4px 12px rgba(58,48,36,.08); }
  .leiste-unten .links { margin-right: auto; display: flex; gap: 8px; }

  /* ---------- Schicht (Rückfragen, Bilder, Foto ablegen) */
  .schleier { position: fixed; inset: 0; background: rgba(40,34,26,.55); z-index: 20; display: flex; align-items: center; justify-content: center; padding: 16px; }
  .karte { background: var(--heft); border-radius: 10px; box-shadow: 0 12px 34px rgba(0,0,0,.35); padding: 20px 22px; width: min(460px, 100%);
           max-height: calc(100vh - 32px); overflow: auto; }
  .karte.gross { width: min(980px, 100%); }
  .karte h2 { font: 1.5rem/1.2 var(--hand); color: var(--tinte); margin: 0 0 10px; font-weight: 400; }
  .karte p { margin: 0 0 12px; }
  .karte .knoepfe { justify-content: flex-end; margin-top: 16px; }
  .sterne { display: flex; flex-direction: row-reverse; gap: 6px; justify-content: center; margin: 6px 0 4px; }
  .sterne button { font-size: 2rem; line-height: 1; background: none; border: none; color: var(--rand2); cursor: pointer; padding: 2px 4px; }
  .sterne button:hover, .sterne button:hover ~ button, .sterne button:focus-visible, .sterne button:focus-visible ~ button { color: var(--ocker); outline: none; }
  .grossbilder { display: grid; gap: 16px; }
  .grossbilder img { max-width: 100%; height: auto; margin: 0 auto; background: #fff; padding: 6px; box-shadow: 0 2px 8px rgba(0,0,0,.2); }

  /* ---------- Einkaufsliste (Schicht) */
  .einkauf-kopf { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; margin-bottom: 8px; }
  .einkauf-kopf select { width: auto; max-width: 100%; }
  .einkauf-liste { display: grid; margin-top: 6px; max-height: 52vh; overflow: auto; }
  .einkauf-liste h4 { font: 1.15rem/1.3 var(--hand); color: var(--tinte); margin: 12px 0 2px; font-weight: 400; }
  .einkauf-posten { display: flex; gap: 10px; align-items: center; padding: 7px 4px; border-bottom: 1px solid var(--rand); cursor: pointer; font-size: .95rem; }
  .einkauf-posten input { width: 20px; height: 20px; accent-color: var(--gruen); flex: none; margin: 0; }
  .einkauf-posten span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .einkauf-posten.grau span { color: var(--aus); }
  .einkauf-posten small { color: var(--aus); font-size: .74rem; white-space: nowrap; border: 1px solid var(--rand2); border-radius: 3px; padding: 0 5px; }

  /* ---------- Kochmodus: keine Kladde, Leinengrund, große Druckschrift, nur der Titel handschriftlich */
  :host([kochmodus]) .kopf { display: none; }
  :host([kochmodus]) .meldung { bottom: calc(112px + env(safe-area-inset-bottom, 0px)); font-size: 1.05rem; }
  .koch { min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; touch-action: pan-y; -webkit-user-select: none; user-select: none; }
  .koch-rahmen { flex: 1; display: flex; flex-direction: column; }
  .koch-timer { position: sticky; top: 0; z-index: 6; display: flex; align-items: center; gap: 14px 18px; flex-wrap: wrap;
                padding: 10px 30px; padding-top: calc(10px + env(safe-area-inset-top, 0px)); background: var(--gruen-dunkel); color: var(--creme);
                box-shadow: 0 4px 14px rgba(58,48,36,.25); }
  .koch-timer .zeit { font: 800 2.4rem/1 var(--sans); font-variant-numeric: tabular-nums; letter-spacing: .02em; }
  .koch-timer .was { flex: 1; min-width: 0; font-size: 1.05rem; line-height: 1.3; }
  .koch-timer .was b { display: block; font-size: .78rem; letter-spacing: .12em; text-transform: uppercase; color: var(--sand); }
  .koch-timer button { background: var(--creme); color: var(--terra); border: none; border-radius: 12px; padding: 12px 22px; font: 800 1.1rem var(--sans); cursor: pointer; }
  .koch-timer.um { background: var(--terra); animation: blinken 1s steps(2, jump-none) infinite; }
  @keyframes blinken { 50% { background: var(--ocker); } }
  .koch-kopf { display: flex; align-items: center; gap: 8px 18px; flex-wrap: wrap; padding: 18px 30px 12px; border-bottom: 1px solid var(--rand2); }
  .koch-kopf h2 { font: 2.3rem/1.15 var(--hand); color: var(--tinte); margin: 0; font-weight: 400; min-width: 0; overflow-wrap: anywhere; }
  .koch-kopf .wo { color: var(--neben); font-size: 1.05rem; }
  .koch-kopf .zu { margin-left: auto; font: 700 1rem var(--sans); color: var(--gruen); background: var(--creme); border: 2px solid var(--rand2);
                   border-radius: 12px; padding: 10px 16px; cursor: pointer; white-space: nowrap; }
  .koch-inhalt { flex: 1; width: 100%; max-width: 1180px; margin: 0 auto; padding: 24px 30px 30px; }
  .koch-nr { font: 700 .95rem var(--sans); color: var(--gruen); letter-spacing: .12em; text-transform: uppercase; }
  .koch-text { font: 600 clamp(1.45rem, 1.1vw + 1.15rem, 2rem)/1.4 var(--sans); margin: 12px 0 24px; color: var(--braun); overflow-wrap: anywhere; }
  .koch-geraet { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 24px; }
  .koch-geraet b, .koch-geraet span { font: 700 1.2rem/1.3 var(--sans); padding: 8px 14px; border-radius: 10px; border: 2px solid var(--gruen); color: var(--gruen); }
  .koch-geraet b { background: var(--gruen); color: var(--creme); }
  .koch-geraet .fehlt { border-color: var(--terra); color: var(--terra); border-style: dashed; }
  .koch-hinweis { color: var(--terra); font-size: 1rem; margin: -10px 0 20px; }
  .koch-knoepfe { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
  .gross { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 60px; font: 700 1.2rem var(--sans);
           padding: 14px 26px; border-radius: 14px; background: var(--creme); border: 2px solid var(--rand2); color: var(--braun); cursor: pointer;
           text-decoration: none; }
  .gross.timer { background: var(--gruen); color: var(--creme); border-color: var(--gruen); }
  .gross.weiter { background: var(--terra); color: #fff; border-color: var(--terra); }
  .gross:disabled { opacity: .35; cursor: default; }
  .koch-unten { position: sticky; bottom: 0; z-index: 5; display: flex; align-items: center; gap: 14px; padding: 14px 30px;
                padding-bottom: calc(14px + env(safe-area-inset-bottom, 0px)); background: var(--leinen); border-top: 1px solid var(--rand2); }
  .koch-unten .mitte { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--neben); font-weight: 700; }
  .punkte { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
  .punkte button { width: 22px; height: 22px; padding: 5px; border: none; background: none; cursor: pointer; }
  .punkte button i { display: block; width: 12px; height: 12px; border-radius: 50%; background: var(--rand2); }
  .punkte button.an i { background: var(--gruen-hell); }
  .punkte button.jetzt i { background: var(--terra); transform: scale(1.25); }
  .koch-zkopf { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
  .koch-zkopf h3 { font: 700 1.5rem var(--sans); margin: 0; }
  .koch-portionen { display: flex; align-items: center; gap: 12px; font-size: 1.2rem; }
  .koch-portionen button { width: 48px; height: 48px; border-radius: 50%; border: 2px solid var(--gruen); color: var(--gruen); background: var(--creme);
                           font: 700 1.5rem/1 var(--sans); cursor: pointer; padding: 0; }
  .koch-portionen button:disabled { opacity: .35; cursor: default; }
  .koch-zutaten { column-width: 320px; column-gap: 44px; margin-bottom: 24px; }
  .koch-zutaten h4 { font: 1.5rem/1.3 var(--hand); color: var(--tinte); margin: 14px 0 2px; font-weight: 400; break-after: avoid; }
  .koch-zutat { display: flex; gap: 14px; width: 100%; text-align: left; font: 1.3rem/1.45 var(--sans); padding: 9px 2px; background: none; border: none;
                border-bottom: 1px solid var(--rand); color: var(--braun); cursor: pointer; break-inside: avoid; }
  .koch-zutat .m { min-width: 120px; text-align: right; color: var(--neben); font-weight: 700; flex: none; }
  .koch-zutat .nz { color: var(--neben); }
  .koch-zutat.ab, .koch-zutat.ab .m, .koch-zutat.ab .nz { color: var(--aus); text-decoration: line-through; }
  .koch-fertig { text-align: center; padding-top: 6vh; }
  .koch-fertig h3 { font: 3rem/1.2 var(--hand); color: var(--tinte); margin: 0 0 14px; font-weight: 400; }
  .koch-fertig .koch-knoepfe { justify-content: center; margin-top: 26px; }

  @media (max-width: 900px) {
    .rezept, .spalten { grid-template-columns: 1fr; }
    .mit-foto h2.titel, .mit-foto .untertitel, .mit-foto .meta { padding-right: 0; }
    .foto { position: static; transform: rotate(1.2deg); margin: 8px 0 0; width: min(280px, 100%); }
    .foto img { height: 190px; }
    .zkopf { display: none; }
    .portionen-feld { grid-column: 1 / -1; }
    .zzeile { grid-template-columns: 1fr 1fr 1fr; }
    .zzeile .z-gruppe, .zzeile .z-name, .zzeile .z-notiz { grid-column: 1 / -1; }
    .zzeile .zeilenknoepfe { grid-column: 1 / -1; justify-content: flex-end; }
    .zzeile .z-feld::before { content: attr(data-name); display: block; font: 700 .68rem var(--sans); letter-spacing: .05em;
                              text-transform: uppercase; color: var(--neben); margin-bottom: 2px; }
  }
  @media (max-width: 700px) {
    .kopf { padding-left: 12px; padding-right: 12px; gap: 10px; }
    .kopf .haus svg { width: 28px; height: 28px; }
    .kopf h1 { font-size: 1.25rem; }
    .kopftext { flex: 1 1 0; }
    .suche { margin-left: 0; width: 100%; }
    .suche input { min-width: 0; width: 100%; }
    .laschen, .fortschritt { padding: 12px 12px 0; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
    .laschen::-webkit-scrollbar, .fortschritt::-webkit-scrollbar { display: none; }
    .lasche, .fortschritt button { flex: none; white-space: nowrap; }
    .pfad { padding: 10px 12px 0; }
    .kladdenblatt, .formblatt { margin: 0 12px 12px; padding: 16px 12px 20px 40px;
      background-image: linear-gradient(90deg, transparent 26px, rgba(164,85,47,.5) 26px 28px, transparent 28px); }
    .kladdenblatt.frei { margin-top: 12px; }
    .zettel { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .rezept { padding: 12px; gap: 14px; }
    .heft { padding: 16px 14px 24px 46px;
      background-image: linear-gradient(90deg, transparent 32px, rgba(164,85,47,.55) 32px 34px, transparent 34px),
        repeating-linear-gradient(180deg, transparent 0 31px, var(--linie) 31px 32px); }
    .heft::before { left: 9px; width: 10px; background-size: 10px 96px; }
    .heft h2.titel { font-size: 1.9rem; line-height: var(--zeile); padding-top: 8px; padding-bottom: 8px; }
    .zutat .m { min-width: 64px; }
    .hinweistext { padding-left: 74px; }
    .posten { flex-wrap: wrap; }
    .posten .knoepfe { width: 100%; justify-content: flex-end; }
    .vorlage { margin: 12px 12px 0; }
    .szeile { grid-template-columns: 1fr; }
    .szeile .nr { padding: 0; }
    .leiste-unten { padding-left: 12px; padding-right: 12px; justify-content: stretch; }
    .leiste-unten .links { width: 100%; justify-content: space-between; margin: 0; }
    .leiste-unten > .knopf { flex: 1; justify-content: center; }
    .knopf .lang { display: none; }
    .koch-timer, .koch-kopf, .koch-inhalt, .koch-unten { padding-left: 14px; padding-right: 14px; }
    .koch-timer .zeit { font-size: 1.9rem; }
    .koch-timer button { padding: 10px 16px; }
    .koch-kopf h2 { font-size: 1.75rem; }
    .koch-kopf .zu { padding: 8px 12px; }
    .koch-inhalt { padding-top: 18px; }
    .gross { padding: 12px 16px; font-size: 1.05rem; min-height: 54px; }
    .koch-unten { gap: 8px; }
    .punkte { gap: 0; flex-wrap: nowrap; }
    .punkte button { width: 16px; padding: 5px 2px; }
    .punkte.viele { display: none; }
    .koch-unten .gross .lang { display: none; }
    .koch-zutat { font-size: 1.15rem; }
    .koch-zutat .m { min-width: 86px; }
    .koch-geraet b, .koch-geraet span { font-size: 1.05rem; }
  }
`;

// ------------------------------------------------------------------ Hilfen

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function gruss(name) {
  const stunde = new Date().getHours();
  const zeit = stunde < 11 ? t("Guten Morgen") : stunde < 18 ? t("Guten Tag") : t("Guten Abend");
  return name ? `${zeit}, ${name}` : zeit;
}

// Verbindung zu Home Assistant weg (home-assistant-js-websocket: 1 = kann nicht verbinden, 3 = Verbindung verloren)
function verbindungWeg(err) {
  if (err === 1 || err === 3) return true;
  if (!err || typeof err !== "object") return false;
  const code = err.code != null ? err.code : err.error && err.error.code;
  if (code === 1 || code === 3) return true;
  const text = err.message || (err.error && err.error.message) || "";
  return /connection lost|failed to fetch|networkerror/i.test(String(text));
}

function warten(ms) {
  return new Promise((ok) => setTimeout(ok, ms));
}

function fehlerText(err) {
  if (!err) return t("Unbekannter Fehler.");
  if (verbindungWeg(err)) return t("Keine Verbindung zu Home Assistant.");
  if (typeof err === "string") return err;
  return err.message || (err.error && err.error.message) || err.code || t("Unbekannter Fehler.");
}

// Deutsch mit Dezimalkomma, Englisch mit Dezimalpunkt (Name bleibt aus Gewohnheit).
function zahlDe(x, stellen = 2) {
  return Number(x).toLocaleString(SPRACHE === "de" ? "de-DE" : "en-US", { maximumFractionDigits: stellen, useGrouping: false });
}

function istZahl(x) {
  return typeof x === "number" && isFinite(x);
}

function heute() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function datum(s) {
  if (!s) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  const en = { day: "numeric", month: "short", year: "numeric" };
  if (m && SPRACHE === "de") return `${Number(m[3])}.${Number(m[2])}.${m[1]}`;
  if (m) return datumEn(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), en);
  const d = new Date(s);
  if (isNaN(d)) return String(s);
  return SPRACHE === "de" ? d.toLocaleDateString("de-DE") : datumEn(d, en);
}

function datumEn(d, opts) {
  try { return d.toLocaleDateString(GEBIET_EN, opts); } catch (e) { return d.toLocaleDateString("en", opts); }
}

function sichereUrl(u) {
  return typeof u === "string" && /^https?:\/\//i.test(u.trim()) ? u.trim() : null;
}

// Dauer in Minuten: bis 60 „45 Min.“, darüber „1 Std. 20 Min.“ (englisch „45 min“, „1 h 20 min“).
function dauer(min) {
  const m = Math.round(min);
  if (m < 60) return t("{m} Min.", { m });
  const h = Math.floor(m / 60), r = m % 60;
  return r ? t("{h} Std. {m} Min.", { h, m: r }) : t("{h} Std.", { h });
}

function spanne(von, bis) {
  if (!istZahl(von)) return "";
  if (!istZahl(bis) || bis === von) return dauer(von);
  if (von < 60 && bis <= 60) return t("{von}–{bis} Min.", { von: Math.round(von), bis: Math.round(bis) });
  const h = Math.floor(von / 60);
  if (h === Math.floor(bis / 60) && von % 60 && bis % 60) return t("{h} Std. {von}–{bis} Min.", { h, von: Math.round(von % 60), bis: Math.round(bis % 60) });
  return `${dauer(von)} – ${dauer(bis)}`;
}

function gesamtzeit(z) {
  if (!z) return "";
  const n = (v) => (istZahl(v) ? v : 0);
  const von = n(z.vorbereiten_min) + n(z.garen_min) + n(z.ruhen_min);
  const bis = n(z.vorbereiten_min) + (istZahl(z.garen_bis_min) ? z.garen_bis_min : n(z.garen_min)) + n(z.ruhen_min);
  return von > 0 ? spanne(von, bis) : "";
}

// „½“, „1 ½“, „1/2“, „1 1/2“, „0,5“, „1.5“ → Zahl; sonst null.
function mengeLesen(s) {
  s = String(s == null ? "" : s).trim();
  if (!s) return null;
  let m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  if (m && Number(m[3])) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = /^(\d+)\/(\d+)$/.exec(s);
  if (m) return Number(m[2]) ? Number(m[1]) / Number(m[2]) : null;
  m = /^(\d+(?:[.,]\d+)?)?\s?([½¼¾⅓⅔⅛])?$/.exec(s);
  if (m && (m[1] || m[2])) return (m[1] ? Number(m[1].replace(",", ".")) : 0) + (m[2] ? BRUCHZEICHEN[m[2]] : 0);
  return null;
}

function bruchText(x) {
  if (x >= 10) return zahlDe(Math.round(x), 0);
  if (x >= 5) {
    const r = Math.round(x * 2) / 2;
    return r % 1 ? `${Math.floor(r)}½` : String(r);
  }
  let ganz = Math.floor(x);
  const rest = x - ganz;
  let best = BRUECHE[0];
  for (const b of BRUECHE) if (Math.abs(b[0] - rest) < Math.abs(best[0] - rest)) best = b;
  if (best[0] === 1) ganz += 1;
  if (ganz === 0 && !best[1]) return zahlDe(x, 2);
  return `${ganz || ""}${best[1]}`;
}

function istBruch(x) {
  const rest = x - Math.floor(x);
  return BRUECHE.some((b) => b[1] && Math.abs(b[0] - rest) < 0.01);
}

function mengeAnzeige(x, einheit, skaliert) {
  einheit = einheit || "";
  if (BRUCH_EINHEITEN.has(einheit)) {
    if (skaliert || istBruch(x)) return bruchText(x);
    return zahlDe(x, 2);
  }
  if (!skaliert) return zahlDe(x, 2);
  if (einheit === "g" || einheit === "ml") {
    if (x < 10) return zahlDe(x, 1);
    if (x < 100) return zahlDe(Math.round(x), 0);
    if (x < 1000) return zahlDe(Math.round(x / 5) * 5, 0);
    return zahlDe(Math.round(x / 10) * 10, 0);
  }
  if (einheit === "kg" || einheit === "l") return zahlDe(x, 2);
  return zahlDe(x, x < 10 ? 1 : 0);
}

function zutatMenge(z, faktor) {
  if (!istZahl(z.menge)) return z.einheit || "";
  const skaliert = Math.abs(faktor - 1) > 1e-9;
  const a = z.menge * faktor;
  const b = istZahl(z.menge_bis) ? z.menge_bis * faktor : null;
  let t = mengeAnzeige(a, z.einheit, skaliert);
  if (b != null) t += `–${mengeAnzeige(b, z.einheit, skaliert)}`;
  let e = z.einheit || "";
  if (e && MEHRZAHL[e] && (b != null ? b : a) > 1) e = MEHRZAHL[e];
  return e ? `${t} ${e}` : t;
}

// Fester Regelsatz für das Einfügefeld: eine Zutat pro Zeile, „Für den Teig:“ = neue Gruppe.
const ZAHL = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s?[½¼¾⅓⅔⅛])?|[½¼¾⅓⅔⅛])`;
const ZEILE = new RegExp(String.raw`^(${ZAHL})(?:\s*[-–—]\s*(${ZAHL}))?\s*(.*)$`);

function zutatenZerlegen(text, einheiten) {
  const kandidaten = [];
  for (const e of einheiten || []) kandidaten.push([e, e]);
  const alias = SPRACHE === "de" ? EINHEIT_ALIAS : { ...EINHEIT_ALIAS, ...EINHEIT_ALIAS_EN };
  for (const [k, v] of Object.entries(alias)) kandidaten.push([k, v]);
  kandidaten.sort((a, b) => b[0].length - a[0].length);
  const zeilen = [];
  let gruppe = "";
  for (let roh of String(text || "").split(/\r?\n/)) {
    let z = roh.replace(/^\s*(?:[-•*·]|\d+[.)])\s+(?=\S)/, "").trim();
    if (!z) continue;
    if (/:\s*$/.test(z)) { gruppe = z.replace(/:\s*$/, "").trim(); continue; }
    let menge = null, bis = null, einheit = "", rest = z;
    const m = ZEILE.exec(z);
    if (m) {
      const a = mengeLesen(m[1]);
      if (a != null) {
        menge = a;
        bis = m[2] ? mengeLesen(m[2]) : null;
        rest = m[3] || "";
        for (const [k, v] of kandidaten) {
          if (rest.toLowerCase().startsWith(k.toLowerCase())) {
            const nach = rest.charAt(k.length);
            if (!nach || /[\s.,]/.test(nach)) {
              einheit = v;
              rest = rest.slice(k.length).replace(/^\.?\s*/, "");
              break;
            }
          }
        }
      }
    }
    let name = rest.trim(), notiz = "";
    const k = /^(.*?)\s*\(([^)]*)\)\s*(.*)$/.exec(name);
    if (k) {
      name = `${k[1]} ${k[3]}`.trim();
      notiz = k[2].trim();
    } else if (name.includes(",")) {
      const i = name.indexOf(",");
      notiz = name.slice(i + 1).trim();
      name = name.slice(0, i).trim();
    }
    zeilen.push({ gruppe, menge, menge_bis: bis, einheit, name, notiz });
  }
  return zeilen;
}

function geraetArt(einst, name, g) {
  const def = (einst.geraete || []).find((d) => d.name === name);
  if (def && def.art) return def.art;
  if (g && g.betriebsart) return "ofen";
  if (g && (g.ruehrelement || g.aufsatz)) return "kuechenmaschine";
  return "herd";
}

// Stempel am Schritt: Teile und fehlende Pflichtangabe.
function stempelDaten(g, einst) {
  const art = geraetArt(einst, g.name, g);
  const teile = [g.name];
  let fehlt = null;
  const temp = istZahl(g.temperatur_c) ? `${zahlDe(g.temperatur_c, 0)}\u00a0°C` : null;
  const zeit = spanne(g.dauer_min, g.dauer_bis_min);
  if (art === "ofen" || art === "dampf") {
    if (g.betriebsart) teile.push(g.betriebsart); else fehlt = t("Betriebsart fehlt");
    if (temp) teile.push(temp);
    if (istZahl(g.ebene)) teile.push(t("Ebene {n}", { n: g.ebene }));
    if (g.vorheizen) teile.push(t("vorheizen"));
    if (zeit) teile.push(zeit);
    if (istZahl(g.kerntemperatur_c)) teile.push(t("Kern {c}", { c: `${zahlDe(g.kerntemperatur_c, 0)}\u00a0°C` }));
  } else if (art === "kuechenmaschine") {
    if (g.ruehrelement) teile.push(g.ruehrelement);
    else if (g.aufsatz) { teile.push(g.aufsatz); if (g.einsatz) teile.push(g.einsatz); }
    else fehlt = t("Rührelement oder Aufsatz fehlt");
    if (g.stufe) teile.push(g.stufe === "Puls" || (SPRACHE !== "de" && g.stufe === "Pulse") ? g.stufe : t("Stufe {s}", { s: g.stufe }, "maschine"));
    if (temp) teile.push(temp);
    if (zeit) teile.push(zeit);
  } else {
    if (g.zone) teile.push(g.zone);
    if (g.stufe) teile.push(/^\d/.test(g.stufe) || g.stufe === "P" ? t("Stufe {s}", { s: g.stufe }) : g.stufe);
    if (temp) teile.push(temp);
    if (zeit) teile.push(zeit);
  }
  return { teile, fehlt };
}

// Angaben zur Betriebsart aus einstellungen.geraete[].betriebsarten_info, sonst null.
function betriebsartInfo(einst, geraet, betriebsart) {
  const def = (einst.geraete || []).find((d) => d.name === geraet);
  const liste = (def && def.betriebsarten_info) || [];
  return liste.find((x) => x && x.name === betriebsart) || null;
}

// Hinweis, wenn die Temperatur außerhalb des Bereichs der Betriebsart liegt (sperrt das Speichern nicht).
function temperaturHinweis(einst, s) {
  const info = betriebsartInfo(einst, s.geraet, s.betriebsart);
  const temp = mengeLesen(s.temperatur);
  if (!info || temp == null) return "";
  const min = istZahl(info.min_c) ? info.min_c : null, max = istZahl(info.max_c) ? info.max_c : null;
  if ((min != null && temp < min) || (max != null && temp > max)) {
    const bereich = min != null && max != null ? `${min}–${max}\u00a0°C` : min != null ? t("ab {c}", { c: `${min}\u00a0°C` }) : t("bis {c}", { c: `${max}\u00a0°C` });
    return t("{art} geht laut Anleitung {bereich}.", { art: s.betriebsart, bereich });
  }
  return "";
}

function bildWahl(bilder) {
  const b = bilder || [];
  return b.find((x) => x.art === "gericht" && x.url_gross) || b.find((x) => x.art === "zeichnung" && x.url_gross) || null;
}

// Pfad unterhalb von /recipe_kladde → Ansicht.
function wegAus(p) {
  if (p === BASIS || p.startsWith(BASIS + "/")) p = p.slice(BASIS.length);
  const t = p.split("/").filter(Boolean).map((x) => decodeURIComponent(x));
  const id = t[1] != null && /^\d+$/.test(t[1]) ? Number(t[1]) : null;
  if (!t.length) return { ansicht: "uebersicht", key: "uebersicht" };
  if (t[0] === "rezept" && id != null) return { ansicht: "rezept", id, key: `rezept/${id}` };
  if (t[0] === "neu") return { ansicht: "editor", id: null, key: "neu" };
  if (t[0] === "bearbeiten" && id != null) return { ansicht: "editor", id, key: `bearbeiten/${id}` };
  if (t[0] === "eingang") return { ansicht: "eingang", key: "eingang" };
  if (t[0] === "papierkorb") return { ansicht: "papierkorb", key: "papierkorb" };
  if (t[0] === "kochen" && id != null) return { ansicht: "kochen", id, key: `kochen/${id}` };
  return { ansicht: "unbekannt", key: `unbekannt/${p}` };
}

// ------------------------------------------------------------------ Küche (Stufe 2)

const WISCH_PX = 60;
let wachHinweisGezeigt = false;

// Bezugsmenge der Portionen oder null (dann gibt es keinen Portionsrechner).
function portionsBasis(r) {
  const p = (r && r.portionen) || {};
  return istZahl(p.menge) && p.menge > 0 ? p.menge : null;
}

// „H:MM:SS“ → Sekunden, sonst null.
function sekundenAus(t) {
  const m = /^(\d+):(\d{1,2}):(\d{1,2})$/.exec(String(t == null ? "" : t).trim());
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

// Sekunden → „mm:ss“, ab einer Stunde „h:mm:ss“.
function uhrText(sek) {
  sek = Math.max(0, Math.round(sek));
  const h = Math.floor(sek / 3600), m = Math.floor((sek % 3600) / 60), s = sek % 60;
  const zz = (x) => String(x).padStart(2, "0");
  return h ? `${h}:${zz(m)}:${zz(s)}` : `${zz(m)}:${zz(s)}`;
}

// Haupt-Handschrift „Kladde Hand“ (mitgeliefert, siehe schrift/OFL.txt; eine eigene im Datenordner hat Vorrang):
// angemeldet laden und über die FontFace-API einbinden. Einmal je Dokument.
let handschriftVersprechen = null;
let handschriftDatenUrl = ""; // dieselbe Schrift als data:-Adresse, nur für die Druckkarte
function handschriftLaden(hass) {
  if (handschriftVersprechen) return handschriftVersprechen;
  handschriftVersprechen = (async () => {
    const antwort = await hass.fetchWithAuth(SCHRIFT_URL);
    if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
    const bytes = new Uint8Array(await antwort.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const schrift = new FontFace("Kladde Hand", bytes.slice().buffer, { display: "swap" });
    await schrift.load();
    document.fonts.add(schrift);
    handschriftDatenUrl = `data:font/woff2;base64,${btoa(bin)}`;
    return true;
  })().catch((err) => {
    handschriftVersprechen = null;
    console.warn("Kochbuch: eigene Handschrift nicht geladen", err);
    return false;
  });
  return handschriftVersprechen;
}

// @font-face-Regeln der Seite (nur die Schriften des Kochbuchs) für das Druckdokument, URLs absolut.
// Die eigene Handschrift kommt als data:-Adresse dazu; ein PDF daraus bettet nur die benutzten Zeichen ein.
function schriftRegeln() {
  const familien = /Kladde Hand|Playwrite DE LA|Nunito Sans|Cormorant Garamond/i;
  const regeln = [];
  for (const blatt of Array.from(document.styleSheets || [])) {
    let liste;
    try { liste = blatt.cssRules; } catch (e) { continue; }
    for (const regel of Array.from(liste || [])) {
      if (regel.type !== 5 || !familien.test(regel.style.getPropertyValue("font-family"))) continue;
      const basis = blatt.href || location.href;
      const text = regel.cssText.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (_, __, u) => {
        try { return `url("${new URL(u, basis).href}")`; } catch (e) { return "none"; }
      });
      if (!text.includes("<")) regeln.push(text);
    }
  }
  if (handschriftDatenUrl) regeln.push(`@font-face { font-family: "Kladde Hand"; src: url("${handschriftDatenUrl}") format("woff2"); }`);
  return regeln.join("\n");
}

// Druckkarte A5 im Stil der Kladde: Linien, Randstrich, Titel und Notizen in Handschrift.
const DRUCKSTIL = `
  @page { size: A5 portrait; margin: 10mm; }
  :root { --zeile: 5.8mm; --linie: rgba(80,110,150,.32); --terra: #a4552f; --tinte: #34405a; --braun: #3a3024; --neben: #5f523f;
          --gruen: #4f5d3f; --aus: #8c7f69;
          --sans: "Nunito Sans", "Avenir Next", Avenir, Helvetica, Arial, sans-serif;
          --hand: "Kladde Hand", "Playwrite DE LA", "Bradley Hand", "Segoe Print", cursive;
          --hand2: "Playwrite DE LA", "Bradley Hand", "Segoe Print", cursive; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; background: #fff; }
  body { font: 8.8pt/var(--zeile) var(--sans); color: var(--braun); padding: 0 0 0 12mm; position: relative;
         background-image: linear-gradient(90deg, transparent 8.6mm, rgba(164,85,47,.62) 8.6mm 9.1mm, transparent 9.1mm),
           repeating-linear-gradient(180deg, transparent 0 calc(var(--zeile) - .22mm), var(--linie) calc(var(--zeile) - .22mm) var(--zeile)); }
  h1 { font: 400 19pt/calc(2 * var(--zeile)) var(--hand); color: var(--tinte); margin: 0; overflow-wrap: anywhere; }
  h2 { font: 400 12pt/var(--zeile) var(--hand); color: var(--tinte); margin: var(--zeile) 0 0; }
  h2 small { font: 8pt var(--sans); color: var(--neben); margin-left: 2mm; }
  h3 { font: 400 11pt/var(--zeile) var(--hand); color: var(--tinte); margin: 0; break-after: avoid; }
  .unter { font: 400 10.5pt/var(--zeile) var(--hand2); color: var(--tinte); opacity: .85; }
  .meta { font-size: 8pt; color: var(--neben); }
  .foto { float: right; width: 36mm; height: calc(5 * var(--zeile)); margin: 1mm 1.5mm 1mm 4mm; object-fit: cover; border: 1.6mm solid #fff;
          box-shadow: 0 .4mm 1.2mm rgba(0,0,0,.3); transform: rotate(1.6deg); }
  .zutaten { columns: 2; column-gap: 6mm; }
  .z { display: flex; gap: 2mm; break-inside: avoid; }
  .z .m { flex: none; min-width: 15mm; text-align: right; color: var(--neben); white-space: nowrap; }
  .z .nz { color: var(--neben); }
  .s { margin: 0; padding-left: 6mm; position: relative; break-inside: avoid; }
  .s .nr { position: absolute; left: 0; font: 400 11pt/var(--zeile) var(--hand); color: var(--tinte); }
  .stempel { display: inline-block; font: 700 6.4pt/1.25 var(--sans); letter-spacing: .05em; text-transform: uppercase; color: var(--gruen);
             border: .3mm solid var(--gruen); border-radius: .6mm; padding: .25mm 1mm; margin-left: 1mm; transform: rotate(-1.2deg); vertical-align: .3mm; }
  .notiz { font: 400 11pt/var(--zeile) var(--hand); color: var(--tinte); break-inside: avoid; }
  .notiz.andere { font-family: var(--hand2); color: var(--terra); font-size: 9.5pt; }
  .notiz small { font: 6.5pt var(--sans); color: var(--aus); margin-left: 1.5mm; }
  .fuss { margin-top: var(--zeile); font-size: 7pt; color: var(--aus); overflow-wrap: anywhere; break-inside: avoid; }
  .klar { clear: both; }
`;

// ------------------------------------------------------------------ Formular ↔ Rezept

const SERVERFELDER = ["id", "status", "herkunft", "erstellt_von", "erstellt_am", "geaendert_von", "geaendert_am", "bilder", "gekocht", "hinweise_offen"];

function zuFormular(rezept) {
  const r = rezept ? JSON.parse(JSON.stringify(rezept)) : {};
  const s = (v) => (v == null ? "" : String(v));
  const zs = (v) => (istZahl(v) ? zahlDe(v, 3) : s(v));
  const basis = { ...r };
  for (const k of SERVERFELDER) delete basis[k];
  const p = r.portionen || {}, z = r.zeiten || {}, q = r.quelle || {};
  const f = {
    basis, status: r.status || null, herkunft: r.herkunft || null,
    titel: s(r.titel), untertitel: s(r.untertitel), kategorie: s(r.kategorie), geraete: [...(r.geraete || [])],
    portionen_menge: zs(p.menge), portionen_einheit: s(p.einheit),
    vorbereiten: zs(z.vorbereiten_min), garen: zs(z.garen_min), garen_bis: zs(z.garen_bis_min), ruhen: zs(z.ruhen_min),
    schwierigkeit: s(r.schwierigkeit), quelle_art: s(q.art), quelle_text: s(q.text), quelle_url: s(q.url),
    zutaten: (r.zutaten || []).map((x) => ({
      gruppe: s(x.gruppe), menge: zs(x.menge), menge_bis: zs(x.menge_bis), einheit: s(x.einheit), name: s(x.name),
      notiz: s(x.notiz), hinweis: x.hinweis || null,
    })),
    schritte: (r.schritte || []).map((x) => {
      const g = x.geraet || {};
      return {
        text: s(x.text), geraet: s(g.name), betriebsart: s(g.betriebsart), temperatur: zs(g.temperatur_c), ebene: zs(g.ebene),
        vorheizen: !!g.vorheizen, dauer: zs(g.dauer_min), dauer_bis: zs(g.dauer_bis_min), kern: zs(g.kerntemperatur_c),
        ruehrelement: s(g.ruehrelement), aufsatz: s(g.aufsatz), einsatz: s(g.einsatz), stufe: s(g.stufe), zone: s(g.zone),
        hinweis: x.hinweis || null,
      };
    }),
    notizen: (r.notizen || []).map((n) => ({ ...n })),
    bilder: (r.bilder || []).slice(), entfernen: [], neu: [],
    fehler: {}, meldung: "", neueNotiz: "", einfuegeText: "", einfuegenOffen: !(r.zutaten || []).length,
    schritt: 1, geaendert: false,
  };
  if (!f.zutaten.length) f.zutaten.push(leereZutat());
  if (!f.schritte.length) f.schritte.push(leererSchritt());
  return f;
}

function leereZutat(gruppe = "") {
  return { gruppe, menge: "", menge_bis: "", einheit: "", name: "", notiz: "", hinweis: null };
}

function leererSchritt() {
  return { text: "", geraet: "", betriebsart: "", temperatur: "", ebene: "", vorheizen: false, dauer: "", dauer_bis: "", kern: "",
           ruehrelement: "", aufsatz: "", einsatz: "", stufe: "", zone: "", hinweis: null };
}

function ausFormular(f, einst) {
  const fehler = {};
  const zahl = (wert, pfad, ganz) => {
    const text = String(wert == null ? "" : wert).trim();
    if (!text) return null;
    const v = mengeLesen(text);
    if (v == null || v < 0) { fehler[pfad] = t("Bitte eine Zahl eintragen."); return null; }
    return ganz ? Math.round(v) : v;
  };
  const r = JSON.parse(JSON.stringify(f.basis || {}));
  r.titel = f.titel.trim();
  if (!r.titel) fehler.titel = t("Bitte einen Titel eintragen.");
  r.untertitel = f.untertitel.trim() || null;
  r.kategorie = f.kategorie || null;
  const pm = zahl(f.portionen_menge, "portionen_menge");
  r.portionen = pm != null || f.portionen_einheit.trim() ? { menge: pm, einheit: f.portionen_einheit.trim() || null } : null;
  r.zeiten = {
    vorbereiten_min: zahl(f.vorbereiten, "vorbereiten", true), garen_min: zahl(f.garen, "garen", true),
    garen_bis_min: zahl(f.garen_bis, "garen_bis", true), ruhen_min: zahl(f.ruhen, "ruhen", true),
  };
  if (r.zeiten.garen_bis_min != null && r.zeiten.garen_min == null) fehler.garen = t("Bitte auch „von“ eintragen.");
  r.schwierigkeit = f.schwierigkeit || null;
  const url = f.quelle_url.trim();
  if (url && !sichereUrl(url)) fehler.quelle_url = t("Die Adresse muss mit http:// oder https:// beginnen.");
  r.quelle = { ...(r.quelle || {}), art: f.quelle_art || null, text: f.quelle_text.trim() || null, url: url || null };

  r.zutaten = [];
  f.zutaten.forEach((z, i) => {
    const leer = !z.name.trim() && !String(z.menge).trim() && !z.einheit.trim() && !z.notiz.trim();
    if (leer) return;
    const menge = zahl(z.menge, `zutaten.${i}.menge`);
    const bis = zahl(z.menge_bis, `zutaten.${i}.menge_bis`);
    if (!z.name.trim()) fehler[`zutaten.${i}.name`] = t("Name fehlt.");
    if (bis != null && menge == null) fehler[`zutaten.${i}.menge`] = t("Bitte auch „von“ eintragen.");
    else if (bis != null && bis < menge) fehler[`zutaten.${i}.menge_bis`] = t("„bis“ ist kleiner als die Menge.");
    const neu = { gruppe: z.gruppe.trim() || null, menge, einheit: z.einheit.trim() || null, name: z.name.trim(), notiz: z.notiz.trim() || null };
    if (bis != null) neu.menge_bis = bis;
    if (z.hinweis) neu.hinweis = z.hinweis;
    r.zutaten.push(neu);
  });

  r.schritte = [];
  const geraete = new Set(f.geraete);
  f.schritte.forEach((s, i) => {
    if (!s.text.trim() && !s.geraet) return;
    const p = `schritte.${i}`;
    if (!s.text.trim()) fehler[`${p}.text`] = t("Bitte beschreiben, was in diesem Schritt passiert.");
    const neu = { nr: r.schritte.length + 1, text: s.text.trim() };
    if (s.geraet) {
      geraete.add(s.geraet);
      const art = geraetArt(einst, s.geraet, s);
      const g = { name: s.geraet };
      if (art === "ofen" || art === "dampf") {
        if (!s.betriebsart) fehler[`${p}.betriebsart`] = t("Betriebsart fehlt.");
        g.betriebsart = s.betriebsart || null;
        g.temperatur_c = zahl(s.temperatur, `${p}.temperatur`, true);
        g.ebene = zahl(s.ebene, `${p}.ebene`, true);
        g.vorheizen = !!s.vorheizen;
        g.kerntemperatur_c = zahl(s.kern, `${p}.kern`, true);
      } else if (art === "kuechenmaschine") {
        if (!s.ruehrelement && !s.aufsatz) fehler[`${p}.ruehrelement`] = t("Bitte Rührelement oder Aufsatz wählen.");
        g.ruehrelement = s.ruehrelement || null;
        g.aufsatz = s.ruehrelement ? null : s.aufsatz || null;
        g.einsatz = g.aufsatz ? s.einsatz || null : null;
        g.stufe = s.stufe.trim() || null;
        g.temperatur_c = zahl(s.temperatur, `${p}.temperatur`, true);
      } else {
        g.zone = (s.zone || "").trim() || null;
        g.stufe = s.stufe.trim() || null;
        g.temperatur_c = zahl(s.temperatur, `${p}.temperatur`, true);
      }
      g.dauer_min = zahl(s.dauer, `${p}.dauer`);
      g.dauer_bis_min = zahl(s.dauer_bis, `${p}.dauer_bis`);
      if (g.dauer_bis_min != null && g.dauer_min == null) fehler[`${p}.dauer`] = t("Bitte auch „von“ eintragen.");
      for (const k of Object.keys(g)) if (g[k] === null) delete g[k];
      neu.geraet = g;
    }
    if (s.hinweis) neu.hinweis = s.hinweis;
    r.schritte.push(neu);
  });
  r.geraete = [...geraete];
  r.notizen = f.notizen.filter((n) => String(n.text || "").trim());
  return { rezept: r, fehler };
}

function schrittVonFehler(pfad) {
  if (pfad.startsWith("zutaten")) return 2;
  if (pfad.startsWith("schritte")) return 3;
  if (pfad.startsWith("bilder") || pfad.startsWith("notiz")) return 4;
  return 1;
}

// ------------------------------------------------------------------ Englisch
// Schlüssel = deutscher Text genau wie im Code (mit {platzhaltern}); „kontext::Text“ für gleichlautende deutsche Texte
// mit verschiedener englischer Bedeutung. Fehlt ein Eintrag, zeigt t() den deutschen Text.
const EN = {
  "Guten Morgen": "Good morning",
  "Guten Tag": "Good afternoon",
  "Guten Abend": "Good evening",
  "Unbekannter Fehler.": "Unknown error.",
  "Keine Verbindung zu Home Assistant.": "No connection to Home Assistant.",
  "Die Seite lädt von selbst neu, sobald die Verbindung wieder steht.": "The page reloads by itself once the connection is back.",
  "{m} Min.": "{m} min",
  "{h} Std. {m} Min.": "{h} h {m} min",
  "{h} Std.": "{h} h",
  "{von}–{bis} Min.": "{von}–{bis} min",
  "{h} Std. {von}–{bis} Min.": "{h} h {von}–{bis} min",
  "Betriebsart fehlt": "Mode missing",
  "Ebene {n}": "Shelf {n}",
  "vorheizen": "preheat",
  "Kern {c}": "Core temp. {c}",
  "Rührelement oder Aufsatz fehlt": "Tool or attachment missing",
  "maschine::Stufe {s}": "Speed {s}",
  "Stufe {s}": "Level {s}",
  "ab {c}": "from {c}",
  "bis {c}": "up to {c}",
  "{art} geht laut Anleitung {bereich}.": "According to the manual, {art} works at {bereich}.",
  "Bitte eine Zahl eintragen.": "Please enter a number.",
  "Bitte einen Titel eintragen.": "Please enter a title.",
  "Bitte auch „von“ eintragen.": "Please fill in “from” as well.",
  "Die Adresse muss mit http:// oder https:// beginnen.": "The address must start with http:// or https://.",
  "Name fehlt.": "Name missing.",
  "„bis“ ist kleiner als die Menge.": "“To” is smaller than the amount.",
  "Bitte beschreiben, was in diesem Schritt passiert.": "Please describe what happens in this step.",
  "Betriebsart fehlt.": "Mode missing.",
  "Bitte Rührelement oder Aufsatz wählen.": "Please choose a tool or an attachment.",
  "Zur Übersicht": "To the overview",
  "Suchen: Titel, Zutat, Notiz …": "Search: title, ingredient, note …",
  "Rezepte durchsuchen": "Search recipes",
  "Kochbuch": "Cookbook",
  "Einen Moment …": "Just a moment …",
  "Diese Seite gibt es nicht": "This page doesn't exist",
  "Vielleicht ein alter Link.": "Perhaps an old link.",
  "Das hat nicht geklappt": "That didn't work",
  "Noch einmal versuchen": "Try again",
  "‹ Übersicht": "‹ Overview",
  "1 Rezept": "1 recipe",
  "{n} Rezepte": "{n} recipes",
  "Alle": "All",
  "Gefunden: {n}": "Found: {n}",
  "Alle Rezepte": "All recipes",
  "+ Neues Rezept": "+ New recipe",
  "Nur Foto ablegen": "Just add a photo",
  "Rezept aus Text (KI)": "Recipe from text (AI)",
  "Dazu steht nichts im Heft. Vielleicht ein anderes Wort?": "Nothing about that in the notebook. Maybe try another word?",
  "Noch leer. Das erste Rezept kommt über „Neues Rezept“ oder über Claude dazu.": "Still empty. Add the first recipe with “New recipe” or via Claude.",
  "In „{name}“ steht noch nichts.": "Nothing in “{name}” yet.",
  "Kategorien und Geräte": "Categories and appliances",
  "Suche fehlgeschlagen: {fehler}": "Search failed: {fehler}",
  "Entwürfe": "Drafts",
  "Eingang: 1 Foto": "Inbox: 1 photo",
  "Eingang: {n} Fotos": "Inbox: {n} photos",
  "Papierkorb": "Trash",
  "1 Hinweis offen": "1 point to check",
  "{n} Hinweise offen": "{n} points to check",
  "Ohne Titel": "Untitled",
  "vorbereiten {zeit}": "prep {zeit}",
  "garen {zeit}": "cook {zeit}",
  "ruhen {zeit}": "rest {zeit}",
  "Quelle: {quelle}": "Source: {quelle}",
  "Bild vergrößern": "Enlarge image",
  "Zutaten": "Ingredients",
  "Zubereitung": "Method",
  "So geht’s": "Method",
  "Noch keine Schritte.": "No steps yet.",
  "Weniger": "Fewer",
  "Mehr": "More",
  "wie im Rezept": "as in the recipe",
  "Noch keine Zutaten.": "No ingredients yet.",
  "Seite öffnen": "Open page",
  "zuletzt {datum}": "last on {datum}",
  "noch nie": "never yet",
  "kasten::Zum Rezept": "About this recipe",
  "Erfasst": "Added",
  "Geändert": "Changed",
  "Quelle": "Source",
  "Gekocht": "Cooked",
  "Zu prüfen": "To check",
  "1 Hinweis": "1 point",
  "{n} Hinweise": "{n} points",
  "Kochmodus": "Cooking mode",
  "Auf die Einkaufsliste": "Add to shopping list",
  "Drucken": "Print",
  "Bearbeiten": "Edit",
  "Alles bestätigen": "Confirm all",
  "Original ansehen": "View original",
  "In den Papierkorb": "Move to trash",
  "Der Eingang ist leer.": "The inbox is empty.",
  "Foto": "Photo",
  "über Signal": "via Signal",
  "abgelegt": "photo only",
  "von Claude": "from Claude",
  "per KI": "via AI",
  "Mit KI auslesen": "Read with AI",
  "Ausfüllen": "Fill in",
  "Hier liegt, was aussortiert wurde. Es lässt sich wiederherstellen.": "This is where discarded recipes end up. They can be restored.",
  "Der Papierkorb ist leer.": "The trash is empty.",
  "weggelegt am {datum}": "discarded on {datum}",
  "Wiederherstellen": "Restore",
  "Endgültig löschen": "Delete permanently",
  "Nur lesen": "Read only",
  "Mit diesem Zugang lassen sich Rezepte ansehen, aber nicht anlegen oder ändern.": "With this account you can view recipes but not add or change them.",
  "Vorlage zum Abtippen. Antippen vergrößert.": "Original to copy from. Tap to enlarge.",
  "Neues Rezept": "New recipe",
  "Rezept ausfüllen": "Fill in recipe",
  "Rezept bearbeiten": "Edit recipe",
  "‹ Eingang": "‹ Inbox",
  "‹ Zum Rezept": "‹ Back to recipe",
  "Schritte": "Steps",
  "Grunddaten": "Details",
  "Bilder & Notizen": "Pictures & notes",
  "‹ Zurück": "‹ Back",
  "Weiter ›": "Next ›",
  "Abbrechen": "Cancel",
  "<span class=\"lang\">Als </span>Entwurf<span class=\"lang\"> speichern</span>": "<span class=\"lang\">Save as </span>Draft",
  "Speichern": "Save",
  "Titel": "Title",
  "z. B. Omas Apfelkuchen": "e.g. Grandma's apple cake",
  "Untertitel": "Subtitle",
  "z. B. mit Streuseln": "e.g. with crumble topping",
  "Kategorie": "Category",
  "– bitte wählen –": "– please choose –",
  "Schwierigkeit": "Difficulty",
  "Portionen": "Servings",
  "Anzahl": "Number",
  "Personen, Springform Ø 26 cm …": "people, 26 cm springform tin …",
  "Einheit": "Unit",
  "Zeiten in Minuten": "Times in minutes",
  "Vorbereiten": "Preparation",
  "Garen von – bis": "Cooking from – to",
  "Garen von": "Cooking from",
  "Garen bis": "Cooking to",
  "Ruhen": "Resting",
  "Geräte": "Appliances",
  "Geräte aus den Schritten kommen beim Speichern von selbst dazu.": "Appliances used in the steps are added automatically when you save.",
  "Art": "Type",
  "Text": "Text",
  "z. B. Omas Kochbuch, S. 34": "e.g. Grandma's cookbook, p. 34",
  "Adresse (Webseite)": "Address (website)",
  "Gruppe": "Group",
  "Menge": "Amount",
  "bis": "to",
  "Menge bis": "Amount to",
  "Zutat": "Ingredient",
  "Mehl": "flour",
  "Notiz": "Note",
  "z. B. zimmerwarm": "e.g. at room temperature",
  "Nach oben": "Move up",
  "Nach unten": "Move down",
  "Zeile entfernen": "Remove line",
  "+ Zeile": "+ Line",
  "Zutaten als Text einfügen": "Paste ingredients as text",
  "Für den Teig:&#10;200 g Mehl&#10;½–1 TL Zimt&#10;2 Eier (M)": "For the dough:&#10;200 g flour&#10;½–1 tsp cinnamon&#10;2 eggs (medium)",
  "Zerlegen und übernehmen": "Split and add",
  "Eine Zutat pro Zeile. Eine Zeile mit Doppelpunkt am Ende beginnt eine neue Gruppe.": "One ingredient per line. A line ending with a colon starts a new group.",
  "Was passiert": "What happens",
  "Gerät": "Appliance",
  "nicht mehr eingestellt": "no longer set up",
  "ohne Gerät": "no appliance",
  "Schritt entfernen": "Remove step",
  "+ Schritt": "+ Step",
  "Dauer Min. von – bis": "Time (min) from – to",
  "Dauer von": "Time from",
  "Dauer bis": "Time to",
  "Temperatur °C": "Temperature °C",
  "Betriebsart": "Mode",
  "Ebene": "Shelf",
  "Kerntemperatur °C": "Core temperature °C",
  "Rührelement": "Tool",
  "oder Aufsatz": "or attachment",
  "Einsatz": "Insert",
  "maschine::Stufe": "Speed",
  "Zone": "Zone",
  "Stufe": "Level",
  "Bilder": "Pictures",
  "Foto aufnehmen": "Take photo",
  "Datei wählen": "Choose file",
  "JPEG, PNG, HEIC, WebP oder PDF, bis 15 MB je Datei. Ortsangaben im Foto werden entfernt.": "JPEG, PNG, HEIC, WebP or PDF, up to 15 MB per file. Location data is removed from photos.",
  "Notizen": "Notes",
  "Notiz entfernen": "Remove note",
  "Noch keine Notizen.": "No notes yet.",
  "Neue Notiz von {person}": "New note from {person}",
  "Neue Notiz": "New note",
  "z. B. 20 % weniger Zucker reicht": "e.g. 20% less sugar is plenty",
  "Notiz hinzufügen": "Add note",
  "Art des Bildes": "Type of picture",
  " · wird entfernt": " · will be removed",
  "Behalten": "Keep",
  "Entfernen": "Remove",
  "lädt hoch": "uploading",
  "Ausblenden": "Dismiss",
  "Noch keine Bilder.": "No pictures yet.",
  "Da war nichts zum Übernehmen.": "There was nothing to add.",
  "1 Zeile übernommen. Bitte kurz prüfen.": "1 line added. Please give it a quick check.",
  "{n} Zeilen übernommen. Bitte kurz prüfen.": "{n} lines added. Please give them a quick check.",
  "Bitte warten, bis alle Bilder hochgeladen sind.": "Please wait until all pictures have been uploaded.",
  "Eine Angabe fehlt noch oder passt nicht.": "One entry is still missing or doesn't fit.",
  "{n} Angaben fehlen noch oder passen nicht.": "{n} entries are still missing or don't fit.",
  "Als Entwurf gespeichert.": "Saved as draft.",
  "Gespeichert.": "Saved.",
  "Speichern hat nicht geklappt: {fehler}": "Saving didn't work: {fehler}",
  "Änderungen verwerfen?": "Discard changes?",
  "Was du hier eingetragen hast, geht verloren.": "What you've entered here will be lost.",
  "Weiter bearbeiten": "Keep editing",
  "Verwerfen": "Discard",
  "Hochladen fehlgeschlagen ({status}).": "Upload failed ({status}).",
  "Unerwartete Antwort beim Hochladen.": "Unexpected response while uploading.",
  "{name}: größer als 15 MB.": "{name}: larger than 15 MB.",
  "{name}: kein Bild und kein PDF.": "{name}: neither a picture nor a PDF.",
  "PDF öffnen": "Open PDF",
  "Schließen": "Close",
  "„Mit KI auslesen“ macht daraus einen Entwurf zum Prüfen, oder du füllst es selbst aus.": "“Read with AI” turns it into a draft for you to check, or you can fill it in yourself.",
  "Ein KI-Assistent (z. B. Claude) arbeitet den Eingang per MCP ab, oder du füllst es selbst aus.": "An AI assistant (e.g. Claude) works through the inbox via MCP, or you can fill it in yourself.",
  "Ohne KI-Anbindung füllst du Rezepte selbst aus (Einstellungen der Integration → KI-Anbindung).": "Without an AI connection you fill in recipes yourself (integration settings → AI connection).",
  "KI liest …": "AI is reading …",
  "Entwurf fertig. Bitte prüfen.": "Draft ready. Please check it.",
  "Rezept aus Text": "Recipe from text",
  "Zutaten und Zubereitung einfügen, z. B. von einer Webseite kopiert. Die KI macht daraus einen Entwurf mit deinen Geräten.": "Paste the ingredients and method, e.g. copied from a website. The AI turns it into a draft using your appliances.",
  "Rezepttext": "Recipe text",
  "Entwurf erstellen": "Create draft",
  "Bitte etwas mehr Rezepttext einfügen.": "Please paste a bit more recipe text.",
  "Liegt im Eingang": "Now in the inbox",
  "Zum Eingang": "Go to inbox",
  "Gut so": "All good",
  "Keine Zeit zum Abtippen? Foto machen, ablegen, fertig. Es landet im Eingang.": "No time to type it up? Take a photo, add it, done. It lands in the inbox.",
  "Titel (wenn bekannt)": "Title (if known)",
  "z. B. Tante Gerdas Linzer Torte": "e.g. Aunt Gerda's Linzer torte",
  "Ablegen": "Add to inbox",
  "Ablegen hat nicht geklappt: {fehler}": "Adding to the inbox didn't work: {fehler}",
  "Schön. Magst du es bewerten? Das ist freiwillig.": "Lovely. Would you like to rate it? That's optional.",
  "1 von 5 Sternen": "1 of 5 stars",
  "{n} von 5 Sternen": "{n} of 5 stars",
  "{n} von 5": "{n} of 5",
  "Ohne Bewertung": "Without rating",
  "Eingetragen. Guten Appetit.": "Noted. Enjoy your meal.",
  "Das hat nicht geklappt: {fehler}": "That didn't work: {fehler}",
  "Alles bestätigen?": "Confirm all?",
  "Die Hinweise „unsicher“ und „ergänzt“ verschwinden. Prüf vorher kurz, ob alles stimmt.": "The “unsure” and “added” marks will disappear. Quickly check beforehand that everything is right.",
  "Bestätigen": "Confirm",
  "Bestätigt.": "Confirmed.",
  "Bestätigen hat nicht geklappt: {fehler}": "Confirming didn't work: {fehler}",
  "In den Papierkorb?": "Move to trash?",
  "„{titel}“ kommt in den Papierkorb und lässt sich dort wiederherstellen.": "“{titel}” goes to the trash and can be restored from there.",
  "Liegt im Papierkorb.": "Moved to trash.",
  "Wiederhergestellt.": "Restored.",
  "Wiederherstellen hat nicht geklappt: {fehler}": "Restoring didn't work: {fehler}",
  "Endgültig löschen?": "Delete permanently?",
  "„{titel}“ wird mit allen Bildern gelöscht. Das lässt sich nicht rückgängig machen.": "“{titel}” will be deleted with all its pictures. This cannot be undone.",
  "Gelöscht.": "Deleted.",
  "Löschen hat nicht geklappt: {fehler}": "Deleting didn't work: {fehler}",
  "Rezept": "Recipe",
  "{n} Posten auf die Liste": "Add {n} items to the list",
  "eins::{n} Posten auf die Liste": "Add 1 item to the list",
  "Liste": "List",
  "Liste: {liste}": "List: {liste}",
  "Im Rezept stehen keine Zutaten.": "The recipe has no ingredients.",
  "{n} Posten auf der Einkaufsliste": "{n} items added to the shopping list",
  "eins::{n} Posten auf der Einkaufsliste": "1 item added to the shopping list",
  "{n} Posten auf der Liste „{liste}“": "{n} items added to the list “{liste}”",
  "eins::{n} Posten auf der Liste „{liste}“": "1 item added to the list “{liste}”",
  "für {wen}": "for {wen}",
  "Drucken hat nicht geklappt: {fehler}": "Printing didn't work: {fehler}",
  "Fertig": "Done",
  "Schritt {i}": "Step {i}",
  "Schritt {i} von {n}": "Step {i} of {n}",
  "Zum Rezept": "To the recipe",
  "Los geht’s ›": "Let's go ›",
  "Fertig ✓": "Done ✓",
  "Kochmodus beenden ✕": "Exit cooking mode ✕",
  "Zurück": "Back",
  "Antippen hakt eine Zutat ab.": "Tap an ingredient to tick it off.",
  "Fertig – guten Appetit": "Done – enjoy your meal",
  "Wenn es geschmeckt hat: „Gekocht“ trägt es im Kochbuch ein.": "If you enjoyed it: “Cooked” records it in the cookbook.",
  "Zurück zum Rezept": "Back to the recipe",
  "Timer {dauer}": "Timer {dauer}",
  "Bildschirm bleibt evtl. nicht an": "The screen may not stay on",
  "Kochbuch-Timer": "Cookbook timer",
  "Zeit ist um": "Time's up",
  "OK": "OK",
  "läuft": "running",
  "angehalten": "paused",
  "Stopp": "Stop",
  "Timer läuft: {dauer}": "Timer running: {dauer}",
  "Vorlage": "Original",
  "Bild": "Picture",
};

// ------------------------------------------------------------------ Seite

class KochbuchPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._status = null;
    this._statusVersprechen = null;
    this._aktKey = null;
    this._geladenUm = 0;
    this._wartetAufVerbindung = false;
    this._sichtbar = () => this._frischPruefen();
    this._ladeNr = 0;
    this._filter = "alle";
    this._suchtext = "";
    this._formulare = {};
    this._uploadNr = 0;
    this._gerendert = false;
    this._koch = null;
    this._einkauf = null;
    this._kochAn = false;
    this._kochTaste = (e) => this._kochTasteGedrueckt(e);
    this._kochSichtbar = () => this._kochSichtbarkeit();
  }

  // ---------------- Eigenschaften von HA

  set hass(hass) {
    const erster = !this._hass;
    const warWeg = !erster && this._hass.connected === false;
    this._hass = hass;
    const sp = spracheAus(hass);
    const gewechselt = sp.sprache !== SPRACHE || sp.gebiet !== GEBIET_EN;
    SPRACHE = sp.sprache;
    GEBIET_EN = sp.gebiet;
    this.toggleAttribute("englisch", SPRACHE !== "de");
    if (!this._gerendert) this._shellZeichnen();
    else if (gewechselt && !erster) this._spracheGewechselt();
    this._kopfAktualisieren();
    if (erster) {
      this._statusLaden();
      this._routeAnwenden();
    }
    if (this._koch) this._timerAktualisieren();
    if (warWeg && hass.connected !== false && this._wartetAufVerbindung) {
      this._wartetAufVerbindung = false;
      this._routeAnwenden(true);
    }
  }

  get hass() {
    return this._hass;
  }

  set narrow(narrow) {
    this._narrow = narrow;
    if (this._gerendert) this._kopfAktualisieren();
  }

  set route(route) {
    this._route = route;
    if (this._hass) this._routeAnwenden();
  }

  set panel(panel) {
    this._panel = panel;
  }

  connectedCallback() {
    // HA hängt die Seite beim Wechsel zwischen Seiten ab und wieder an: Kochmodus-Hilfen neu anfordern.
    if (this._koch) this._kochAktiv(true);
    // Bildadressen sind 1 Stunde signiert: offene Seite regelmäßig auffrischen (Wandtablet).
    clearInterval(this._frischTakt);
    this._frischTakt = setInterval(() => this._frischPruefen(), 5 * 60 * 1000);
    document.addEventListener("visibilitychange", this._sichtbar);
    this._frischPruefen();
  }

  disconnectedCallback() {
    clearInterval(this._frischTakt);
    clearTimeout(this._wiederTimer);
    document.removeEventListener("visibilitychange", this._sichtbar);
    clearTimeout(this._suchTimer);
    clearTimeout(this._meldungTimer);
    this._kochAktiv(false);
    this._druckRahmenWeg();
  }

  // ---------------- Rahmen

  // Sprache des Frontends geändert, während die Seite offen ist: Rahmen und Ansicht neu beschriften.
  _spracheGewechselt() {
    const root = this.shadowRoot;
    const haus = root.querySelector(".kopf .haus");
    if (haus) haus.setAttribute("aria-label", t("Zur Übersicht"));
    const feld = root.querySelector(".suche input");
    if (feld) {
      feld.placeholder = t("Suchen: Titel, Zutat, Notiz …");
      feld.setAttribute("aria-label", t("Rezepte durchsuchen"));
    }
    this._ueberschriftSetzen();
    if (this._koch) {
      this._timerSchluessel = null;
      this._kochInhaltZeichnen();
      this._timerAktualisieren();
    } else if (this._form) {
      this._editorZeichnen();
    } else {
      this._routeAnwenden(true);
    }
  }

  _shellZeichnen() {
    this.shadowRoot.innerHTML = `
      <style>${STIL}</style>
      <header class="kopf">
        <span class="menue" hidden></span>
        <a class="haus" href="${BASIS}" data-weg="${BASIS}" aria-label="${esc(t("Zur Übersicht"))}">${HAUS}</a>
        <div class="kopftext"><h1>${esc(t("Kochbuch"))}</h1><small class="gruss"></small></div>
        <label class="suche" hidden><input type="search" placeholder="${esc(t("Suchen: Titel, Zutat, Notiz …"))}" aria-label="${esc(t("Rezepte durchsuchen"))}" enterkeyhint="search"></label>
      </header>
      <div class="ansicht"></div>
      <div class="schicht"></div>
      <div class="meldung" role="status" aria-live="polite" hidden></div>`;
    this._ueberschriftSetzen();
    const root = this.shadowRoot;
    root.addEventListener("click", (e) => this._klick(e));
    root.addEventListener("error", (e) => {
      if (e.target && e.target.tagName === "IMG") this._frischPruefen(true);
    }, true);
    root.addEventListener("input", (e) => this._eingabe(e));
    root.addEventListener("change", (e) => this._aenderung(e));
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this._schichtOffen) { e.stopPropagation(); this._schichtSchliessen(null); }
    });
    this._gerendert = true;
  }

  _kopfAktualisieren() {
    if (!this._gerendert || !this._hass) return;
    const root = this.shadowRoot;
    const name = this._hass.user && this._hass.user.name;
    const t = gruss(name) + (this._kopfZusatz ? ` · ${this._kopfZusatz}` : "");
    const g = root.querySelector(".gruss");
    if (g.textContent !== t) g.textContent = t;
    const platz = root.querySelector(".menue");
    if (this._narrow) {
      if (!this._menue) {
        this._menue = document.createElement("ha-menu-button");
        platz.appendChild(this._menue);
      }
      this._menue.hass = this._hass;
      this._menue.narrow = true;
      platz.hidden = false;
    } else {
      platz.hidden = true;
    }
  }

  _setzeKopfZusatz(t) {
    this._kopfZusatz = t;
    this._kopfAktualisieren();
  }

  _meldung(text) {
    const m = this.shadowRoot.querySelector(".meldung");
    m.textContent = text;
    m.hidden = false;
    clearTimeout(this._meldungTimer);
    this._meldungTimer = setTimeout(() => { m.hidden = true; }, 4000);
  }

  // ---------------- Daten

  // Wartet, bis Home Assistant wieder verbunden ist (höchstens 30 s), und schickt dann.
  // Nur Lesebefehle werden nach einer verlorenen Verbindung wiederholt; Schreibbefehle nicht,
  // weil sie schon angekommen sein können.
  async _ws(nachricht) {
    const lesen = ["recipe_kladde/status", "recipe_kladde/liste", "recipe_kladde/rezept"].includes(nachricht.type);
    for (let versuch = 1; ; versuch++) {
      await this._verbindungAbwarten();
      try {
        return await this._hass.callWS(nachricht);
      } catch (err) {
        if (!lesen || !verbindungWeg(err) || versuch >= 3) throw err;
        await warten(1000 * versuch);
      }
    }
  }

  async _verbindungAbwarten(max = 30000) {
    const ende = Date.now() + max;
    while (this._hass && this._hass.connected === false && Date.now() < ende) await warten(500);
  }

  // Ansicht neu laden, wenn ihre Bildadressen bald ablaufen (signiert für 1 Stunde).
  // Nur lesende Ansichten, nie Editor oder Kochmodus, und nicht bei offenem Dialog.
  _frischPruefen(bildFehler = false) {
    if (!this._gerendert || !this._hass || document.hidden || this._schichtOffen) return;
    if (!this._geladenUm) return;
    const alter = Date.now() - this._geladenUm;
    if (alter < (bildFehler ? 10 : 50) * 60 * 1000) return;
    const w = this._weg();
    if (!["uebersicht", "rezept", "eingang", "papierkorb"].includes(w.ansicht)) return;
    const feld = this.shadowRoot.querySelector(".suche input");
    if (feld && this.shadowRoot.activeElement === feld) return;
    this._scrollHalten = window.scrollY;
    this._routeAnwenden(true);
  }

  // Überschrift aus den Optionen der Integration (Einstellungen → Kochbuch → Konfigurieren).
  _ueberschrift() {
    return (this._status && (this._status.ueberschrift || this._status.name)) || t("Kochbuch");
  }

  _ueberschriftSetzen() {
    const h = this.shadowRoot && this.shadowRoot.querySelector(".kopftext h1");
    if (h) h.textContent = this._ueberschrift();
  }

  _statusLaden() {
    this._statusVersprechen = this._ws({ type: "recipe_kladde/status" }).then((s) => {
      this._status = s;
      this._ueberschriftSetzen();
      if (s.schrift && this._hass) handschriftLaden(this._hass);
      return s;
    }, (err) => {
      this._statusVersprechen = null;
      throw err;
    });
    this._statusVersprechen.catch(() => {});
    return this._statusVersprechen;
  }

  async _statusBereit() {
    if (this._status) return this._status;
    return this._statusVersprechen || this._statusLaden();
  }

  get _einst() {
    const e = (this._status && this._status.einstellungen) || {};
    return {
      kategorien: e.kategorien || STANDARD.kategorien,
      geraete: e.geraete || STANDARD.geraete,
      einheiten: e.einheiten || STANDARD.einheiten,
      schwierigkeiten: e.schwierigkeiten || STANDARD.schwierigkeiten,
      quellarten: e.quellarten || STANDARD.quellarten,
    };
  }

  get _darfBearbeiten() {
    return !!(this._status && this._status.darf_bearbeiten === true);
  }

  get _darfLoeschen() {
    return !!(this._status && this._status.darf_loeschen === true);
  }

  // ---------------- Wege

  _weg() {
    let p = null;
    if (this._route && typeof this._route.path === "string") {
      p = this._route.path;
      if (this._route.prefix && this._route.prefix !== BASIS && this._route.prefix.startsWith(BASIS)) {
        p = this._route.prefix.slice(BASIS.length) + p;
      }
    } else {
      p = location.pathname.startsWith(BASIS) ? location.pathname.slice(BASIS.length) : "";
    }
    return wegAus(p);
  }

  _gehe(pfad, ersetzen = false) {
    this._eigeneNav = true;
    if (ersetzen) history.replaceState(null, "", pfad);
    else history.pushState(null, "", pfad);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: ersetzen } }));
  }

  _routeAnwenden(erzwingen = false) {
    if (!this._gerendert) return;
    const w = this._weg();
    const eigene = this._eigeneNav;
    this._eigeneNav = false;
    if (!erzwingen && w.key === this._aktKey) return;
    if (w.ansicht === "editor" && w.key !== this._aktKey) this._herkunft = eigene ? this._aktKey : null;
    this._aktKey = w.key;
    this._schichtSchliessen(null);
    this._zeigen(w);
  }

  async _zeigen(w) {
    const nr = ++this._ladeNr;
    const ziel = this.shadowRoot.querySelector(".ansicht");
    this.shadowRoot.querySelector(".suche").hidden = w.ansicht !== "uebersicht";
    if (w.ansicht !== "uebersicht") this._setzeKopfZusatz("");
    if (w.ansicht !== "editor") this._form = null;
    if (w.ansicht !== "kochen") this._kochmodusVerlassen();
    this.toggleAttribute("kochmodus", w.ansicht === "kochen");
    const halten = this._scrollHalten;
    this._scrollHalten = null;
    this._geladenUm = 0;
    this._wartetAufVerbindung = false;
    clearTimeout(this._wiederTimer);
    if (halten == null) {
      ziel.innerHTML = `<div class="laden">${esc(t("Einen Moment …"))}</div>`;
      try { window.scrollTo(0, 0); } catch (e) { /* egal */ }
    }
    try {
      await this._statusBereit();
      if (nr !== this._ladeNr) return;
      if (w.ansicht === "uebersicht") await this._zeigeUebersicht(nr, ziel);
      else if (w.ansicht === "rezept") await this._zeigeRezept(w, nr, ziel);
      else if (w.ansicht === "editor") await this._zeigeEditor(w, nr, ziel);
      else if (w.ansicht === "eingang") await this._zeigeListe("eingang", nr, ziel);
      else if (w.ansicht === "papierkorb") await this._zeigeListe("papierkorb", nr, ziel);
      else if (w.ansicht === "kochen") await this._zeigeKochmodus(w, nr, ziel);
      else ziel.innerHTML = this._pfad() + `<section class="kladdenblatt frei"><h2>${esc(t("Diese Seite gibt es nicht"))}</h2>
        <p class="ruhig">${esc(t("Vielleicht ein alter Link."))} <a href="${BASIS}" data-weg="${BASIS}">${esc(t("Zur Übersicht"))}</a></p></section>`;
      if (nr !== this._ladeNr) return;
      this._geladenUm = Date.now();
      if (halten != null) try { window.scrollTo(0, halten); } catch (e) { /* egal */ }
    } catch (err) {
      if (nr !== this._ladeNr) return;
      this.toggleAttribute("kochmodus", false);
      const weg = verbindungWeg(err);
      if (weg) {
        // Sobald HA wieder verbunden ist, lädt „set hass“ neu; sonst in 5 s selbst noch einmal.
        this._wartetAufVerbindung = true;
        this._wiederTimer = setTimeout(() => {
          if (nr === this._ladeNr && this._hass && this._hass.connected !== false) this._routeAnwenden(true);
        }, 5000);
      }
      ziel.innerHTML = this._pfad() + `<section class="kladdenblatt frei"><h2>${esc(t("Das hat nicht geklappt"))}</h2>
        <div class="fehler-hinweis">${esc(fehlerText(err))}${weg ? " " + esc(t("Die Seite lädt von selbst neu, sobald die Verbindung wieder steht.")) : ""}</div>
        <div class="knoepfe"><button class="knopf leise" data-aktion="neu-laden">${esc(t("Noch einmal versuchen"))}</button></div></section>`;
    }
  }

  _pfad(text = t("‹ Übersicht"), filter = "", ziel = BASIS) {
    return `<div class="pfad"><a href="${esc(ziel)}" data-weg="${esc(ziel)}"${filter ? ` data-filter="${esc(filter)}"` : ""}>${esc(text)}</a></div>`;
  }

  // ---------------- Übersicht

  async _zeigeUebersicht(nr, ziel) {
    const antwort = await this._ws({ type: "recipe_kladde/liste", status: ["fertig", "entwurf", "eingang"] });
    if (nr !== this._ladeNr) return;
    const alle = (antwort && antwort.rezepte) || [];
    this._liste = alle;
    this._eingangZahl = alle.filter((r) => r.status === "eingang").length;
    this._rezeptZahl = alle.filter((r) => r.status === "fertig").length;
    this._setzeKopfZusatz(this._rezeptZahl === 1 ? t("1 Rezept") : t("{n} Rezepte", { n: this._rezeptZahl }));
    const feld = this.shadowRoot.querySelector(".suche input");
    if (feld.value !== this._suchtext) feld.value = this._suchtext;
    if (this._suchtext) await this._suchen(nr);
    else this._uebersichtZeichnen(ziel);
  }

  async _suchen(nr = this._ladeNr) {
    const ziel = this.shadowRoot.querySelector(".ansicht");
    const text = this._suchtext.trim();
    if (!text) {
      this._treffer = null;
      this._uebersichtZeichnen(ziel);
      return;
    }
    try {
      const antwort = await this._ws({ type: "recipe_kladde/liste", text, status: ["fertig", "entwurf"] });
      if (nr !== this._ladeNr || text !== this._suchtext.trim()) return;
      this._treffer = (antwort && antwort.rezepte) || [];
      this._suchFehler = null;
    } catch (err) {
      if (nr !== this._ladeNr) return;
      this._treffer = [];
      this._suchFehler = fehlerText(err);
    }
    this._uebersichtZeichnen(ziel);
  }

  _passtFilter(r) {
    const f = this._filter;
    if (f === "alle") return true;
    if (f.startsWith("k:")) return r.kategorie === f.slice(2);
    if (f.startsWith("g:")) return (r.geraete || []).includes(f.slice(2));
    return true;
  }

  _uebersichtZeichnen(ziel) {
    const e = this._einst;
    const geraete = e.geraete.filter((g) => g.art !== "herd").map((g) => g.name);
    if (this._filter !== "alle" && !e.kategorien.some((k) => `k:${k}` === this._filter) && !geraete.some((g) => `g:${g}` === this._filter)) {
      this._filter = "alle";
    }
    const lasche = (wert, text, geraet) =>
      `<button class="lasche${geraet ? " geraet" : ""}${this._filter === wert ? " an" : ""}" data-aktion="filter" data-wert="${esc(wert)}"
        aria-pressed="${this._filter === wert}">${esc(text)}</button>`;
    const laschen = lasche("alle", t("Alle")) + e.kategorien.map((k) => lasche(`k:${k}`, kategorieName(k))).join("")
      + `<span class="trenner"></span>` + geraete.map((g) => lasche(`g:${g}`, g, true)).join("");

    const suche = !!this._suchtext.trim() && this._treffer;
    const basis = suche ? this._treffer : (this._liste || []);
    const fertig = basis.filter((r) => r.status === "fertig" && this._passtFilter(r));
    const entwuerfe = basis.filter((r) => r.status === "entwurf" && this._passtFilter(r));
    const filterName = this._filter === "alle" ? "" : this._filter.startsWith("k:") ? kategorieName(this._filter.slice(2)) : this._filter.slice(2);
    const titel = suche ? t("Gefunden: {n}", { n: fertig.length + entwuerfe.length }) : filterName || t("Alle Rezepte");
    const knoepfe = this._darfBearbeiten
      ? `<div class="knoepfe"><a class="knopf" href="${BASIS}/neu" data-weg="${BASIS}/neu">${esc(t("+ Neues Rezept"))}</a>
         <button class="knopf leise" data-aktion="foto-ablegen">${esc(t("Nur Foto ablegen"))}</button>
         ${this._kiImHaus() ? `<button class="knopf leise" data-aktion="ki-text">${esc(t("Rezept aus Text (KI)"))}</button>` : ""}</div>` : "";
    let leer = "";
    if (!fertig.length) {
      if (suche) leer = `<p class="leer">${esc(t("Dazu steht nichts im Heft. Vielleicht ein anderes Wort?"))}</p>`;
      else if (!(this._liste || []).some((r) => r.status === "fertig")) leer = `<p class="leer">${esc(t("Noch leer. Das erste Rezept kommt über „Neues Rezept“ oder über Claude dazu."))}</p>`;
      else leer = `<p class="leer">${esc(t("In „{name}“ steht noch nichts.", { name: filterName }))}</p>`;
    }
    const ez = this._eingangZahl || 0;
    ziel.innerHTML = `
      <nav class="laschen" aria-label="${esc(t("Kategorien und Geräte"))}">${laschen}</nav>
      <section class="kladdenblatt">
        <div class="blattkopf"><h2>${esc(titel)}</h2>${knoepfe}</div>
        ${this._suchFehler && suche ? `<div class="fehler-hinweis">${esc(t("Suche fehlgeschlagen: {fehler}", { fehler: this._suchFehler }))}</div>` : ""}
        ${fertig.length ? `<div class="zettel">${fertig.map((r) => this._kachel(r)).join("")}</div>` : leer}
        ${entwuerfe.length ? `<h3>${esc(t("Entwürfe"))}</h3><div class="zettel">${entwuerfe.map((r) => this._kachel(r)).join("")}</div>` : ""}
        ${ez && !suche ? `<a class="eingang-hinweis" href="${BASIS}/eingang" data-weg="${BASIS}/eingang">
            <span class="lose"></span>${ez > 1 ? `<span class="lose"></span>` : ""}${ez > 2 ? `<span class="lose"></span>` : ""}
            <p><b>${esc(ez === 1 ? t("Eingang: 1 Foto") : t("Eingang: {n} Fotos", { n: ez }))}</b><br>${esc(this._eingangText())}</p></a>` : ""}
        <p class="fuss"><a href="${BASIS}/papierkorb" data-weg="${BASIS}/papierkorb">${esc(t("Papierkorb"))}</a></p>
      </section>`;
  }

  _kachel(r) {
    const bild = r.bild && r.bild.url_klein
      ? `<div class="bild"><img src="${esc(r.bild.url_klein)}" alt="" loading="lazy"></div>`
      : `<div class="bild ohne">${HAUS}</div>`;
    const teile = [];
    const zeit = gesamtzeit(r.zeiten);
    if (zeit) teile.push(zeit);
    if (r.portionen && (istZahl(r.portionen.menge) || r.portionen.einheit)) {
      teile.push([istZahl(r.portionen.menge) ? zahlDe(r.portionen.menge) : "", r.portionen.einheit || ""].join(" ").trim());
    }
    const offen = r.hinweise_offen > 0
      ? `<span class="punkt" title="${esc(r.hinweise_offen === 1 ? t("1 Hinweis offen") : t("{n} Hinweise offen", { n: r.hinweise_offen }))}"></span>` : "";
    const marke = r.status === "entwurf" ? `<span class="marke">${esc(statusName("entwurf"))}</span>` : "";
    const ziel = `${BASIS}/rezept/${r.id}`;
    return `<a class="kachel" href="${esc(ziel)}" data-weg="${esc(ziel)}">${bild}${marke}${offen}
      <b>${esc(r.titel || t("Ohne Titel"))}</b><small>${esc(teile.join(" · ") || " ")}</small></a>`;
  }

  // ---------------- Rezept

  async _zeigeRezept(w, nr, ziel) {
    const antwort = await this._ws({ type: "recipe_kladde/rezept", rezept_id: w.id });
    if (nr !== this._ladeNr) return;
    this._rezept = antwort.rezept;
    this._portionen = portionsBasis(this._rezept);
    // Zurück aus dem Kochmodus: die dort gewählte Portionszahl bleibt.
    const merk = this._portionenZurueck;
    this._portionenZurueck = null;
    if (merk && merk.id === w.id && this._portionen && merk.portionen > 0) this._portionen = merk.portionen;
    this._rezeptZeichnen(ziel);
  }

  _rezeptZeichnen(ziel) {
    const r = this._rezept, e = this._einst;
    const bild = bildWahl(r.bilder);
    const meta = [];
    if (r.status === "entwurf") meta.push(`<span class="entwurf-marke">${esc(statusName("entwurf"))}</span>`);
    if (r.kategorie) meta.push(`<span>${esc(kategorieName(r.kategorie))}</span>`);
    const z = r.zeiten || {};
    const zeiten = [];
    if (istZahl(z.vorbereiten_min)) zeiten.push(t("vorbereiten {zeit}", { zeit: spanne(z.vorbereiten_min) }));
    if (istZahl(z.garen_min)) zeiten.push(t("garen {zeit}", { zeit: spanne(z.garen_min, z.garen_bis_min) }));
    if (istZahl(z.ruhen_min)) zeiten.push(t("ruhen {zeit}", { zeit: spanne(z.ruhen_min) }));
    if (zeiten.length) meta.push(`<span>${esc(zeiten.join(", "))}</span>`);
    if (r.schwierigkeit) meta.push(`<span>${esc(schwierigkeitName(r.schwierigkeit))}</span>`);
    const q = r.quelle || {};
    if (q.text || q.art) meta.push(`<span>${esc(t("Quelle: {quelle}", { quelle: q.text || quellartName(q.art) }))}</span>`);
    const band = r.id % 2 === 0 ? `<div class="band"></div>` : "";
    const foto = bild
      ? `<figure class="foto" data-aktion="bild-gross" data-bild="${esc(bild.id)}" role="button" tabindex="0" aria-label="${esc(t("Bild vergrößern"))}">
           <i class="a"></i><i class="b"></i><img src="${esc(bild.url_gross)}" alt="${esc(r.titel)}"></figure>` : "";
    const schrittBilder = (r.bilder || []).filter((b) => b.art === "schritt" && b.url_klein);
    const notizen = (r.notizen || []).filter((n) => n && n.text);
    ziel.innerHTML = this._pfad(r.kategorie ? `‹ ${kategorieName(r.kategorie)}` : t("‹ Übersicht"), r.kategorie ? `k:${r.kategorie}` : "") + `
      <div class="rezept">
        <article class="heft${bild ? " mit-foto" : ""}">
          ${band}
          <h2 class="titel">${esc(r.titel || t("Ohne Titel"))}</h2>
          ${r.untertitel ? `<div class="untertitel">${esc(r.untertitel)}</div>` : ""}
          <div class="meta">${meta.join("")}</div>
          ${foto}
          <div class="spalten">
            <section class="zutaten-spalte" aria-label="${esc(t("Zutaten"))}">${this._zutatenHtml()}</section>
            <section aria-label="${esc(t("Zubereitung"))}">
              <h3>${esc(t("So geht’s"))}</h3>
              ${(r.schritte || []).map((s, i) => this._schrittHtml(s, i, e)).join("") || `<p class="ruhig">${esc(t("Noch keine Schritte."))}</p>`}
              ${notizen.length ? `<div class="notizen">${notizen.map((n) => this._notizHtml(n)).join("")}</div>` : ""}
            </section>
          </div>
          ${schrittBilder.length ? `<div class="weitere">${schrittBilder.map((b) =>
            `<button data-aktion="bild-gross" data-bild="${esc(b.id)}" aria-label="${esc(t("Bild vergrößern"))}"><img src="${esc(b.url_klein)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
        </article>
        <aside class="seite">${this._seitenkastenHtml()}</aside>
      </div>`;
  }

  _zutatenHtml() {
    const r = this._rezept;
    const p = r.portionen || {};
    const basis = istZahl(p.menge) && p.menge > 0 ? p.menge : null;
    const faktor = basis && this._portionen ? this._portionen / basis : 1;
    let kopf = "";
    if (basis) {
      const schritt = basis < 1 || this._portionen < 1 ? 0.5 : 1;
      kopf = `<div class="portionen">
        <button data-aktion="portion" data-wert="${-schritt}" aria-label="${esc(t("Weniger"))}" ${this._portionen - schritt <= 0 ? "disabled" : ""}>−</button>
        <b>${esc(zahlDe(this._portionen))}</b> ${esc(p.einheit || "")}
        <button data-aktion="portion" data-wert="${schritt}" aria-label="${esc(t("Mehr"))}">+</button>
        ${faktor !== 1 ? `<button class="zurueck" data-aktion="portion-zurueck">${esc(t("wie im Rezept"))}</button>` : ""}</div>`;
    } else if (p.einheit) {
      kopf = `<div class="portionen">${esc(p.einheit)}</div>`;
    }
    let html = kopf, gruppe;
    for (const z of r.zutaten || []) {
      if ((z.gruppe || "") !== gruppe) {
        gruppe = z.gruppe || "";
        if (gruppe) html += `<h4>${esc(gruppe)}</h4>`;
      }
      const h = z.hinweis && z.hinweis.art ? z.hinweis : null;
      const unsicher = h && h.art === "unsicher";
      const schild = h ? `<span class="schild${h.art === "ergänzt" ? " ergaenzt" : ""}">${esc(hinweisName(h.art))}</span>` : "";
      html += `<div class="zutat${unsicher ? " ist-unsicher" : ""}"${h && h.text ? ` title="${esc(h.text)}"` : ""}>
        <span class="m">${esc(zutatMenge(z, faktor))}</span>
        <span class="n">${esc(z.name)}${z.notiz ? `<span class="nz">, ${esc(z.notiz)}</span>` : ""}${schild}</span></div>`;
      if (h && h.text) html += `<div class="hinweistext" title="${esc(h.text)}">${esc(h.text)}</div>`;
    }
    if (!(r.zutaten || []).length) html += `<p class="ruhig">${esc(t("Noch keine Zutaten."))}</p>`;
    return `<h3>${esc(t("Zutaten"))}</h3>${html}`;
  }

  _schrittHtml(s, i, e) {
    const h = s.hinweis && s.hinweis.art ? s.hinweis : null;
    let stempel = "";
    if (s.geraet && s.geraet.name) {
      const d = stempelDaten(s.geraet, e);
      stempel = ` <span class="stempel${h && h.art === "ergänzt" ? " ergaenzt" : ""}">${d.teile.map(esc).join(" · ")}${d.fehlt ? ` · <span class="fehlt">${esc(d.fehlt)}</span>` : ""}</span>`;
    }
    const unsicher = h && h.art === "unsicher";
    const schild = h && (unsicher || !stempel) ? `<span class="schild${h.art === "ergänzt" ? " ergaenzt" : ""}">${esc(hinweisName(h.art))}</span>` : "";
    return `<p class="schritt"${h && h.text ? ` title="${esc(h.text)}"` : ""}><span class="nr">${esc(s.nr || i + 1)}.</span>`
      + `<span class="${unsicher ? "unsicher" : ""}">${esc(s.text)}</span>${stempel}${schild}`
      + `${h && h.text ? `<span class="hinweistext" style="display:block">${esc(h.text)}</span>` : ""}</p>`;
  }

  // Notizen der in den Optionen genannten Personen in der Haupt-Handschrift, die anderer in der zweiten.
  _haupthand(person) {
    const namen = (this._status && this._status.handschrift) || [];
    if (!namen.length) return true;
    const p = String(person || "").trim().toLocaleLowerCase("de");
    return namen.some((n) => {
      const m = String(n).trim().toLocaleLowerCase("de");
      return m && (p === m || p.startsWith(m + " ") || p.startsWith(m + ","));
    });
  }

  _notizHtml(n) {
    const haupt = this._haupthand(n.person);
    const wer = [n.person, datum(n.datum)].filter(Boolean).join(", ");
    return `<div class="notiz${haupt ? "" : " andere"}">${esc(n.text)}${wer ? `<small>${esc(wer)}</small>` : ""}</div>`;
  }

  _seitenkastenHtml() {
    const r = this._rezept;
    const zeile = (a, b, klasse = "") => `<div class="zeile ${klasse}"><span>${esc(a)}</span><span>${b}</span></div>`;
    const erfasst = [r.erstellt_von || (r.herkunft === "claude" ? "Claude" : ""), datum(r.erstellt_am)].filter(Boolean).join(", ");
    const q = r.quelle || {};
    const url = sichereUrl(q.url);
    let quelle = esc([quellartName(q.art), q.text].filter(Boolean).join(": ") || "–");
    if (url) quelle += `<br><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(t("Seite öffnen"))}</a>`;
    const g = r.gekocht || {};
    const gekocht = g.anzahl
      ? `${esc(g.anzahl)}× · ${esc(t("zuletzt {datum}", { datum: datum(g.zuletzt) }))}${g.zuletzt_von ? ` (${esc(g.zuletzt_von)})` : ""}` : esc(t("noch nie"));
    const originale = (r.bilder || []).filter((b) => b.art === "original");
    const darf = this._darfBearbeiten;
    let html = `<h2>${esc(t("Zum Rezept", null, "kasten"))}</h2>`;
    if (erfasst) html += zeile(t("Erfasst"), esc(erfasst));
    if (r.geaendert_am && r.geaendert_am !== r.erstellt_am) {
      html += zeile(t("Geändert"), esc([r.geaendert_von, datum(r.geaendert_am)].filter(Boolean).join(", ")));
    }
    html += zeile(t("Quelle"), quelle);
    html += `<div class="zeile gekocht-zeile"><span>${esc(t("Gekocht"))}</span><span>${gekocht}</span></div>`;
    if (r.hinweise_offen > 0) html += zeile(t("Zu prüfen"), esc(r.hinweise_offen === 1 ? t("1 Hinweis") : t("{n} Hinweise", { n: r.hinweise_offen })), "hinweise");
    html += `<div class="knoepfe">
      <button class="knopf" data-aktion="gekocht">${esc(t("Gekocht"))}</button>
      <button class="knopf gruen" data-aktion="kochmodus">${esc(t("Kochmodus"))}</button>
      <button class="knopf leise" data-aktion="einkaufsliste">${esc(t("Auf die Einkaufsliste"))}</button>
      <button class="knopf leise" data-aktion="drucken">${esc(t("Drucken"))}</button>
      ${darf ? `<a class="knopf leise" href="${BASIS}/bearbeiten/${r.id}" data-weg="${BASIS}/bearbeiten/${r.id}">${esc(t("Bearbeiten"))}</a>` : ""}
      ${darf && r.hinweise_offen > 0 ? `<button class="knopf leise" data-aktion="bestaetigen">${esc(t("Alles bestätigen"))}</button>` : ""}
      ${originale.length ? `<button class="knopf leise" data-aktion="originale">${esc(t("Original ansehen"))}</button>` : ""}
      ${darf ? `<button class="knopf warn" data-aktion="papierkorb" data-id="${esc(r.id)}" data-titel="${esc(r.titel)}">${esc(t("In den Papierkorb"))}</button>` : ""}
    </div>`;
    return html;
  }

  // ---------------- Eingang, Papierkorb

  async _zeigeListe(art, nr, ziel) {
    const antwort = await this._ws({ type: "recipe_kladde/liste", status: [art] });
    if (nr !== this._ladeNr) return;
    const liste = (antwort && antwort.rezepte) || [];
    const darf = this._darfBearbeiten;
    let kopf, leer, posten;
    if (art === "eingang") {
      kopf = `<div class="blattkopf"><h2>${esc(statusName("eingang"))}</h2>${darf ? `<div class="knoepfe"><button class="knopf leise" data-aktion="foto-ablegen">${esc(t("Nur Foto ablegen"))}</button></div>` : ""}</div>
        <p class="ruhig">${esc(this._eingangText())}</p>`;
      leer = `<p class="leer">${esc(t("Der Eingang ist leer."))}</p>`;
      posten = (r) => `<div class="posten">
        <div class="vorschau">${r.bild && r.bild.url_klein ? `<img src="${esc(r.bild.url_klein)}" alt="" loading="lazy">` : esc(t("Foto"))}</div>
        <div class="text"><b>${esc(r.titel || t("Ohne Titel"))}</b>
          <small>${esc([datum(r.geaendert_am), HERKUNFT[r.herkunft] ? t(HERKUNFT[r.herkunft]) : ""].filter(Boolean).join(" · "))}</small></div>
        ${darf ? `<div class="knoepfe">${this._kiImHaus() ? `<button class="knopf gruen" data-aktion="ki-auslesen" data-id="${esc(r.id)}">${esc(t("Mit KI auslesen"))}</button>` : ""}
          <a class="knopf" href="${BASIS}/bearbeiten/${r.id}" data-weg="${BASIS}/bearbeiten/${r.id}">${esc(t("Ausfüllen"))}</a>
          <button class="knopf warn" data-aktion="papierkorb" data-id="${esc(r.id)}" data-titel="${esc(r.titel || t("Ohne Titel"))}">${esc(t("In den Papierkorb"))}</button></div>` : ""}
      </div>`;
    } else {
      kopf = `<div class="blattkopf"><h2>${esc(statusName("papierkorb"))}</h2></div>
        <p class="ruhig">${esc(t("Hier liegt, was aussortiert wurde. Es lässt sich wiederherstellen."))}</p>`;
      leer = `<p class="leer">${esc(t("Der Papierkorb ist leer."))}</p>`;
      posten = (r) => `<div class="posten">
        <div class="vorschau">${r.bild && r.bild.url_klein ? `<img src="${esc(r.bild.url_klein)}" alt="" loading="lazy">` : HAUS}</div>
        <div class="text"><b>${esc(r.titel || t("Ohne Titel"))}</b><small>${r.geaendert_am ? esc(t("weggelegt am {datum}", { datum: datum(r.geaendert_am) })) : ""}</small></div>
        <div class="knoepfe">
          ${darf ? `<button class="knopf leise" data-aktion="wiederherstellen" data-id="${esc(r.id)}">${esc(t("Wiederherstellen"))}</button>` : ""}
          ${this._darfLoeschen ? `<button class="knopf warn" data-aktion="loeschen" data-id="${esc(r.id)}" data-titel="${esc(r.titel || t("Ohne Titel"))}">${esc(t("Endgültig löschen"))}</button>` : ""}
        </div></div>`;
    }
    ziel.innerHTML = this._pfad() + `<section class="kladdenblatt frei">${kopf}
      <div class="listen-fehler"></div>
      ${liste.length ? `<div class="liste" style="margin-top:14px">${liste.map(posten).join("")}</div>` : leer}</section>`;
  }

  // ---------------- Editor

  async _zeigeEditor(w, nr, ziel) {
    if (!this._darfBearbeiten) {
      ziel.innerHTML = this._pfad() + `<section class="kladdenblatt frei"><h2>${esc(t("Nur lesen"))}</h2>
        <p class="ruhig">${esc(t("Mit diesem Zugang lassen sich Rezepte ansehen, aber nicht anlegen oder ändern."))}</p></section>`;
      return;
    }
    let f = this._formulare[w.key];
    if (!f) {
      let rezept = null;
      if (w.id != null) {
        const antwort = await this._ws({ type: "recipe_kladde/rezept", rezept_id: w.id });
        if (nr !== this._ladeNr) return;
        rezept = antwort.rezept;
      }
      f = zuFormular(rezept);
      f.key = w.key;
      f.id = w.id;
      this._formulare[w.key] = f;
    }
    this._form = f;
    this._editorZeichnen();
  }

  _editorZeichnen() {
    const f = this._form;
    const ziel = this.shadowRoot.querySelector(".ansicht");
    const fehlerSchritte = new Set(Object.keys(f.fehler).map(schrittVonFehler));
    const originale = f.bilder.filter((b) => b.art === "original");
    const vorlage = f.status === "eingang" && originale.length
      ? `<div class="vorlage"><p>${esc(t("Vorlage zum Abtippen. Antippen vergrößert."))}</p><div class="bilder">${originale.map((b) => this._bildLink(b, 180)).join("")}</div></div>` : "";
    const titel = f.id == null ? t("Neues Rezept") : f.status === "eingang" ? t("Rezept ausfüllen") : t("Rezept bearbeiten");
    const zurueck = f.id == null ? [t("‹ Übersicht"), BASIS] : f.status === "eingang" ? [t("‹ Eingang"), `${BASIS}/eingang`] : [t("‹ Zum Rezept"), `${BASIS}/rezept/${f.id}`];
    ziel.innerHTML = this._pfad(zurueck[0], "", zurueck[1]) + vorlage + `
      <div class="dialog">
        <nav class="fortschritt" aria-label="${esc(t("Schritte"))}">${SCHRITTNAMEN.map((n, i) =>
          `<button data-aktion="schritt" data-wert="${i + 1}" class="${f.schritt === i + 1 ? "an" : ""}${fehlerSchritte.has(i + 1) ? " fehlerhaft" : ""}"
            aria-current="${f.schritt === i + 1 ? "step" : "false"}"><span>${i + 1}</span>${esc(t(n))}</button>`).join("")}</nav>
        <section class="formblatt">
          <h2>${esc(titel)} · ${esc(t(SCHRITTNAMEN[f.schritt - 1]))}</h2>
          <div class="form-meldung">${f.meldung ? `<div class="fehler-hinweis">${esc(f.meldung)}</div>` : ""}</div>
          <div class="schrittinhalt">${this._editorSchrittHtml()}</div>
        </section>
        <div class="leiste-unten">
          <div class="links">
            <button class="knopf leise" data-aktion="zurueck-schritt" ${f.schritt === 1 ? "disabled" : ""}>${esc(t("‹ Zurück"))}</button>
            <button class="knopf leise" data-aktion="weiter-schritt" ${f.schritt === 4 ? "disabled" : ""}>${esc(t("Weiter ›"))}</button>
          </div>
          <button class="knopf warn" data-aktion="abbrechen">${esc(t("Abbrechen"))}</button>
          <button class="knopf leise" data-aktion="speichern" data-wert="entwurf">${t("<span class=\"lang\">Als </span>Entwurf<span class=\"lang\"> speichern</span>")}</button>
          <button class="knopf gruen" data-aktion="speichern" data-wert="fertig">${esc(t("Speichern"))}</button>
        </div>
      </div>
      <datalist id="einheiten">${this._einst.einheiten.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`;
  }

  _bildLink(b, hoehe) {
    if (b.typ === "application/pdf" || !b.url_klein) {
      return b.url_gross ? `<a class="pdf" href="${esc(b.url_gross)}" target="_blank" rel="noopener noreferrer">PDF</a>` : `<span class="pdf">PDF</span>`;
    }
    return `<button data-aktion="bild-gross" data-bild="${esc(b.id)}" aria-label="${esc(t("Bild vergrößern"))}"><img src="${esc(b.url_klein)}" alt="" style="height:${hoehe}px"></button>`;
  }

  _fe(pfad) {
    const t = this._form.fehler[pfad];
    return t ? `<div class="feldfehler">${esc(t)}</div>` : "";
  }

  _fk(pfad) {
    return this._form.fehler[pfad] ? " fehlerhaft" : "";
  }

  _eingabeFeld(pfad, wert, opts = {}) {
    const typ = opts.zahl ? `type="text" inputmode="decimal"` : `type="${opts.typ || "text"}"`;
    return `<input ${typ} data-f="${esc(pfad)}" value="${esc(wert)}"${opts.platz ? ` placeholder="${esc(opts.platz)}"` : ""}${opts.liste ? ` list="${opts.liste}"` : ""}${opts.label ? ` aria-label="${esc(opts.label)}"` : ""} class="${this._fk(pfad).trim()}">`;
  }

  _auswahl(pfad, wert, optionen, opts = {}) {
    const werte = optionen.slice();
    if (wert && !werte.includes(wert)) werte.push(wert);
    return `<select data-f="${esc(pfad)}" class="${this._fk(pfad).trim()}"${opts.label ? ` aria-label="${esc(opts.label)}"` : ""}>
      <option value="">${esc(opts.leer || "–")}</option>
      ${werte.map((o) => `<option value="${esc(o)}"${o === wert ? " selected" : ""}>${esc(opts.anzeige ? opts.anzeige(o) : o)}</option>`).join("")}</select>`;
  }

  _editorSchrittHtml() {
    const s = this._form.schritt;
    if (s === 1) return this._grunddatenHtml();
    if (s === 2) return this._zutatenFormHtml();
    if (s === 3) return this._schritteFormHtml();
    return this._bilderFormHtml();
  }

  _grunddatenHtml() {
    const f = this._form, e = this._einst;
    const feld = (name, inhalt, pfad, breit, pflicht) =>
      `<label class="feld${breit ? " breit" : ""}${pfad ? this._fk(pfad) : ""}"><span>${esc(name)}${pflicht ? " <em>*</em>" : ""}</span>${inhalt}${pfad ? this._fe(pfad) : ""}</label>`;
    // Entfernte Geräte, die noch im Rezept stehen, bleiben als Haken sichtbar, damit man sie abwählen kann.
    const eingestellt = e.geraete.map((g) => g.name);
    const entfernt = f.geraete.filter((n) => !eingestellt.includes(n));
    const geraete = eingestellt.map((n) => `<label class="haken"><input type="checkbox" data-geraet="${esc(n)}"${f.geraete.includes(n) ? " checked" : ""}> ${esc(n)}</label>`)
      .concat(entfernt.map((n) => `<label class="haken entfernt"><input type="checkbox" data-geraet="${esc(n)}" checked> ${esc(n)} <small>(${esc(t("nicht mehr eingestellt"))})</small></label>`))
      .join("");
    return `
      <div class="raster">
        ${feld(t("Titel"), this._eingabeFeld("titel", f.titel, { platz: t("z. B. Omas Apfelkuchen") }), "titel", true, true)}
        ${feld(t("Untertitel"), this._eingabeFeld("untertitel", f.untertitel, { platz: t("z. B. mit Streuseln") }), null, true)}
        ${feld(t("Kategorie"), this._auswahl("kategorie", f.kategorie, e.kategorien, { leer: t("– bitte wählen –"), anzeige: kategorieName }))}
        ${feld(t("Schwierigkeit"), this._auswahl("schwierigkeit", f.schwierigkeit, e.schwierigkeiten, { anzeige: schwierigkeitName }))}
        <div class="feld portionen-feld${this._fk("portionen_menge")}"><span>${esc(t("Portionen"))}</span>
          <div class="paar">${this._eingabeFeld("portionen_menge", f.portionen_menge, { zahl: true, platz: "4", label: t("Anzahl") })}
            ${this._eingabeFeld("portionen_einheit", f.portionen_einheit, { platz: t("Personen, Springform Ø 26 cm …"), label: t("Einheit") })}</div>
          ${this._fe("portionen_menge")}</div>
      </div>
      <h3>${esc(t("Zeiten in Minuten"))}</h3>
      <div class="raster">
        ${feld(t("Vorbereiten"), this._eingabeFeld("vorbereiten", f.vorbereiten, { zahl: true }), "vorbereiten")}
        <div class="feld${this._fk("garen")}${this._fk("garen_bis")}"><span>${esc(t("Garen von – bis"))}</span>
          <div class="paar">${this._eingabeFeld("garen", f.garen, { zahl: true, label: t("Garen von") })}<span class="bis">–</span>
            ${this._eingabeFeld("garen_bis", f.garen_bis, { zahl: true, label: t("Garen bis") })}</div>${this._fe("garen")}${this._fe("garen_bis")}</div>
        ${feld(t("Ruhen"), this._eingabeFeld("ruhen", f.ruhen, { zahl: true }), "ruhen")}
      </div>
      <h3>${esc(t("Geräte"))}</h3>
      <div class="gruppe-haken">${geraete}</div>
      <p class="ruhig" style="margin:6px 0 0;font-size:.82rem">${esc(t("Geräte aus den Schritten kommen beim Speichern von selbst dazu."))}</p>
      <h3>${esc(t("Quelle"))}</h3>
      <div class="raster">
        ${feld(t("Art"), this._auswahl("quelle_art", f.quelle_art, e.quellarten, { anzeige: quellartName }))}
        ${feld(t("Text"), this._eingabeFeld("quelle_text", f.quelle_text, { platz: t("z. B. Omas Kochbuch, S. 34") }))}
        ${feld(t("Adresse (Webseite)"), this._eingabeFeld("quelle_url", f.quelle_url, { typ: "url", platz: "https://…" }), "quelle_url")}
      </div>`;
  }

  _zutatenFormHtml() {
    const f = this._form;
    const n = f.zutaten.length;
    const zeilen = f.zutaten.map((z, i) => {
      const p = `zutaten.${i}`;
      const fehler = ["menge", "menge_bis", "name"].map((k) => this._fe(`${p}.${k}`)).join("");
      const hat = ["menge", "menge_bis", "name"].some((k) => f.fehler[`${p}.${k}`]);
      return `<div class="zzeile${hat ? " zeile-fehler" : ""}">
        <div class="z-feld z-gruppe" data-name="${esc(t("Gruppe"))}">${this._eingabeFeld(`${p}.gruppe`, z.gruppe, { platz: t("Gruppe"), label: t("Gruppe") })}</div>
        <div class="z-feld" data-name="${esc(t("Menge"))}">${this._eingabeFeld(`${p}.menge`, z.menge, { zahl: true, platz: "200", label: t("Menge") })}</div>
        <div class="z-feld" data-name="${esc(t("bis"))}">${this._eingabeFeld(`${p}.menge_bis`, z.menge_bis, { zahl: true, platz: t("bis"), label: t("Menge bis") })}</div>
        <div class="z-feld" data-name="${esc(t("Einheit"))}">${this._eingabeFeld(`${p}.einheit`, z.einheit, { liste: "einheiten", platz: "g", label: t("Einheit") })}</div>
        <div class="z-feld z-name" data-name="${esc(t("Zutat"))}">${this._eingabeFeld(`${p}.name`, z.name, { platz: t("Mehl"), label: t("Zutat") })}</div>
        <div class="z-feld z-notiz" data-name="${esc(t("Notiz"))}">${this._eingabeFeld(`${p}.notiz`, z.notiz, { platz: t("z. B. zimmerwarm"), label: t("Notiz") })}</div>
        <div class="zeilenknoepfe">
          <button class="mini" data-aktion="zutat-hoch" data-i="${i}" aria-label="${esc(t("Nach oben"))}" ${i === 0 ? "disabled" : ""}>↑</button>
          <button class="mini" data-aktion="zutat-runter" data-i="${i}" aria-label="${esc(t("Nach unten"))}" ${i === n - 1 ? "disabled" : ""}>↓</button>
          <button class="mini weg" data-aktion="zutat-weg" data-i="${i}" aria-label="${esc(t("Zeile entfernen"))}">✕</button>
        </div>
        ${z.hinweis && z.hinweis.art ? `<div class="zhinweis">${esc(hinweisName(z.hinweis.art))}${z.hinweis.text ? `: ${esc(z.hinweis.text)}` : ""}</div>` : ""}
        ${fehler ? `<div class="zhinweis">${fehler}</div>` : ""}
      </div>`;
    }).join("");
    return `
      <div class="zkopf"><span>${esc(t("Gruppe"))}</span><span>${esc(t("Menge"))}</span><span>${esc(t("bis"))}</span><span>${esc(t("Einheit"))}</span><span>${esc(t("Zutat"))}</span><span>${esc(t("Notiz"))}</span><span></span></div>
      <div class="zeilen">${zeilen}</div>
      <div class="knoepfe" style="margin-top:10px"><button class="knopf leise" data-aktion="zutat-neu">${esc(t("+ Zeile"))}</button></div>
      <details class="einfuegen"${f.einfuegenOffen ? " open" : ""}>
        <summary>${esc(t("Zutaten als Text einfügen"))}</summary>
        <textarea data-f="einfuegeText" placeholder="${t("Für den Teig:&#10;200 g Mehl&#10;½–1 TL Zimt&#10;2 Eier (M)")}">${esc(f.einfuegeText)}</textarea>
        <div class="knoepfe"><button class="knopf leise" data-aktion="einfuegen">${esc(t("Zerlegen und übernehmen"))}</button>
          <span class="ruhig" style="font-size:.82rem">${esc(t("Eine Zutat pro Zeile. Eine Zeile mit Doppelpunkt am Ende beginnt eine neue Gruppe."))}</span></div>
        <div class="einfuegen-meldung ruhig"></div>
      </details>`;
  }

  _schritteFormHtml() {
    const f = this._form, e = this._einst;
    const n = f.schritte.length;
    const namen = e.geraete.map((g) => g.name);
    const zeilen = f.schritte.map((s, i) => {
      const p = `schritte.${i}`;
      const hat = Object.keys(f.fehler).some((k) => k.startsWith(`${p}.`));
      return `<div class="szeile${hat ? " zeile-fehler" : ""}">
        <div class="nr">${i + 1}.</div>
        <div class="inhalt">
          <label class="feld${this._fk(`${p}.text`)}"><span>${esc(t("Was passiert"))}</span>
            <textarea data-f="${p}.text" rows="${Math.min(6, Math.max(2, Math.ceil(s.text.length / 70)))}">${esc(s.text)}</textarea>${this._fe(`${p}.text`)}</label>
          <label class="feld" style="max-width:280px"><span>${esc(t("Gerät"))}</span>${this._auswahl(`${p}.geraet`, s.geraet,
            s.geraet && !namen.includes(s.geraet) ? [...namen, s.geraet] : namen,
            { leer: t("ohne Gerät"), anzeige: (n) => (namen.includes(n) ? n : `${n} (${t("nicht mehr eingestellt")})`) })}</label>
          ${s.geraet ? this._geraetFelderHtml(s, p) : ""}
          ${s.hinweis && s.hinweis.art ? `<div class="zhinweis">${esc(hinweisName(s.hinweis.art))}${s.hinweis.text ? `: ${esc(s.hinweis.text)}` : ""}</div>` : ""}
        </div>
        <div class="zeilenknoepfe">
          <button class="mini" data-aktion="schritt-hoch" data-i="${i}" aria-label="${esc(t("Nach oben"))}" ${i === 0 ? "disabled" : ""}>↑</button>
          <button class="mini" data-aktion="schritt-runter" data-i="${i}" aria-label="${esc(t("Nach unten"))}" ${i === n - 1 ? "disabled" : ""}>↓</button>
          <button class="mini weg" data-aktion="schritt-weg" data-i="${i}" aria-label="${esc(t("Schritt entfernen"))}">✕</button>
        </div>
      </div>`;
    }).join("");
    return `<div class="zeilen">${zeilen}</div>
      <div class="knoepfe" style="margin-top:10px"><button class="knopf leise" data-aktion="schritt-neu">${esc(t("+ Schritt"))}</button></div>`;
  }

  _geraetFelderHtml(s, p) {
    const e = this._einst;
    const def = e.geraete.find((g) => g.name === s.geraet) || {};
    const art = geraetArt(e, s.geraet, s);
    const feld = (name, inhalt, pfad, pflicht) =>
      `<label class="feld${pfad ? this._fk(pfad) : ""}"><span>${esc(name)}${pflicht ? " <em>*</em>" : ""}</span>${inhalt}${pfad ? this._fe(pfad) : ""}</label>`;
    const dauerFeld = `<div class="feld${this._fk(`${p}.dauer`)}${this._fk(`${p}.dauer_bis`)}"><span>${esc(t("Dauer Min. von – bis"))}</span>
      <div class="paar">${this._eingabeFeld(`${p}.dauer`, s.dauer, { zahl: true, label: t("Dauer von") })}<span class="bis">–</span>
      ${this._eingabeFeld(`${p}.dauer_bis`, s.dauer_bis, { zahl: true, label: t("Dauer bis") })}</div>${this._fe(`${p}.dauer`)}${this._fe(`${p}.dauer_bis`)}</div>`;
    const temp = feld(t("Temperatur °C"), this._eingabeFeld(`${p}.temperatur`, s.temperatur, { zahl: true }), `${p}.temperatur`);
    let html;
    if (art === "ofen" || art === "dampf") {
      const ebenen = def.ebenen ? Array.from({ length: def.ebenen }, (_, i) => String(i + 1)) : null;
      const tHinweis = temperaturHinweis(e, s);
      html = feld(t("Betriebsart"), this._auswahl(`${p}.betriebsart`, s.betriebsart, def.betriebsarten || [], { leer: t("– bitte wählen –") }), `${p}.betriebsart`, true)
        + `<label class="feld${this._fk(`${p}.temperatur`)}"><span>${esc(t("Temperatur °C"))}</span>${this._eingabeFeld(`${p}.temperatur`, s.temperatur, { zahl: true })}
          ${this._fe(`${p}.temperatur`)}<div class="feldfehler temp-hinweis" data-temp="${p}">${esc(tHinweis)}</div></label>`
        + (ebenen ? feld(t("Ebene"), this._auswahl(`${p}.ebene`, s.ebene, ebenen), `${p}.ebene`) : "")
        + `<label class="haken"><input type="checkbox" data-f="${p}.vorheizen"${s.vorheizen ? " checked" : ""}> ${esc(t("vorheizen"))}</label>`
        + dauerFeld
        + feld(t("Kerntemperatur °C"), this._eingabeFeld(`${p}.kern`, s.kern, { zahl: true }), `${p}.kern`);
    } else if (art === "kuechenmaschine") {
      const aufsaetze = def.aufsaetze || [];
      const aufsatz = aufsaetze.find((a) => a.name === s.aufsatz);
      const einsaetze = (aufsatz && aufsatz.einsaetze) || [];
      html = feld(t("Rührelement"), this._auswahl(`${p}.ruehrelement`, s.ruehrelement, def.ruehrelemente || []), `${p}.ruehrelement`, true)
        + feld(t("oder Aufsatz"), this._auswahl(`${p}.aufsatz`, s.aufsatz, aufsaetze.map((a) => a.name)))
        + (s.aufsatz && (einsaetze.length || s.einsatz) ? feld(t("Einsatz"), this._auswahl(`${p}.einsatz`, s.einsatz, einsaetze)) : "")
        + feld(t("Stufe", null, "maschine"), this._auswahl(`${p}.stufe`, s.stufe, def.stufen || []))
        + temp + dauerFeld;
    } else if (art === "kochfeld") {
      // Kochfeld: Zone und Stufe aus der Gerätevorlage (z. B. BORA Tepan: Stufe 1–9 = 150–230 °C).
      html = (def.zonen && def.zonen.length ? feld(t("Zone"), this._auswahl(`${p}.zone`, s.zone, def.zonen)) : "")
        + feld(t("Stufe"), def.stufen && def.stufen.length ? this._auswahl(`${p}.stufe`, s.stufe, def.stufen) : this._eingabeFeld(`${p}.stufe`, s.stufe))
        + temp + dauerFeld;
    } else {
      html = feld(t("Stufe"), this._eingabeFeld(`${p}.stufe`, s.stufe)) + temp + dauerFeld;
    }
    return `<div class="geraetfelder">${html}</div>`;
  }

  _bilderFormHtml() {
    const f = this._form;
    const person = (this._hass.user && this._hass.user.name) || "";
    return `
      <h3 style="margin-top:0">${esc(t("Bilder"))}</h3>
      <div class="bildliste">${this._bilderListeHtml()}</div>
      <div class="datei-knoepfe">
        <label class="knopf"><input type="file" accept="image/*,application/pdf" capture="environment" data-datei="editor">${esc(t("Foto aufnehmen"))}</label>
        <label class="knopf leise"><input type="file" accept="image/*,application/pdf" multiple data-datei="editor">${esc(t("Datei wählen"))}</label>
      </div>
      <p class="ruhig" style="font-size:.82rem;margin:0">${esc(t("JPEG, PNG, HEIC, WebP oder PDF, bis 15 MB je Datei. Ortsangaben im Foto werden entfernt."))}</p>
      <h3>${esc(t("Notizen"))}</h3>
      <div class="notizliste">${f.notizen.map((n, i) => `<div class="notizzeile${this._haupthand(n.person) ? "" : " andere"}">
        <div>${esc(n.text)}</div><small>${esc([n.person, datum(n.datum)].filter(Boolean).join(", "))}</small>
        <button class="mini weg" data-aktion="notiz-weg" data-i="${i}" aria-label="${esc(t("Notiz entfernen"))}">✕</button></div>`).join("")
        || `<p class="ruhig" style="margin:0">${esc(t("Noch keine Notizen."))}</p>`}</div>
      <label class="feld breit" style="margin-top:12px"><span>${esc(person ? t("Neue Notiz von {person}", { person }) : t("Neue Notiz"))}</span>
        <textarea data-f="neueNotiz" rows="2" placeholder="${esc(t("z. B. 20 % weniger Zucker reicht"))}">${esc(f.neueNotiz)}</textarea></label>
      <div class="knoepfe" style="margin-top:8px"><button class="knopf leise" data-aktion="notiz-neu">${esc(t("Notiz hinzufügen"))}</button></div>`;
  }

  _bilderListeHtml() {
    const f = this._form;
    const arten = (wert, i) => `<select data-neu-art="${i}" aria-label="${esc(t("Art des Bildes"))}">${BILDARTEN.map(([k]) =>
      `<option value="${k}"${k === wert ? " selected" : ""}>${esc(bildartName(k))}</option>`).join("")}</select>`;
    const artName = bildartName;
    const vorhanden = f.bilder.map((b) => {
      const weg = f.entfernen.includes(b.id);
      const vorschau = b.url_klein ? `<img src="${esc(b.url_klein)}" alt="" loading="lazy">` : "PDF";
      return `<div class="bildkarte${weg ? " weg" : ""}"><div class="vorschau">${vorschau}</div>
        <div class="zustand">${esc(artName(b.art))}${weg ? esc(t(" · wird entfernt")) : ""}</div>
        <button class="knopf klein ${weg ? "leise" : "warn"}" data-aktion="bild-entfernen" data-id="${esc(b.id)}">${esc(weg ? t("Behalten") : t("Entfernen"))}</button></div>`;
    });
    const neu = f.neu.map((b, i) => {
      const vorschau = b.url_klein ? `<img src="${esc(b.url_klein)}" alt="">` : esc(b.pdf ? "PDF" : b.zustand === "fehler" ? "–" : "…");
      const zustand = b.zustand === "laedt" ? `<div class="zustand laedt">${esc(t("lädt hoch"))}</div>`
        : b.zustand === "fehler" ? `<div class="zustand fehler">${esc(b.fehler)}</div>`
        : `<div class="zustand">${esc(b.name)}</div>`;
      return `<div class="bildkarte"><div class="vorschau">${vorschau}</div>${zustand}
        ${b.zustand === "fertig" ? arten(b.art, i) : ""}
        <button class="knopf klein warn" data-aktion="neu-weg" data-i="${i}">${esc(b.zustand === "fehler" ? t("Ausblenden") : t("Entfernen"))}</button></div>`;
    });
    const alle = vorhanden.concat(neu);
    return alle.length ? `<div class="bildraster">${alle.join("")}</div>` : `<p class="ruhig" style="margin:0">${esc(t("Noch keine Bilder."))}</p>`;
  }

  _bilderListeAktualisieren() {
    if (!this._form || this._form.schritt !== 4) return;
    const box = this.shadowRoot.querySelector(".bildliste");
    if (box) box.innerHTML = this._bilderListeHtml();
  }

  // Eingaben im Dialog: Wert sofort in den Formularzustand, ohne neu zu zeichnen.
  _setzeFeld(pfad, wert) {
    const f = this._form;
    const teile = pfad.split(".");
    let o = f;
    for (let i = 0; i < teile.length - 1; i++) o = o[/^\d+$/.test(teile[i]) ? Number(teile[i]) : teile[i]];
    o[teile[teile.length - 1]] = wert;
    if (pfad !== "einfuegeText" && pfad !== "neueNotiz") f.geaendert = true;
    if (f.fehler[pfad]) {
      delete f.fehler[pfad];
    }
  }

  _schrittWechseln(n) {
    const f = this._form;
    const det = this.shadowRoot.querySelector(".einfuegen");
    if (det) f.einfuegenOffen = det.open;
    f.schritt = Math.min(4, Math.max(1, n));
    if (!Object.keys(f.fehler).length) f.meldung = "";
    this._editorZeichnen();
    try { window.scrollTo(0, 0); } catch (e) { /* egal */ }
  }

  _listeNeuZeichnen() {
    const box = this.shadowRoot.querySelector(".schrittinhalt");
    const det = this.shadowRoot.querySelector(".einfuegen");
    if (det) this._form.einfuegenOffen = det.open;
    if (box) box.innerHTML = this._editorSchrittHtml();
  }

  _verschieben(liste, i, d) {
    const j = i + d;
    if (j < 0 || j >= liste.length) return;
    [liste[i], liste[j]] = [liste[j], liste[i]];
    this._form.fehler = {};
    this._form.geaendert = true;
    this._listeNeuZeichnen();
  }

  _einfuegen() {
    const f = this._form;
    const neu = zutatenZerlegen(f.einfuegeText, this._einst.einheiten);
    const meldung = this.shadowRoot.querySelector(".einfuegen-meldung");
    if (!neu.length) {
      if (meldung) meldung.textContent = t("Da war nichts zum Übernehmen.");
      return;
    }
    while (f.zutaten.length && !f.zutaten[f.zutaten.length - 1].name.trim() && !String(f.zutaten[f.zutaten.length - 1].menge).trim()) f.zutaten.pop();
    for (const z of neu) {
      f.zutaten.push({
        gruppe: z.gruppe, menge: z.menge != null ? zahlDe(z.menge, 3) : "", menge_bis: z.menge_bis != null ? zahlDe(z.menge_bis, 3) : "",
        einheit: z.einheit, name: z.name, notiz: z.notiz, hinweis: null,
      });
    }
    f.einfuegeText = "";
    f.einfuegenOffen = false;
    f.geaendert = true;
    this._listeNeuZeichnen();
    this._meldung(neu.length === 1 ? t("1 Zeile übernommen. Bitte kurz prüfen.") : t("{n} Zeilen übernommen. Bitte kurz prüfen.", { n: neu.length }));
  }

  async _speichern(status) {
    const f = this._form;
    if (!f || f.speichert) return;
    if (f.neu.some((b) => b.zustand === "laedt")) {
      f.meldung = t("Bitte warten, bis alle Bilder hochgeladen sind.");
      this._editorZeichnen();
      return;
    }
    const { rezept, fehler } = ausFormular(f, this._einst);
    f.fehler = fehler;
    const pfade = Object.keys(fehler);
    if (pfade.length) {
      f.meldung = pfade.length === 1 ? t("Eine Angabe fehlt noch oder passt nicht.") : t("{n} Angaben fehlen noch oder passen nicht.", { n: pfade.length });
      f.schritt = Math.min(...pfade.map(schrittVonFehler));
      this._editorZeichnen();
      const erstes = this.shadowRoot.querySelector(".formblatt .fehlerhaft");
      if (erstes && erstes.scrollIntoView) erstes.scrollIntoView({ block: "center" });
      return;
    }
    f.meldung = "";
    f.speichert = true;
    this.shadowRoot.querySelectorAll(".leiste-unten .knopf").forEach((k) => { k.disabled = true; });
    const nachricht = {
      type: "recipe_kladde/speichern", rezept, status,
      bilder_neu: f.neu.filter((b) => b.zustand === "fertig").map((b) => ({ upload_id: b.upload_id, art: b.art })),
      bilder_entfernen: f.entfernen.slice(),
    };
    if (f.id != null) nachricht.rezept_id = f.id;
    try {
      const antwort = await this._ws(nachricht);
      delete this._formulare[f.key];
      this._form = null;
      this._meldung(status === "entwurf" ? t("Als Entwurf gespeichert.") : t("Gespeichert."));
      this._zurueckOder(`${BASIS}/rezept/${antwort.rezept_id}`);
    } catch (err) {
      f.speichert = false;
      f.meldung = t("Speichern hat nicht geklappt: {fehler}", { fehler: fehlerText(err) });
      if (this._form === f) {
        this._editorZeichnen();
        try { window.scrollTo(0, 0); } catch (e) { /* egal */ }
      }
    }
  }

  async _abbrechen() {
    const f = this._form;
    if (f && (f.geaendert || f.neu.length)) {
      const ok = await this._frage({ titel: t("Änderungen verwerfen?"), text: t("Was du hier eingetragen hast, geht verloren."),
        knoepfe: [{ wert: "nein", text: t("Weiter bearbeiten"), art: "leise" }, { wert: "ja", text: t("Verwerfen"), art: "warn" }] });
      if (ok !== "ja") return;
    }
    if (f) delete this._formulare[f.key];
    this._form = null;
    this._zurueckOder(f && f.id != null && f.status !== "eingang" ? `${BASIS}/rezept/${f.id}` : f && f.status === "eingang" ? `${BASIS}/eingang` : BASIS);
  }

  // Kam der Dialog von genau dieser Seite: einen Schritt zurück (kein doppelter Verlaufseintrag), sonst ersetzen.
  _zurueckOder(pfad) {
    if (this._herkunft && this._herkunft === wegAus(pfad.slice(BASIS.length)).key) {
      this._herkunft = null;
      history.back();
    } else {
      this._gehe(pfad, true);
    }
  }

  // ---------------- Hochladen

  async _hochladen(datei) {
    const fd = new FormData();
    fd.append("datei", datei, datei.name || "foto.jpg");
    const antwort = await this._hass.fetchWithAuth(UPLOAD_URL, { method: "POST", body: fd });
    let daten = null;
    try { daten = await antwort.json(); } catch (e) { daten = null; }
    if (!antwort.ok) {
      throw new Error((daten && (daten.message || daten.fehler || daten.error)) || t("Hochladen fehlgeschlagen ({status}).", { status: antwort.status }));
    }
    if (!daten || !daten.upload_id) throw new Error(t("Unerwartete Antwort beim Hochladen."));
    return daten;
  }

  // Lädt Dateien nacheinander hoch; liste bekommt je Datei einen Eintrag, nachJeder zeichnet neu.
  async _dateienHochladen(dateien, liste, standardArt, nachJeder) {
    for (const datei of dateien) {
      const pdf = datei.type === "application/pdf" || /\.pdf$/i.test(datei.name || "");
      const eintrag = { nr: ++this._uploadNr, name: datei.name || t("Foto"), pdf, art: pdf ? "original" : standardArt, zustand: "laedt" };
      if (datei.size > MAX_BYTES) {
        eintrag.zustand = "fehler";
        eintrag.fehler = t("{name}: größer als 15 MB.", { name: eintrag.name });
      } else if (!pdf && datei.type && !datei.type.startsWith("image/")) {
        eintrag.zustand = "fehler";
        eintrag.fehler = t("{name}: kein Bild und kein PDF.", { name: eintrag.name });
      }
      liste.push(eintrag);
      nachJeder();
      if (eintrag.zustand === "fehler") continue;
      try {
        const d = await this._hochladen(datei);
        eintrag.upload_id = d.upload_id;
        eintrag.url_klein = d.url_klein || null;
        eintrag.zustand = "fertig";
      } catch (err) {
        eintrag.zustand = "fehler";
        eintrag.fehler = `${eintrag.name}: ${fehlerText(err)}`;
      }
      nachJeder();
    }
  }

  // ---------------- Schicht: Rückfragen, Bilder, Foto ablegen

  _schichtZeigen(html, gross = false) {
    const s = this.shadowRoot.querySelector(".schicht");
    s.innerHTML = `<div class="schleier" data-aktion="schleier"><div class="karte${gross ? " gross" : ""}" role="dialog" aria-modal="true">${html}</div></div>`;
    this._schichtOffen = true;
    const erster = s.querySelector("[data-fokus]") || s.querySelector("button, input, textarea, select");
    if (erster) setTimeout(() => erster.focus(), 0);
    return s.querySelector(".karte");
  }

  _schichtSchliessen(wert) {
    const s = this.shadowRoot && this.shadowRoot.querySelector(".schicht");
    if (s) s.innerHTML = "";
    this._schichtOffen = false;
    this._ablage = null;
    this._einkauf = null;
    const antwort = this._frageAntwort;
    this._frageAntwort = null;
    if (antwort) antwort(wert);
  }

  _frage({ titel, text, inhalt = "", knoepfe }) {
    if (this._frageAntwort) this._schichtSchliessen(null);
    return new Promise((aufloesen) => {
      this._schichtZeigen(`<h2>${esc(titel)}</h2>${text ? `<p>${esc(text)}</p>` : ""}${inhalt}
        <div class="knoepfe">${knoepfe.map((k) => `<button class="knopf ${k.art || ""}" data-aktion="antwort" data-wert="${esc(k.wert)}"${k.fokus ? " data-fokus" : ""}>${esc(k.text)}</button>`).join("")}</div>`);
      this._frageAntwort = aufloesen;
    });
  }

  _bilderZeigen(bilder, titel) {
    const inhalt = bilder.map((b) => b.typ === "application/pdf"
      ? `<p><a class="knopf leise" href="${esc(b.url_gross)}" target="_blank" rel="noopener noreferrer">${esc(t("PDF öffnen"))}</a></p>`
      : `<img src="${esc(b.url_gross || b.url_klein)}" alt="">`).join("");
    this._schichtZeigen(`<h2>${esc(titel)}</h2><div class="grossbilder">${inhalt}</div>
      <div class="knoepfe"><button class="knopf leise" data-aktion="schliessen" data-fokus>${esc(t("Schließen"))}</button></div>`, true);
  }

  // ---------------- KI-Anbindung (Claude-API, OpenAI-kompatibel/lokal im Haus; MCP = Assistent von außen)

  _kiImHaus() {
    return !!(this._status && this._status.ki && this._status.ki.im_haus);
  }

  _eingangText() {
    const anbieter = (this._status && this._status.ki && this._status.ki.anbieter) || "keine";
    if (this._kiImHaus()) return t("„Mit KI auslesen“ macht daraus einen Entwurf zum Prüfen, oder du füllst es selbst aus.");
    if (anbieter === "mcp") return t("Ein KI-Assistent (z. B. Claude) arbeitet den Eingang per MCP ab, oder du füllst es selbst aus.");
    return t("Ohne KI-Anbindung füllst du Rezepte selbst aus (Einstellungen der Integration → KI-Anbindung).");
  }

  async _kiAuslesen(id, knopf) {
    if (!this._darfBearbeiten || !id) return;
    if (knopf) { knopf.disabled = true; knopf.textContent = t("KI liest …"); }
    try {
      await this._ws({ type: "recipe_kladde/ki_auslesen", rezept_id: id });
      this._meldung(t("Entwurf fertig. Bitte prüfen."));
      this._gehe(`${BASIS}/bearbeiten/${id}`);
    } catch (err) {
      if (knopf) { knopf.disabled = false; knopf.textContent = t("Mit KI auslesen"); }
      const box = this.shadowRoot.querySelector(".listen-fehler");
      if (box) box.innerHTML = `<div class="fehler-hinweis">${esc(fehlerText(err))}</div>`;
      else this._meldung(fehlerText(err));
    }
  }

  _kiTextZeigen(fehler = "", text = "") {
    if (!this._darfBearbeiten) return;
    this._schichtZeigen(`<h2>${esc(t("Rezept aus Text"))}</h2>
      <p class="ruhig">${esc(t("Zutaten und Zubereitung einfügen, z. B. von einer Webseite kopiert. Die KI macht daraus einen Entwurf mit deinen Geräten."))}</p>
      <label class="feld"><span>${esc(t("Rezepttext"))}</span><textarea data-ki-text rows="12">${esc(text)}</textarea></label>
      <div class="ki-fehler">${fehler ? `<div class="fehler-hinweis">${esc(fehler)}</div>` : ""}</div>
      <div class="knoepfe"><button class="knopf leise" data-aktion="schliessen">${esc(t("Abbrechen"))}</button>
        <button class="knopf" data-aktion="ki-text-senden">${esc(t("Entwurf erstellen"))}</button></div>`, true);
  }

  async _kiTextSenden(knopf) {
    const feld = this.shadowRoot.querySelector("[data-ki-text]");
    const text = feld ? feld.value : "";
    if (text.trim().length < 20) { this._kiTextZeigen(t("Bitte etwas mehr Rezepttext einfügen."), text); return; }
    if (knopf) { knopf.disabled = true; knopf.textContent = t("KI liest …"); }
    try {
      const a = await this._ws({ type: "recipe_kladde/ki_aus_text", text });
      this._schichtSchliessen(null);
      this._meldung(t("Entwurf fertig. Bitte prüfen."));
      this._gehe(`${BASIS}/bearbeiten/${a.rezept_id}`);
    } catch (err) {
      this._kiTextZeigen(fehlerText(err), text);
    }
  }

  _ablageZeigen() {
    if (!this._darfBearbeiten) return;
    this._ablage = this._ablage || { neu: [], titel: "", fertig: false, fehler: "", sendet: false };
    this._ablageZeichnen(true);
  }

  _ablageZeichnen(neu = false) {
    const a = this._ablage;
    if (!a) return;
    if (a.fertig) {
      this._schichtZeigen(`<h2>${esc(t("Liegt im Eingang"))}</h2><p>${esc(this._eingangText())}</p>
        <div class="knoepfe"><button class="knopf leise" data-aktion="zum-eingang">${esc(t("Zum Eingang"))}</button>
        <button class="knopf" data-aktion="schliessen" data-fokus>${esc(t("Gut so"))}</button></div>`);
      this._ablage = a;
      return;
    }
    const liste = a.neu.map((b, i) => {
      const vorschau = b.url_klein ? `<img src="${esc(b.url_klein)}" alt="">` : esc(b.pdf ? "PDF" : b.zustand === "fehler" ? "–" : "…");
      const zustand = b.zustand === "laedt" ? `<div class="zustand laedt">${esc(t("lädt hoch"))}</div>`
        : b.zustand === "fehler" ? `<div class="zustand fehler">${esc(b.fehler)}</div>` : `<div class="zustand">${esc(b.name)}</div>`;
      return `<div class="bildkarte"><div class="vorschau">${vorschau}</div>${zustand}
        <button class="knopf klein warn" data-aktion="ablage-weg" data-i="${i}">${esc(t("Entfernen"))}</button></div>`;
    }).join("");
    const bereit = a.neu.some((b) => b.zustand === "fertig") && !a.neu.some((b) => b.zustand === "laedt") && !a.sendet;
    const html = `<h2>${esc(t("Nur Foto ablegen"))}</h2>
      <p class="ruhig">${esc(t("Keine Zeit zum Abtippen? Foto machen, ablegen, fertig. Es landet im Eingang."))}</p>
      <div class="ablage-liste">${liste ? `<div class="bildraster">${liste}</div>` : ""}</div>
      <div class="datei-knoepfe">
        <label class="knopf"><input type="file" accept="image/*,application/pdf" capture="environment" data-datei="ablage">${esc(t("Foto aufnehmen"))}</label>
        <label class="knopf leise"><input type="file" accept="image/*,application/pdf" multiple data-datei="ablage">${esc(t("Datei wählen"))}</label>
      </div>
      <label class="feld"><span>${esc(t("Titel (wenn bekannt)"))}</span><input type="text" data-ablage-titel value="${esc(a.titel)}" placeholder="${esc(t("z. B. Tante Gerdas Linzer Torte"))}"></label>
      <div class="ablage-fehler">${a.fehler ? `<div class="fehler-hinweis">${esc(a.fehler)}</div>` : ""}</div>
      <div class="knoepfe"><button class="knopf leise" data-aktion="schliessen">${esc(t("Abbrechen"))}</button>
        <button class="knopf" data-aktion="ablegen" ${bereit ? "" : "disabled"}>${esc(t("Ablegen"))}</button></div>`;
    if (neu || !this.shadowRoot.querySelector(".ablage-liste")) {
      this._schichtZeigen(html);
      this._ablage = a;
    } else {
      // Nur Liste, Fehler und Knopf erneuern, damit der getippte Titel bleibt.
      const karte = this.shadowRoot.querySelector(".schicht .karte");
      const tmp = document.createElement("div");
      tmp.innerHTML = html;
      for (const sel of [".ablage-liste", ".ablage-fehler"]) karte.querySelector(sel).innerHTML = tmp.querySelector(sel).innerHTML;
      karte.querySelector('[data-aktion="ablegen"]').disabled = !bereit;
    }
  }

  async _ablegen() {
    const a = this._ablage;
    if (!a) return;
    a.sendet = true;
    a.fehler = "";
    this._ablageZeichnen();
    try {
      const nachricht = { type: "recipe_kladde/foto_ablegen", upload_ids: a.neu.filter((b) => b.zustand === "fertig").map((b) => b.upload_id) };
      if (a.titel.trim()) nachricht.titel = a.titel.trim();
      await this._ws(nachricht);
      a.fertig = true;
      a.sendet = false;
      this._ablageZeichnen();
      if (this._aktKey === "uebersicht" || this._aktKey === "eingang") this._zeigen(this._weg());
    } catch (err) {
      a.sendet = false;
      a.fehler = t("Ablegen hat nicht geklappt: {fehler}", { fehler: fehlerText(err) });
      this._ablageZeichnen();
    }
  }

  // ---------------- Aktionen am Rezept und in Listen

  async _gekocht() {
    const r = this._rezept;
    const wert = await this._frage({
      titel: t("Gekocht"), text: t("Schön. Magst du es bewerten? Das ist freiwillig."),
      inhalt: `<div class="sterne">${[5, 4, 3, 2, 1].map((n) =>
        `<button data-aktion="antwort" data-wert="${n}" aria-label="${esc(n === 1 ? t("1 von 5 Sternen") : t("{n} von 5 Sternen", { n }))}" title="${esc(t("{n} von 5", { n }))}">★</button>`).join("")}</div>`,
      knoepfe: [{ wert: "abbrechen", text: t("Abbrechen"), art: "leise" }, { wert: "ohne", text: t("Ohne Bewertung"), fokus: true }],
    });
    if (!wert || wert === "abbrechen") return;
    const nachricht = { type: "recipe_kladde/gekocht", rezept_id: r.id };
    if (/^[1-5]$/.test(wert)) nachricht.bewertung = Number(wert);
    try {
      const antwort = await this._ws(nachricht);
      if (this._rezept !== r) return;
      r.gekocht = { ...(r.gekocht || {}), anzahl: antwort.anzahl, zuletzt: antwort.zuletzt, zuletzt_von: (this._hass.user && this._hass.user.name) || null };
      const kasten = this.shadowRoot.querySelector(".seite");
      if (kasten) kasten.innerHTML = this._seitenkastenHtml();
      this._meldung(t("Eingetragen. Guten Appetit."));
    } catch (err) {
      this._fehlerAmOrt(t("Das hat nicht geklappt: {fehler}", { fehler: fehlerText(err) }));
    }
  }

  async _bestaetigen() {
    const r = this._rezept;
    const ok = await this._frage({ titel: t("Alles bestätigen?"), text: t("Die Hinweise „unsicher“ und „ergänzt“ verschwinden. Prüf vorher kurz, ob alles stimmt."),
      knoepfe: [{ wert: "nein", text: t("Abbrechen"), art: "leise" }, { wert: "ja", text: t("Bestätigen"), fokus: true }] });
    if (ok !== "ja") return;
    try {
      await this._ws({ type: "recipe_kladde/hinweise_bestaetigen", rezept_id: r.id });
      this._meldung(t("Bestätigt."));
      this._routeAnwenden(true);
    } catch (err) {
      this._fehlerAmOrt(t("Bestätigen hat nicht geklappt: {fehler}", { fehler: fehlerText(err) }));
    }
  }

  async _inPapierkorb(id, titel) {
    const ok = await this._frage({ titel: t("In den Papierkorb?"), text: t("„{titel}“ kommt in den Papierkorb und lässt sich dort wiederherstellen.", { titel }),
      knoepfe: [{ wert: "nein", text: t("Abbrechen"), art: "leise", fokus: true }, { wert: "ja", text: t("In den Papierkorb"), art: "warn" }] });
    if (ok !== "ja") return;
    try {
      await this._ws({ type: "recipe_kladde/papierkorb", rezept_id: id });
      this._meldung(t("Liegt im Papierkorb."));
      if (this._aktKey && this._aktKey.startsWith("rezept/")) this._gehe(BASIS, true);
      else this._routeAnwenden(true);
    } catch (err) {
      this._fehlerAmOrt(t("Das hat nicht geklappt: {fehler}", { fehler: fehlerText(err) }));
    }
  }

  async _wiederherstellen(id) {
    try {
      await this._ws({ type: "recipe_kladde/wiederherstellen", rezept_id: id });
      this._meldung(t("Wiederhergestellt."));
      this._routeAnwenden(true);
    } catch (err) {
      this._fehlerAmOrt(t("Wiederherstellen hat nicht geklappt: {fehler}", { fehler: fehlerText(err) }));
    }
  }

  async _loeschen(id, titel) {
    const ok = await this._frage({ titel: t("Endgültig löschen?"), text: t("„{titel}“ wird mit allen Bildern gelöscht. Das lässt sich nicht rückgängig machen.", { titel }),
      knoepfe: [{ wert: "nein", text: t("Abbrechen"), art: "leise", fokus: true }, { wert: "ja", text: t("Endgültig löschen"), art: "warn" }] });
    if (ok !== "ja") return;
    try {
      await this._ws({ type: "recipe_kladde/endgueltig_loeschen", rezept_id: id });
      this._meldung(t("Gelöscht."));
      this._routeAnwenden(true);
    } catch (err) {
      this._fehlerAmOrt(t("Löschen hat nicht geklappt: {fehler}", { fehler: fehlerText(err) }));
    }
  }

  _fehlerAmOrt(text) {
    const root = this.shadowRoot;
    let box = root.querySelector(".ort-fehler");
    if (!box) {
      box = document.createElement("div");
      box.className = "fehler-hinweis ort-fehler";
      box.setAttribute("role", "alert");
      const ziel = root.querySelector(".seite") || root.querySelector(".listen-fehler") || root.querySelector(".kladdenblatt") || root.querySelector(".ansicht");
      ziel.prepend(box);
    }
    box.textContent = text;
  }

  // ---------------- Einkaufsliste (Stufe 2)

  _listenName(ziel) {
    const s = this._hass && this._hass.states ? this._hass.states[ziel] : null;
    return (s && s.attributes && s.attributes.friendly_name) || String(ziel || "").replace(/^todo\./, "");
  }

  _einkaufZeigen() {
    const k = this._koch;
    const r = k ? k.rezept : this._rezept;
    if (!r) return;
    const basis = portionsBasis(r);
    this._einkauf = {
      rezept_id: r.id, titel: r.titel || t("Rezept"), basis, einheit: (r.portionen && r.portionen.einheit) || "",
      portionen: basis ? (k ? k.portionen : this._portionen) || basis : null,
      daten: null, auswahl: null, ziel: null, fehler: "", laedt: true, sendet: false, nr: 0,
    };
    this._einkaufZeichnen();
    this._einkaufLaden();
  }

  async _einkaufLaden() {
    const ek = this._einkauf;
    if (!ek) return;
    const nr = ++ek.nr;
    ek.laedt = true;
    ek.fehler = "";
    const nachricht = { type: "recipe_kladde/einkaufsliste", rezept_id: ek.rezept_id, vorschau: true };
    if (ek.portionen) nachricht.portionen = ek.portionen;
    try {
      const d = await this._ws(nachricht);
      if (this._einkauf !== ek || nr !== ek.nr) return;
      ek.daten = d || {};
      const posten = ek.daten.posten || [];
      if (!ek.auswahl) {
        ek.auswahl = new Set(posten.filter((p) => p.vorausgewaehlt).map((p) => p.index));
      } else {
        // Häkchen bleiben, wenn sich nur die Portionen ändern.
        const da = new Set(posten.map((p) => p.index));
        ek.auswahl = new Set([...ek.auswahl].filter((i) => da.has(i)));
      }
      const ziele = ek.daten.ziele || [];
      if (!ek.ziel) ek.ziel = ek.daten.ziel || null;
      if (ziele.length && !ziele.includes(ek.ziel)) ek.ziel = ziele[0];
    } catch (err) {
      if (this._einkauf !== ek || nr !== ek.nr) return;
      ek.fehler = fehlerText(err);
    }
    ek.laedt = false;
    this._einkaufZeichnen();
  }

  _einkaufKnopfText() {
    const ek = this._einkauf;
    const n = ek && ek.auswahl ? ek.auswahl.size : 0;
    return { text: t("{n} Posten auf die Liste", { n }, n === 1 ? "eins" : ""), aus: !n || !ek.daten || ek.sendet };
  }

  _einkaufKnopf() {
    const b = this.shadowRoot.querySelector('[data-aktion="einkauf-senden"]');
    if (!b || !this._einkauf) return;
    const k = this._einkaufKnopfText();
    b.textContent = k.text;
    b.disabled = k.aus;
  }

  _einkaufZeichnen() {
    const ek = this._einkauf;
    if (!ek) return;
    const d = ek.daten;
    let kopf = "";
    if (ek.basis) {
      const st = ek.basis < 1 || ek.portionen < 1 ? 0.5 : 1;
      kopf += `<div class="portionen">
        <button data-aktion="einkauf-portion" data-wert="${-st}" aria-label="${esc(t("Weniger"))}" ${ek.portionen - st <= 0 ? "disabled" : ""}>−</button>
        <b>${esc(zahlDe(ek.portionen))}</b> ${esc(ek.einheit)}
        <button data-aktion="einkauf-portion" data-wert="${st}" aria-label="${esc(t("Mehr"))}">+</button></div>`;
    }
    const ziele = (d && d.ziele) || [];
    if (ziele.length > 1) {
      kopf += `<label class="haken">${esc(t("Liste"))} <select data-einkauf-ziel aria-label="${esc(t("Liste"))}">${ziele.map((z) =>
        `<option value="${esc(z)}"${z === ek.ziel ? " selected" : ""}>${esc(this._listenName(z))}</option>`).join("")}</select></label>`;
    } else if (ek.ziel && ek.ziel !== this._einkaufsliste()) {
      kopf += `<span class="ruhig">${esc(t("Liste: {liste}", { liste: this._listenName(ek.ziel) }))}</span>`;
    }
    let liste = "";
    if (!d) {
      liste = ek.laedt ? `<p class="ruhig">${esc(t("Einen Moment …"))}</p>` : "";
    } else {
      let gruppe;
      for (const p of d.posten || []) {
        if ((p.gruppe || "") !== gruppe) {
          gruppe = p.gruppe || "";
          if (gruppe) liste += `<h4>${esc(gruppe)}</h4>`;
        }
        const text = p.text || [p.menge, p.name].filter(Boolean).join(" ");
        liste += `<label class="einkauf-posten${p.grund ? " grau" : ""}">
          <input type="checkbox" data-einkauf="${esc(p.index)}"${ek.auswahl && ek.auswahl.has(p.index) ? " checked" : ""}>
          <span>${esc(text)}</span>${p.grund ? `<small>${esc(p.grund)}</small>` : ""}</label>`;
      }
      if (!liste) liste = `<p class="ruhig">${esc(t("Im Rezept stehen keine Zutaten."))}</p>`;
    }
    const k = this._einkaufKnopfText();
    const html = `<div class="einkauf">
      <h2>${esc(t("Auf die Einkaufsliste"))}</h2>
      <p class="ruhig">${esc(ek.titel)}</p>
      ${kopf ? `<div class="einkauf-kopf">${kopf}</div>` : ""}
      ${ek.fehler ? `<div class="fehler-hinweis">${esc(ek.fehler)}</div>` : ""}
      <div class="einkauf-liste">${liste}</div>
      <div class="knoepfe"><button class="knopf leise" data-aktion="schliessen">${esc(t("Abbrechen"))}</button>
        <button class="knopf" data-aktion="einkauf-senden" ${k.aus ? "disabled" : ""}>${esc(k.text)}</button></div></div>`;
    const karte = this.shadowRoot.querySelector(".schicht .karte");
    if (karte && karte.querySelector(".einkauf")) {
      // Nur den Inhalt erneuern: Fokus und Rollposition der Liste bleiben.
      const alt = karte.querySelector(".einkauf-liste");
      const y = alt ? alt.scrollTop : 0;
      const fokus = this.shadowRoot.activeElement;
      const fokusAktion = fokus && fokus.dataset ? fokus.dataset.aktion + "|" + (fokus.dataset.wert || "") : null;
      karte.innerHTML = html;
      const neu = karte.querySelector(".einkauf-liste");
      if (neu) neu.scrollTop = y;
      if (fokusAktion) {
        const [a, w] = fokusAktion.split("|");
        const ziel = Array.from(karte.querySelectorAll(`[data-aktion="${a}"]`)).find((x) => (x.dataset.wert || "") === w);
        if (ziel && !ziel.disabled) ziel.focus();
      }
    } else {
      this._schichtZeigen(html);
    }
  }

  _einkaufPortion(delta) {
    const ek = this._einkauf;
    if (!ek || !ek.portionen) return;
    const n = Math.round((ek.portionen + delta) * 2) / 2;
    if (n <= 0) return;
    ek.portionen = n;
    this._einkaufZeichnen();
    this._einkaufLaden();
  }

  async _einkaufSenden() {
    const ek = this._einkauf;
    if (!ek || ek.sendet || !ek.daten || !ek.auswahl || !ek.auswahl.size) return;
    ek.sendet = true;
    ek.fehler = "";
    this._einkaufKnopf();
    const ziel = ek.ziel || this._einkaufsliste();
    const nachricht = { type: "recipe_kladde/einkaufsliste", rezept_id: ek.rezept_id, auswahl: [...ek.auswahl].sort((a, b) => a - b), ziel };
    if (ek.portionen) nachricht.portionen = ek.portionen;
    try {
      const a = await this._ws(nachricht);
      if (this._einkauf === ek) this._schichtSchliessen(null);
      const zahl = a && istZahl(a.hinzugefuegt) ? a.hinzugefuegt : nachricht.auswahl.length;
      const eins = zahl === 1 ? "eins" : "";
      this._meldung(ziel === this._einkaufsliste()
        ? t("{n} Posten auf der Einkaufsliste", { n: zahl }, eins)
        : t("{n} Posten auf der Liste „{liste}“", { n: zahl, liste: this._listenName(ziel) }, eins));
    } catch (err) {
      if (this._einkauf !== ek) return;
      ek.sendet = false;
      ek.fehler = t("Das hat nicht geklappt: {fehler}", { fehler: fehlerText(err) });
      this._einkaufZeichnen();
    }
  }

  // ---------------- Drucken (A5-Karte über ein verstecktes iframe, kein Popup)

  _druckDokument() {
    const r = this._rezept, e = this._einst;
    const basis = portionsBasis(r);
    const portionen = basis ? this._portionen || basis : null;
    const faktor = basis ? portionen / basis : 1;
    const p = r.portionen || {};
    const bild = bildWahl(r.bilder);
    let bildUrl = null;
    if (bild) {
      try { bildUrl = new URL(bild.url_klein || bild.url_gross, location.origin).href; } catch (x) { bildUrl = null; }
    }
    const meta = [];
    if (r.kategorie) meta.push(kategorieName(r.kategorie));
    const z = r.zeiten || {};
    const zeiten = [];
    if (istZahl(z.vorbereiten_min)) zeiten.push(t("vorbereiten {zeit}", { zeit: spanne(z.vorbereiten_min) }));
    if (istZahl(z.garen_min)) zeiten.push(t("garen {zeit}", { zeit: spanne(z.garen_min, z.garen_bis_min) }));
    if (istZahl(z.ruhen_min)) zeiten.push(t("ruhen {zeit}", { zeit: spanne(z.ruhen_min) }));
    if (zeiten.length) meta.push(zeiten.join(", "));
    if (r.schwierigkeit) meta.push(schwierigkeitName(r.schwierigkeit));
    const fuer = [portionen ? zahlDe(portionen) : "", p.einheit || ""].join(" ").trim();

    let zutaten = "", gruppe;
    for (const x of r.zutaten || []) {
      if ((x.gruppe || "") !== gruppe) {
        gruppe = x.gruppe || "";
        if (gruppe) zutaten += `<h3>${esc(gruppe)}</h3>`;
      }
      zutaten += `<div class="z"><span class="m">${esc(zutatMenge(x, faktor))}</span>
        <span class="n">${esc(x.name)}${x.notiz ? `<span class="nz">, ${esc(x.notiz)}</span>` : ""}</span></div>`;
    }
    const schritte = (r.schritte || []).map((s, i) => {
      let stempel = "";
      if (s.geraet && s.geraet.name) {
        const d = stempelDaten(s.geraet, e);
        stempel = ` <span class="stempel">${d.teile.map(esc).join(" · ")}</span>`;
      }
      return `<p class="s"><span class="nr">${esc(s.nr || i + 1)}.</span>${esc(s.text)}${stempel}</p>`;
    }).join("");
    const notizen = (r.notizen || []).filter((n) => n && n.text).map((n) => {
      const haupt = this._haupthand(n.person);
      const wer = [n.person, datum(n.datum)].filter(Boolean).join(", ");
      return `<div class="notiz${haupt ? "" : " andere"}">${esc(n.text)}${wer ? `<small>${esc(wer)}</small>` : ""}</div>`;
    }).join("");
    const q = r.quelle || {};
    const quelle = [[quellartName(q.art), q.text].filter(Boolean).join(": "), sichereUrl(q.url) || ""].filter(Boolean).join(" · ");
    const herkunft = location.origin;
    return `<!DOCTYPE html><html lang="${SPRACHE === "de" ? "de" : "en"}"><head><meta charset="utf-8"><title>${esc(r.titel || t("Rezept"))}</title>
      <base href="${esc(herkunft)}/">
      <style>${schriftRegeln()}</style><style>${DRUCKSTIL}</style></head><body>
      ${bildUrl ? `<img class="foto" src="${esc(bildUrl)}" alt="">` : ""}
      <h1>${esc(r.titel || t("Ohne Titel"))}</h1>
      ${r.untertitel ? `<div class="unter">${esc(r.untertitel)}</div>` : ""}
      ${meta.length ? `<div class="meta">${esc(meta.join(" · "))}</div>` : ""}
      <h2>${esc(t("Zutaten"))}${fuer ? ` <small>${esc(t("für {wen}", { wen: fuer }))}</small>` : ""}</h2>
      ${zutaten ? `<div class="zutaten">${zutaten}</div>` : ""}
      <div class="klar"></div>
      ${schritte ? `<h2>${esc(t("So geht’s"))}</h2>${schritte}` : ""}
      ${notizen ? `<h2>${esc(t("Notizen"))}</h2>${notizen}` : ""}
      <div class="fuss">${quelle ? `${esc(t("Quelle: {quelle}", { quelle }))} · ` : ""}${esc(this._ueberschrift())} · ${esc(datum(heute()))}</div>
      </body></html>`;
  }

  _drucken() {
    if (!this._rezept) return;
    let html;
    try {
      html = this._druckDokument();
    } catch (err) {
      this._meldung(t("Drucken hat nicht geklappt: {fehler}", { fehler: fehlerText(err) }));
      return;
    }
    this._druckRahmenWeg();
    const rahmen = document.createElement("iframe");
    rahmen.className = "druck";
    rahmen.setAttribute("aria-hidden", "true");
    rahmen.tabIndex = -1;
    rahmen.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;border:0;opacity:0;pointer-events:none";
    this._druckRahmen = rahmen;
    rahmen.addEventListener("load", () => this._druckLos(rahmen), { once: true });
    rahmen.srcdoc = html;
    this.shadowRoot.appendChild(rahmen);
  }

  async _druckLos(rahmen) {
    const w = rahmen.contentWindow, d = rahmen.contentDocument;
    if (!w || !d) return;
    // Erst drucken, wenn Schriften und Bild da sind (höchstens 4 s warten).
    const bilder = Array.from(d.images).map((img) => (img.complete ? null
      : new Promise((ok) => { img.addEventListener("load", ok); img.addEventListener("error", ok); })));
    try {
      await Promise.race([Promise.all([d.fonts ? d.fonts.ready : null, ...bilder]), new Promise((ok) => setTimeout(ok, 4000))]);
    } catch (e) { /* trotzdem drucken */ }
    if (this._druckRahmen !== rahmen) return;
    w.addEventListener("afterprint", () => setTimeout(() => this._druckRahmenWeg(rahmen), 300));
    try {
      w.focus();
      w.print();
    } catch (err) {
      this._meldung(t("Drucken hat nicht geklappt: {fehler}", { fehler: fehlerText(err) }));
      this._druckRahmenWeg(rahmen);
      return;
    }
    this._druckTimer = setTimeout(() => this._druckRahmenWeg(rahmen), 120000);
  }

  _druckRahmenWeg(rahmen) {
    const r = rahmen || this._druckRahmen;
    if (!r) return;
    if (this._druckRahmen === r) {
      this._druckRahmen = null;
      clearTimeout(this._druckTimer);
    }
    if (r.parentNode) r.remove();
  }

  // ---------------- Kochmodus (Stufe 2)

  async _zeigeKochmodus(w, nr, ziel) {
    const antwort = await this._ws({ type: "recipe_kladde/rezept", rezept_id: w.id });
    if (nr !== this._ladeNr) return;
    const r = antwort.rezept;
    this._rezept = r;
    const basis = portionsBasis(r);
    let wunsch = null;
    if (this._kochWunsch && this._kochWunsch.id === w.id) {
      wunsch = this._kochWunsch.portionen;
    } else {
      try {
        const q = Number(new URLSearchParams(location.search).get("portionen"));
        if (q > 0 && q <= 1000) wunsch = q;
      } catch (e) { /* ohne Wunsch */ }
    }
    this._kochWunsch = null;
    this._koch = { rezept: r, basis, portionen: basis ? wunsch || basis : null, seite: 0, ab: new Set() };
    this._timerSchluessel = null;
    this._timerLetzt = null;
    this._timerUmBis = 0;
    ziel.innerHTML = `<div class="koch"><div class="koch-timer" role="timer" hidden></div><div class="koch-rahmen"></div></div>`;
    const buehne = ziel.querySelector(".koch");
    buehne.addEventListener("pointerdown", (e) => this._wischStart(e));
    buehne.addEventListener("pointerup", (e) => this._wischEnde(e));
    buehne.addEventListener("pointercancel", () => { this._wisch = null; });
    this._kochInhaltZeichnen();
    this._kochAktiv(true);
    this._timerAktualisieren();
    this._kochSenden();
  }

  // Tasten, Sichtbarkeit, Sekundentakt und Wake Lock nur, solange der Kochmodus offen ist.
  _kochAktiv(an) {
    if (an === this._kochAn) {
      if (an) this._wachHalten();
      return;
    }
    this._kochAn = an;
    if (an) {
      window.addEventListener("keydown", this._kochTaste);
      document.addEventListener("visibilitychange", this._kochSichtbar);
      clearInterval(this._timerTakt);
      this._timerTakt = setInterval(() => this._timerAktualisieren(), 1000);
      this._wachHalten();
    } else {
      window.removeEventListener("keydown", this._kochTaste);
      document.removeEventListener("visibilitychange", this._kochSichtbar);
      clearInterval(this._timerTakt);
      this._timerTakt = null;
      this._wachFreigeben();
    }
  }

  _kochmodusVerlassen() {
    if (!this._koch && !this._kochAn) return;
    this._kochAktiv(false);
    this._koch = null;
    this._kochHerkunft = null;
    this._timerLetzt = null;
    this._timerUmBis = 0;
    this._timerSchluessel = null;
    this._wisch = null;
  }

  _kochInhaltZeichnen() {
    const k = this._koch;
    const box = k && this.shadowRoot.querySelector(".koch-rahmen");
    if (!box) return;
    const r = k.rezept;
    const n = (r.schritte || []).length;
    const letzte = n + 1;
    const p = r.portionen || {};
    const fuer = k.basis ? `${zahlDe(k.portionen)} ${p.einheit || ""}`.trim() : p.einheit || "";
    const name = (i) => (i === 0 ? t("Zutaten") : i > n ? t("Fertig") : t("Schritt {i}", { i }));
    const stand = k.seite === 0 ? t("Zutaten") : k.seite > n ? t("Fertig") : t("Schritt {i} von {n}", { i: k.seite, n });
    const punkte = letzte <= 24 ? `<div class="punkte${letzte > 8 ? " viele" : ""}">${Array.from({ length: letzte + 1 }, (_, i) =>
      `<button data-aktion="koch-seite" data-wert="${i}" class="${i < k.seite ? "an" : ""}${i === k.seite ? " jetzt" : ""}"
        aria-label="${esc(name(i))}"${i === k.seite ? ` aria-current="step"` : ""}><i></i></button>`).join("")}</div>` : "";
    const weiter = k.seite >= letzte
      ? `<button class="gross weiter" data-aktion="koch-ende">${esc(t("Zum Rezept"))}</button>`
      : `<button class="gross weiter" data-aktion="koch-weiter">${esc(k.seite === 0 ? t("Los geht’s ›") : k.seite === n ? t("Fertig ✓") : t("Weiter ›"))}</button>`;
    box.innerHTML = `
      <header class="koch-kopf"><h2>${esc(r.titel || t("Ohne Titel"))}</h2>${fuer ? `<span class="wo">${esc(fuer)}</span>` : ""}
        <button class="zu" data-aktion="koch-ende">${esc(t("Kochmodus beenden ✕"))}</button></header>
      <main class="koch-inhalt">${this._kochSeiteHtml()}</main>
      <footer class="koch-unten">
        <button class="gross" data-aktion="koch-zurueck" aria-label="${esc(t("Zurück"))}" ${k.seite === 0 ? "disabled" : ""}>‹<span class="lang"> ${esc(t("Zurück"))}</span></button>
        <div class="mitte"><span>${esc(stand)}</span>${punkte}</div>
        ${weiter}
      </footer>`;
  }

  _kochSeiteHtml() {
    const k = this._koch, r = k.rezept, e = this._einst;
    const schritte = r.schritte || [];
    const n = schritte.length;
    if (k.seite === 0) {
      const p = r.portionen || {};
      const faktor = k.basis && k.portionen ? k.portionen / k.basis : 1;
      let portion = "";
      if (k.basis) {
        const st = k.basis < 1 || k.portionen < 1 ? 0.5 : 1;
        portion = `<div class="koch-portionen">
          <button data-aktion="koch-portion" data-wert="${-st}" aria-label="${esc(t("Weniger"))}" ${k.portionen - st <= 0 ? "disabled" : ""}>−</button>
          <b>${esc(zahlDe(k.portionen))}</b> ${esc(p.einheit || "")}
          <button data-aktion="koch-portion" data-wert="${st}" aria-label="${esc(t("Mehr"))}">+</button></div>`;
      } else if (p.einheit) {
        portion = `<div class="koch-portionen">${esc(p.einheit)}</div>`;
      }
      let liste = "", gruppe;
      (r.zutaten || []).forEach((z, i) => {
        if ((z.gruppe || "") !== gruppe) {
          gruppe = z.gruppe || "";
          if (gruppe) liste += `<h4>${esc(gruppe)}</h4>`;
        }
        const ab = k.ab.has(i);
        liste += `<button class="koch-zutat${ab ? " ab" : ""}" data-aktion="koch-zutat" data-i="${i}" aria-pressed="${ab}">
          <span class="m">${esc(zutatMenge(z, faktor))}</span>
          <span class="n">${esc(z.name)}${z.notiz ? `<span class="nz">, ${esc(z.notiz)}</span>` : ""}</span></button>`;
      });
      return `<div class="koch-zkopf"><h3>${esc(t("Zutaten"))}</h3>${portion}</div>
        ${liste ? `<div class="koch-zutaten">${liste}</div>` : `<p class="ruhig">${esc(t("Im Rezept stehen keine Zutaten."))}</p>`}
        <div class="koch-knoepfe"><button class="gross" data-aktion="einkaufsliste">${esc(t("Auf die Einkaufsliste"))}</button>
          ${liste ? `<span class="ruhig">${esc(t("Antippen hakt eine Zutat ab."))}</span>` : ""}</div>`;
    }
    if (k.seite > n) {
      return `<div class="koch-fertig"><h3>${esc(t("Fertig – guten Appetit"))}</h3>
        <p class="ruhig">${esc(t("Wenn es geschmeckt hat: „Gekocht“ trägt es im Kochbuch ein."))}</p>
        <div class="koch-knoepfe"><button class="gross weiter" data-aktion="gekocht">${esc(t("Gekocht"))}</button>
          <button class="gross" data-aktion="koch-ende">${esc(t("Zurück zum Rezept"))}</button></div></div>`;
    }
    const s = schritte[k.seite - 1] || {};
    const g = s.geraet && s.geraet.name ? s.geraet : null;
    let geraet = "", timer = "";
    if (g) {
      const d = stempelDaten(g, e);
      geraet = `<div class="koch-geraet">${d.teile.map((t, j) => (j === 0 ? `<b>${esc(t)}</b>` : `<span>${esc(t)}</span>`)).join("")}`
        + `${d.fehlt ? `<span class="fehlt">${esc(d.fehlt)}</span>` : ""}</div>`;
      const knoepfe = [];
      if (this._timerEntitaet() && istZahl(g.dauer_min) && g.dauer_min > 0) {
        knoepfe.push(`<button class="gross timer" data-aktion="timer-start" data-wert="${esc(g.dauer_min)}">${esc(t("Timer {dauer}", { dauer: dauer(g.dauer_min) }))}</button>`);
        if (istZahl(g.dauer_bis_min) && g.dauer_bis_min > g.dauer_min) {
          knoepfe.push(`<button class="gross timer" data-aktion="timer-start" data-wert="${esc(g.dauer_bis_min)}">${esc(dauer(g.dauer_bis_min))}</button>`);
        }
      }
      if (knoepfe.length) timer = `<div class="koch-knoepfe">${knoepfe.join("")}</div>`;
    }
    const h = s.hinweis && s.hinweis.text ? `<p class="koch-hinweis">${esc(s.hinweis.art ? `${hinweisName(s.hinweis.art)}: ` : "")}${esc(s.hinweis.text)}</p>` : "";
    return `<div class="koch-nr">${esc(t("Schritt {i} von {n}", { i: k.seite, n }))}</div>
      <p class="koch-text">${esc(s.text)}</p>${geraet}${h}${timer}`;
  }

  _kochSeite(ziel) {
    const k = this._koch;
    if (!k) return;
    const letzte = (k.rezept.schritte || []).length + 1;
    const n = Math.max(0, Math.min(letzte, Math.round(ziel)));
    if (n === k.seite || isNaN(n)) return;
    k.seite = n;
    this._kochInhaltZeichnen();
    try { window.scrollTo(0, 0); } catch (e) { /* egal */ }
    this._kochSenden();
  }

  _kochSenden() {
    const k = this._koch;
    if (!k) return;
    const n = (k.rezept.schritte || []).length;
    this._ws({ type: "recipe_kladde/kochmodus", rezept_id: k.rezept.id, schritt: Math.min(k.seite, n) }).catch(() => {});
  }

  _kochBeenden() {
    const k = this._koch;
    if (!k) return;
    const id = k.rezept.id;
    this._portionenZurueck = { id, portionen: k.portionen };
    if (this._kochHerkunft === `rezept/${id}`) {
      this._kochHerkunft = null;
      history.back();
    } else {
      this._gehe(`${BASIS}/rezept/${id}`, true);
    }
  }

  _kochTasteGedrueckt(e) {
    if (!this._koch || this._schichtOffen || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const pfad = e.composedPath ? e.composedPath() : [];
    if (pfad.some((x) => x && x.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName))) return;
    e.preventDefault();
    this._tonFreischalten();
    this._kochSeite(this._koch.seite + (e.key === "ArrowRight" ? 1 : -1));
  }

  _wischStart(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest(".koch-timer")) return;
    this._wisch = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }

  _wischEnde(e) {
    const w = this._wisch;
    this._wisch = null;
    if (!w || w.id !== e.pointerId || !this._koch || this._schichtOffen) return;
    const dx = e.clientX - w.x, dy = e.clientY - w.y;
    if (Math.abs(dx) < WISCH_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    this._gewischt = Date.now();
    this._kochSeite(this._koch.seite + (dx < 0 ? 1 : -1));
  }

  _kochSichtbarkeit() {
    if (document.visibilityState !== "visible") return;
    this._wachHalten();
    this._timerAktualisieren();
  }

  // Bildschirm anlassen; ohne Wake Lock (alter Browser, kein HTTPS) einmal leise darauf hinweisen.
  async _wachHalten() {
    if (!this._kochAn || this._wachAnfrage) return;
    if (!navigator.wakeLock || typeof navigator.wakeLock.request !== "function") {
      if (!wachHinweisGezeigt) {
        wachHinweisGezeigt = true;
        this._meldung(t("Bildschirm bleibt evtl. nicht an"));
      }
      return;
    }
    if (this._wachSperre && !this._wachSperre.released) return;
    if (document.visibilityState !== "visible") return;
    this._wachAnfrage = true;
    try {
      const sperre = await navigator.wakeLock.request("screen");
      if (this._kochAn) this._wachSperre = sperre;
      else sperre.release().catch(() => {});
    } catch (e) {
      /* abgelehnt (z. B. Energiesparen): still weiter */
    } finally {
      this._wachAnfrage = false;
    }
  }

  _wachFreigeben() {
    const s = this._wachSperre;
    this._wachSperre = null;
    if (s && !s.released) s.release().catch(() => {});
  }

  // ---------------- Timer (Timer-Helfer aus den Optionen, wahlweise)

  _einkaufsliste() {
    return (this._status && this._status.einkaufsliste) || null;
  }

  _timerEntitaet() {
    return (this._status && this._status.timer) || null;
  }

  _timerZustand() {
    const t = this._timerEntitaet();
    const s = t && this._hass && this._hass.states ? this._hass.states[t] : null;
    if (!s) return null;
    const a = s.attributes || {};
    if (s.state === "active") {
      let ende = a.finishes_at ? Date.parse(a.finishes_at) : NaN;
      if (isNaN(ende)) {
        const rest = sekundenAus(a.remaining);
        const seit = Date.parse(s.last_changed || s.last_updated || "");
        if (rest != null && !isNaN(seit)) ende = seit + rest * 1000;
      }
      return { art: "active", ende };
    }
    if (s.state === "paused") return { art: "paused", rest: sekundenAus(a.remaining) };
    return { art: s.state || "idle" };
  }

  _timerBezeichnung() {
    const id = (this._status && this._status.kueche_sensor) || "sensor.recipe_kladde_kuche";
    const s = this._hass && this._hass.states ? this._hass.states[id] : null;
    return (s && s.attributes && s.attributes.timer_bezeichnung) || t("Kochbuch-Timer");
  }

  _timerAktualisieren() {
    const leiste = this._koch && this.shadowRoot.querySelector(".koch-timer");
    if (!leiste) return;
    const jetzt = Date.now();
    const z = this._timerZustand();
    let modus = null, sek = 0;
    if (z && z.art === "active" && !isNaN(z.ende)) {
      this._timerLetzt = z.ende;
      if (z.ende > jetzt) {
        modus = "laeuft";
        sek = Math.ceil((z.ende - jetzt) / 1000);
        if (this._timerUmBis && this._timerGeklingelt !== z.ende) this._timerUmBis = 0;
      } else if (this._timerGeklingelt !== z.ende) {
        this._timerUm(z.ende);
      }
    } else if (z && z.art === "paused") {
      modus = "pausiert";
      sek = z.rest || 0;
      this._timerLetzt = null;
    } else {
      // Von aktiv auf aus: abgelaufen (Ton), außer jemand hat gestoppt oder der Ablauf ist lange her.
      const l = this._timerLetzt;
      if (l && !this._timerGestoppt && this._timerGeklingelt !== l && l - jetzt < 3000 && jetzt - l < 120000) this._timerUm(l);
      this._timerLetzt = null;
      this._timerGestoppt = false;
    }
    if (!modus && this._timerUmBis > jetzt) modus = "um";
    const bez = this._timerBezeichnung();
    const schluessel = modus ? `${modus}|${bez}` : "";
    if (schluessel !== this._timerSchluessel) {
      this._timerSchluessel = schluessel;
      leiste.hidden = !modus;
      leiste.classList.toggle("um", modus === "um");
      if (modus === "um") {
        leiste.innerHTML = `<span class="zeit">00:00</span><span class="was"><b>${esc(t("Zeit ist um"))}</b>${esc(bez)}</span>
          <button data-aktion="timer-ok">${esc(t("OK"))}</button>`;
      } else if (modus) {
        leiste.innerHTML = `<span class="zeit"></span><span class="was"><b>${esc(modus === "laeuft" ? t("läuft") : t("angehalten"))}</b>${esc(bez)}</span>
          <button data-aktion="timer-stopp">${esc(t("Stopp"))}</button>`;
      } else {
        leiste.innerHTML = "";
      }
    }
    const zeit = leiste.querySelector(".zeit");
    if (zeit && modus && modus !== "um") {
      const t = uhrText(sek);
      if (zeit.textContent !== t) zeit.textContent = t;
    }
  }

  _timerUm(ende) {
    this._timerGeklingelt = ende;
    this._timerUmBis = Date.now() + 30000;
    this._ton();
  }

  async _timerStarten(minuten) {
    const k = this._koch;
    if (!k || !(minuten > 0)) return;
    this._tonFreischalten();
    try {
      await this._ws({ type: "recipe_kladde/timer", aktion: "start", rezept_id: k.rezept.id, schritt: k.seite, minuten });
      this._timerUmBis = 0;
      this._meldung(t("Timer läuft: {dauer}", { dauer: dauer(minuten) }));
    } catch (err) {
      this._meldung(fehlerText(err));
    }
    this._timerAktualisieren();
  }

  async _timerStoppen() {
    this._timerGestoppt = true;
    this._timerUmBis = 0;
    try {
      await this._ws({ type: "recipe_kladde/timer", aktion: "abbrechen" });
    } catch (err) {
      this._timerGestoppt = false;
      this._meldung(fehlerText(err));
    }
    this._timerAktualisieren();
  }

  // Browser erlauben Ton erst nach einer Berührung: jeder Tipp im Kochmodus schaltet ihn frei.
  _tonFreischalten() {
    try {
      if (!this._audio) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this._audio = new AC();
      }
      if (this._audio.state === "suspended") this._audio.resume().catch(() => {});
    } catch (e) { /* ohne Ton */ }
  }

  // Drei sanfte Töne (G5, H5, D6), ohne Audiodateien.
  _ton() {
    this._tonFreischalten();
    const ctx = this._audio;
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.05;
      [784, 988, 1175].forEach((hz, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        const t = t0 + i * 0.34;
        o.type = "sine";
        o.frequency.value = hz;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.28, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.75);
      });
    } catch (e) { /* ohne Ton */ }
  }

  // ---------------- Ereignisse

  _klick(e) {
    const weg = e.target.closest("a[data-weg]");
    if (weg) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      if (weg.dataset.filter) this._filter = weg.dataset.filter;
      else if (weg.dataset.weg === BASIS && this._aktKey === "uebersicht") return;
      this._gehe(weg.dataset.weg);
      return;
    }
    if (this._koch) {
      this._tonFreischalten();
      // Ein Wischen mit der Maus endet sonst als Klick auf einem Knopf.
      if (this._gewischt && Date.now() - this._gewischt < 400) { this._gewischt = 0; return; }
    }
    const el = e.target.closest("[data-aktion]");
    if (!el) return;
    const aktion = el.dataset.aktion;
    if (aktion === "schleier") {
      if (e.target === el) this._schichtSchliessen(null);
      return;
    }
    const i = el.dataset.i != null ? Number(el.dataset.i) : null;
    const f = this._form;
    switch (aktion) {
      case "neu-laden": this._routeAnwenden(true); break;
      case "filter": {
        const nav = this.shadowRoot.querySelector(".laschen");
        const x = nav ? nav.scrollLeft : 0;
        this._filter = el.dataset.wert;
        this._uebersichtZeichnen(this.shadowRoot.querySelector(".ansicht"));
        const neu = this.shadowRoot.querySelector(".laschen");
        if (neu) neu.scrollLeft = x;
        break;
      }
      case "foto-ablegen": this._ablageZeigen(); break;
      case "portion": {
        const n = Math.round((this._portionen + Number(el.dataset.wert)) * 2) / 2;
        if (n > 0) { this._portionen = n; this.shadowRoot.querySelector(".zutaten-spalte").innerHTML = this._zutatenHtml(); }
        break;
      }
      case "portion-zurueck":
        this._portionen = this._rezept.portionen.menge;
        this.shadowRoot.querySelector(".zutaten-spalte").innerHTML = this._zutatenHtml();
        break;
      case "bild-gross": {
        const quelle = this._form ? this._form.bilder : (this._rezept && this._rezept.bilder) || [];
        const b = quelle.find((x) => String(x.id) === el.dataset.bild);
        if (b) this._bilderZeigen([b], this._form ? t("Vorlage") : this._rezept.titel || t("Bild"));
        break;
      }
      // Küche (Stufe 2)
      case "kochmodus": {
        const r = this._rezept;
        if (!r) break;
        this._kochWunsch = { id: r.id, portionen: this._portionen };
        this._kochHerkunft = this._aktKey;
        this._gehe(`${BASIS}/kochen/${r.id}${this._portionen ? `?portionen=${encodeURIComponent(this._portionen)}` : ""}`);
        break;
      }
      case "einkaufsliste": this._einkaufZeigen(); break;
      case "einkauf-portion": this._einkaufPortion(Number(el.dataset.wert)); break;
      case "einkauf-senden": this._einkaufSenden(); break;
      case "drucken": this._drucken(); break;
      case "koch-zurueck": this._kochSeite(this._koch.seite - 1); break;
      case "koch-weiter": this._kochSeite(this._koch.seite + 1); break;
      case "koch-seite": this._kochSeite(Number(el.dataset.wert)); break;
      case "koch-ende": this._kochBeenden(); break;
      case "koch-zutat": {
        const ab = this._koch.ab;
        if (ab.has(i)) ab.delete(i); else ab.add(i);
        el.classList.toggle("ab", ab.has(i));
        el.setAttribute("aria-pressed", String(ab.has(i)));
        break;
      }
      case "koch-portion": {
        const k = this._koch;
        const n = Math.round((k.portionen + Number(el.dataset.wert)) * 2) / 2;
        if (n > 0) { k.portionen = n; this._kochInhaltZeichnen(); }
        break;
      }
      case "timer-start": this._timerStarten(Number(el.dataset.wert)); break;
      case "timer-stopp": this._timerStoppen(); break;
      case "timer-ok": this._timerUmBis = 0; this._timerAktualisieren(); break;
      case "originale": this._bilderZeigen((this._rezept.bilder || []).filter((b) => b.art === "original"), bildartName("original")); break;
      case "gekocht": this._gekocht(); break;
      case "bestaetigen": this._bestaetigen(); break;
      case "papierkorb": this._inPapierkorb(Number(el.dataset.id), el.dataset.titel || t("Ohne Titel")); break;
      case "wiederherstellen": this._wiederherstellen(Number(el.dataset.id)); break;
      case "loeschen": this._loeschen(Number(el.dataset.id), el.dataset.titel || t("Ohne Titel")); break;
      case "antwort": this._schichtSchliessen(el.dataset.wert); break;
      case "schliessen": this._schichtSchliessen(null); break;
      case "zum-eingang": this._schichtSchliessen(null); this._gehe(`${BASIS}/eingang`); break;
      case "ki-auslesen": this._kiAuslesen(Number(el.dataset.id), el); break;
      case "ki-text": this._kiTextZeigen(); break;
      case "ki-text-senden": this._kiTextSenden(el); break;
      case "ablegen": this._ablegen(); break;
      case "ablage-weg": if (this._ablage) { this._ablage.neu.splice(i, 1); this._ablageZeichnen(); } break;
      // Dialog
      case "schritt": this._schrittWechseln(Number(el.dataset.wert)); break;
      case "zurueck-schritt": this._schrittWechseln(f.schritt - 1); break;
      case "weiter-schritt": this._schrittWechseln(f.schritt + 1); break;
      case "abbrechen": this._abbrechen(); break;
      case "speichern": this._speichern(el.dataset.wert); break;
      case "zutat-neu": {
        const letzte = f.zutaten[f.zutaten.length - 1];
        f.zutaten.push(leereZutat(letzte ? letzte.gruppe : ""));
        this._listeNeuZeichnen();
        const felder = this.shadowRoot.querySelectorAll('.zzeile [data-f$=".menge"]');
        if (felder.length) felder[felder.length - 1].focus();
        break;
      }
      case "zutat-weg": f.zutaten.splice(i, 1); if (!f.zutaten.length) f.zutaten.push(leereZutat()); f.fehler = {}; f.geaendert = true; this._listeNeuZeichnen(); break;
      case "zutat-hoch": this._verschieben(f.zutaten, i, -1); break;
      case "zutat-runter": this._verschieben(f.zutaten, i, 1); break;
      case "einfuegen": this._einfuegen(); break;
      case "schritt-neu": {
        f.schritte.push(leererSchritt());
        this._listeNeuZeichnen();
        const felder = this.shadowRoot.querySelectorAll(".szeile textarea");
        if (felder.length) felder[felder.length - 1].focus();
        break;
      }
      case "schritt-weg": f.schritte.splice(i, 1); if (!f.schritte.length) f.schritte.push(leererSchritt()); f.fehler = {}; f.geaendert = true; this._listeNeuZeichnen(); break;
      case "schritt-hoch": this._verschieben(f.schritte, i, -1); break;
      case "schritt-runter": this._verschieben(f.schritte, i, 1); break;
      case "bild-entfernen": {
        const id = Number(el.dataset.id);
        const k = f.entfernen.indexOf(id);
        if (k >= 0) f.entfernen.splice(k, 1); else f.entfernen.push(id);
        f.geaendert = true;
        this._bilderListeAktualisieren();
        break;
      }
      case "neu-weg": f.neu.splice(i, 1); this._bilderListeAktualisieren(); break;
      case "notiz-weg": f.notizen.splice(i, 1); f.geaendert = true; this._listeNeuZeichnen(); break;
      case "notiz-neu": {
        const text = f.neueNotiz.trim();
        if (!text) break;
        f.notizen.push({ person: (this._hass.user && this._hass.user.name) || "", text, datum: heute() });
        f.neueNotiz = "";
        f.geaendert = true;
        this._listeNeuZeichnen();
        break;
      }
      default: break;
    }
  }

  _eingabe(e) {
    const t = e.target;
    if (t.matches(".suche input")) {
      this._suchtext = t.value;
      clearTimeout(this._suchTimer);
      this._suchTimer = setTimeout(() => this._suchen(), 300);
      return;
    }
    if (t.matches("[data-ablage-titel]") && this._ablage) {
      this._ablage.titel = t.value;
      return;
    }
    if (t.dataset.f && this._form && t.type !== "checkbox" && t.tagName !== "SELECT") {
      this._setzeFeld(t.dataset.f, t.value);
      if (t.classList.contains("fehlerhaft") && !this._form.fehler[t.dataset.f]) t.classList.remove("fehlerhaft");
      const tm = /^(schritte\.(\d+))\.temperatur$/.exec(t.dataset.f);
      const box = tm && this.shadowRoot.querySelector(`[data-temp="${tm[1]}"]`);
      if (box) box.textContent = temperaturHinweis(this._einst, this._form.schritte[Number(tm[2])]);
    }
  }

  _aenderung(e) {
    const t = e.target;
    if (t.dataset.einkauf != null && this._einkauf) {
      const ek = this._einkauf, nr = Number(t.dataset.einkauf);
      if (t.checked) ek.auswahl.add(nr); else ek.auswahl.delete(nr);
      this._einkaufKnopf();
      return;
    }
    if (t.dataset.einkaufZiel != null && this._einkauf) {
      this._einkauf.ziel = t.value;
      return;
    }
    if (t.dataset.datei) {
      const dateien = Array.from(t.files || []);
      t.value = "";
      if (!dateien.length) return;
      if (t.dataset.datei === "ablage" && this._ablage) {
        this._dateienHochladen(dateien, this._ablage.neu, "original", () => this._ablageZeichnen());
      } else if (this._form) {
        const f = this._form;
        f.geaendert = true;
        const art = f.status === "eingang" ? "original" : "gericht";
        this._dateienHochladen(dateien, f.neu, art, () => { if (this._form === f) this._bilderListeAktualisieren(); });
      }
      return;
    }
    if (t.dataset.neuArt != null && this._form) {
      const b = this._form.neu[Number(t.dataset.neuArt)];
      if (b) b.art = t.value;
      return;
    }
    if (t.dataset.geraet && this._form) {
      const f = this._form;
      const name = t.dataset.geraet;
      f.geraete = f.geraete.filter((g) => g !== name);
      if (t.checked) f.geraete.push(name);
      f.geaendert = true;
      return;
    }
    if (!t.dataset.f || !this._form) return;
    const pfad = t.dataset.f;
    if (t.type === "checkbox") { this._setzeFeld(pfad, t.checked); return; }
    if (t.tagName !== "SELECT") return;
    this._setzeFeld(pfad, t.value);
    const m = /^schritte\.(\d+)\.(geraet|ruehrelement|aufsatz|betriebsart|stufe)$/.exec(pfad);
    if (m) {
      const s = this._form.schritte[Number(m[1])];
      if (m[2] === "betriebsart") {
        const info = betriebsartInfo(this._einst, s.geraet, s.betriebsart);
        if (info && istZahl(info.vorschlag_c) && !String(s.temperatur).trim()) s.temperatur = zahlDe(info.vorschlag_c, 0);
      }
      if (m[2] === "stufe") {
        const def = (this._einst.geraete || []).find((d) => d.name === s.geraet) || {};
        const info = (def.stufen_info || []).find((x) => x && x.name === s.stufe);
        if (info && istZahl(info.temperatur_c) && !String(s.temperatur).trim()) s.temperatur = zahlDe(info.temperatur_c, 0);
      }
      if (m[2] === "ruehrelement" && s.ruehrelement) { s.aufsatz = ""; s.einsatz = ""; }
      if (m[2] === "aufsatz") { s.einsatz = ""; if (s.aufsatz) s.ruehrelement = ""; }
      if (m[2] === "aufsatz" || m[2] === "ruehrelement") delete this._form.fehler[`schritte.${m[1]}.ruehrelement`];
      this._listeNeuZeichnen();
    } else if (t.classList.contains("fehlerhaft")) {
      t.classList.remove("fehlerhaft");
    }
  }
}

if (!customElements.get("recipe-kladde-panel")) {
  customElements.define("recipe-kladde-panel", KochbuchPanel);
}
