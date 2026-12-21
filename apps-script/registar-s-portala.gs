/**
 * KSK Zagrebačke pahuljice – preuzimanje registra s portala u Google tablicu
 *
 * Smjer: portal (Firestore, kolekcija `registar`) → ova tablica.
 * Portal je glavna evidencija; tablica je kopija za pregled, filtriranje i ispis.
 * Skripta svaki put iznova ispuni list „Registar (portal)” – ne dira druge listove.
 * Radi pod Google računom vlasnika tablice, koji mora imati pristup Firebase projektu.
 *
 * NE koristiti zajedno sa starom skriptom registar-sync.gs (tablica → portal).
 */

const PROJEKT = 'pahuljice-4c640';
const LIST = 'Registar (portal)';
const BAZA = `https://firestore.googleapis.com/v1/projects/${PROJEKT}/databases/(default)/documents`;

const STUPCI = [
  ['Šifra', 'sifra'], ['Status', 'status'], ['Prezime', 'prezime'], ['Ime', 'ime'], ['Ekipe', 'ekipe'],
  ['Datum rođenja', 'datumRodjenja'], ['OIB', 'oib'], ['Član od', 'datumPristupanja'], ['Ispisan/a', 'datumPrestanka'],
  ['Kategorija', 'kategorija'], ['Adresa', 'adresa'], ['Poštanski broj', 'postanskiBroj'], ['Mjesto', 'mjesto'],
  ['Majka', 'majka'], ['Mobitel – majka', 'majkaMob'], ['E-mail – majka', 'majkaEmail'],
  ['Otac', 'otac'], ['Mobitel – otac', 'otacMob'], ['E-mail – otac', 'otacEmail'],
  ['Mobitel – klizačica', 'mob'], ['E-mail – klizačica', 'email'],
];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Portal')
    .addItem('Preuzmi registar s portala', 'preuzmiRegistar')
    .addItem('Uključi automatsko preuzimanje (svaki sat)', 'ukljuciAutomatski')
    .addItem('Isključi automatsko preuzimanje', 'iskljuciAutomatski')
    .addToUi();
}

function preuzmiRegistar() {
  const n = preuzmi_();
  try { SpreadsheetApp.getUi().alert(`Preuzeto s portala: ${n} zapisa (list „${LIST}”).`); } catch (e) { console.log(n); }
}
function automatskiPreuzmi() { console.log('Preuzeto: ' + preuzmi_()); }

function ukljuciAutomatski() {
  iskljuciAutomatski();
  ScriptApp.newTrigger('automatskiPreuzmi').timeBased().everyHours(1).create();
  SpreadsheetApp.getUi().alert('Automatsko preuzimanje je uključeno – tablica se osvježava s portala svaki sat.');
}
function iskljuciAutomatski() {
  ScriptApp.getProjectTriggers()
    .filter(t => ['automatskiPreuzmi', 'automatskiPosalji'].includes(t.getHandlerFunction()))   // gasi i staru sinkronizaciju
    .forEach(t => ScriptApp.deleteTrigger(t));
}

function preuzmi_() {
  const docs = [];
  let token = '';
  do {
    const url = `${BAZA}/registar?pageSize=300` + (token ? `&pageToken=${encodeURIComponent(token)}` : '');
    const odg = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
    if (odg.getResponseCode() === 403) throw new Error('Pristup Firestoreu odbijen (403). Račun vlasnika tablice mora imati pristup Firebase projektu ' + PROJEKT + '.');
    if (odg.getResponseCode() >= 300) throw new Error('Firestore greška ' + odg.getResponseCode() + ': ' + odg.getContentText().slice(0, 300));
    const j = JSON.parse(odg.getContentText() || '{}');
    (j.documents || []).forEach(d => docs.push(d.fields || {}));
    token = j.nextPageToken || '';
  } while (token);

  const val = (f, k) => {
    const v = f[k];
    if (!v) return '';
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(x => x.stringValue || '').join(', ');
    return v.stringValue ?? v.integerValue ?? v.doubleValue ?? '';
  };
  const redovi = docs.map(f => STUPCI.map(([, k]) => String(val(f, k))));
  const sort = s => String(s).toLowerCase();
  redovi.sort((a, b) => (a[1] === b[1] ? 0 : a[1] === 'aktivan' ? -1 : b[1] === 'aktivan' ? 1 : 0) || sort(a[2]).localeCompare(sort(b[2]), 'hr') || sort(a[3]).localeCompare(sort(b[3]), 'hr'));

  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(LIST) || ss.insertSheet(LIST);
  sh.clearContents();
  const sve = [STUPCI.map(([h]) => h)].concat(redovi);
  const rng = sh.getRange(1, 1, sve.length, STUPCI.length);
  rng.setNumberFormat('@');               // sve kao tekst (OIB, šifre, telefoni)
  rng.setValues(sve);
  sh.getRange(1, 1, 1, STUPCI.length).setFontWeight('bold').setBackground('#0b2e59').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.getRange(1, STUPCI.length + 2).setValue('Osvježeno s portala: ' + Utilities.formatDate(new Date(), 'Europe/Zagreb', 'dd.MM.yyyy. HH:mm')).setFontStyle('italic');
  return redovi.length;
}

/* =============================== UPUTE ===============================
 1. U Google tablici: Proširenja → Apps Script. Ako je ondje stara skripta (registar-sync.gs),
    obrišite cijeli sadržaj Code.gs i zalijepite ovu datoteku. Spremite.
 2. appsscript.json ostaje isti (isti dopuštenja).
 3. Odaberite funkciju „iskljuciAutomatski” → Pokreni (gasi i staro automatsko slanje).
 4. Odaberite „preuzmiRegistar” → Pokreni (prvi put traži dopuštenje).
 5. Osvježite tablicu: izbornik „Portal” → „Uključi automatsko preuzimanje (svaki sat)”.
 ===================================================================== */
