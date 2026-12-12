/**
 * KSK Zagrebačke pahuljice – sinkronizacija registra s portalom (zagrebsnowflakes.web.app)
 *
 * Kopira aktivne članove iz lista „Aktivni članovi” ove Google tablice u Firestore
 * (kolekcija `registar`, projekt pahuljice-4c640). Skripta radi pod Google računom
 * vlasnika tablice, pa taj račun mora imati pristup Firebase projektu (vlasnik projekta
 * ili uloga „Cloud Datastore User”). Ne koristi ključeve ni lozinke.
 *
 * Što radi:
 *  - čita list po nazivima stupaca u 1. retku (redoslijed stupaca nije bitan),
 *  - uzima samo redove sa statusom „aktivan”,
 *  - upisuje/ažurira zapise u `registar/k<šifra>` (polje `ekipe` se NE dira – ekipe se vode na portalu),
 *  - briše s portala zapise kojih više nema među aktivnima (ispisani).
 *
 * Postavljanje: vidi UPUTE na dnu datoteke.
 */

const PROJEKT = 'pahuljice-4c640';
const LIST = 'Aktivni članovi';
const BAZA = `https://firestore.googleapis.com/v1/projects/${PROJEKT}/databases/(default)/documents`;

// naziv stupca u tablici (malim slovima, bez razmaka na krajevima) -> polje na portalu
const STUPCI = {
  'šifra': 'sifra',
  'kategorija članstva': 'kategorija',
  'status članstva': 'status',
  'prezime': 'prezime',
  'ime': 'ime',
  'datum rođenja': 'datumRodjenja',
  'oib': 'oib',
  'datum pristupanja/ registracije': 'datumPristupanja',
  'adresa stanovanja': 'adresa',
  'poštanski broj': 'postanskiBroj',
  'mjesto': 'mjesto',
  'ime i prezime majke': 'majka',
  'mobitel - majka': 'majkaMob',
  'e-mail - majka': 'majkaEmail',
  'ime i prezime oca': 'otac',
  'mobitel - otac': 'otacMob',
  'e-mail - otac': 'otacEmail',
  'mobitel - klizačica': 'mob',
  'e-mail - klizačica': 'email',
};
const POLJA = Object.values(STUPCI);
const VELIKA_SLOVA = ['prezime', 'ime', 'mjesto', 'majka', 'otac'];
const DATUMI = ['datumRodjenja', 'datumPristupanja'];
const EMAILOVI = ['majkaEmail', 'otacEmail', 'email'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Portal')
    .addItem('Pošalji registar na portal', 'posaljiRegistar')
    .addItem('Uključi automatsko slanje (svaki sat)', 'ukljuciAutomatski')
    .addItem('Isključi automatsko slanje', 'iskljuciAutomatski')
    .addToUi();
}

function posaljiRegistar() {
  const rez = sinkroniziraj_();
  const poruka = `Registar je poslan na portal.\nAžurirano: ${rez.upisano}\nUklonjeno (više nisu aktivni): ${rez.obrisano}` +
    (rez.preskoceno ? `\nPreskočeno (nema šifre ili prezimena): ${rez.preskoceno}` : '');
  try { SpreadsheetApp.getUi().alert(poruka); } catch (e) { console.log(poruka); }
}

function automatskiPosalji() { // poziva ga okidač; bez prozora s porukom
  const rez = sinkroniziraj_();
  console.log(JSON.stringify(rez));
}

function ukljuciAutomatski() {
  iskljuciAutomatski();
  ScriptApp.newTrigger('automatskiPosalji').timeBased().everyHours(1).create();
  SpreadsheetApp.getUi().alert('Automatsko slanje je uključeno – registar se šalje na portal svaki sat.');
}

function iskljuciAutomatski() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'automatskiPosalji')
    .forEach(t => ScriptApp.deleteTrigger(t));
}

// ---------------------------------------------------------------------------

function sinkroniziraj_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(LIST);
  if (!sh) throw new Error(`Nema lista „${LIST}”.`);
  const vrijednosti = sh.getDataRange().getValues();
  const zaglavlje = vrijednosti[0].map(h => String(h || '').replace(/\s+/g, ' ').trim().toLowerCase());
  const idx = {};
  zaglavlje.forEach((h, i) => { if (STUPCI[h] && idx[STUPCI[h]] === undefined) idx[STUPCI[h]] = i; });
  ['sifra', 'status', 'prezime'].forEach(p => {
    if (idx[p] === undefined) throw new Error(`U 1. retku nema stupca za „${p}”. Provjerite nazive stupaca.`);
  });

  const aktivni = {};
  let preskoceno = 0;
  for (let r = 1; r < vrijednosti.length; r++) {
    const red = vrijednosti[r];
    if (cisti_(red[idx.status]).toLowerCase() !== 'aktivan') continue;
    const zapis = {};
    POLJA.forEach(p => { zapis[p] = idx[p] === undefined ? '' : vrijednost_(p, red[idx[p]]); });
    const sifra = zapis.sifra.replace(/\.0+$/, '').replace(/\D/g, '');
    if (!sifra || !zapis.prezime) { preskoceno++; continue; }
    zapis.sifra = sifra;
    aktivni['k' + ('000' + sifra).slice(-Math.max(3, sifra.length))] = zapis;
  }

  // upis u serijama (najviše 500 promjena po pozivu)
  const pisanja = Object.keys(aktivni).map(id => ({
    update: { name: `projects/${PROJEKT}/databases/(default)/documents/registar/${id}`, fields: polja_(aktivni[id]) },
    updateMask: { fieldPaths: POLJA }, // „ekipe” se ne mijenja
  }));

  // zapisi na portalu kojih više nema među aktivnima
  const postojeci = popisDokumenata_();
  const zaBrisanje = postojeci.filter(id => !aktivni[id]);
  zaBrisanje.forEach(id => pisanja.push({ delete: `projects/${PROJEKT}/databases/(default)/documents/registar/${id}` }));

  for (let i = 0; i < pisanja.length; i += 400) {
    poziv_('post', `${BAZA}:commit`, { writes: pisanja.slice(i, i + 400) });
  }
  return { upisano: Object.keys(aktivni).length, obrisano: zaBrisanje.length, preskoceno };
}

function popisDokumenata_() {
  const ids = [];
  let token = '';
  do {
    const url = `${BAZA}/registar?pageSize=300&mask.fieldPaths=sifra` + (token ? `&pageToken=${encodeURIComponent(token)}` : '');
    const odg = poziv_('get', url);
    (odg.documents || []).forEach(d => ids.push(d.name.split('/').pop()));
    token = odg.nextPageToken || '';
  } while (token);
  return ids;
}

function poziv_(metoda, url, tijelo) {
  const opcije = {
    method: metoda,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true,
  };
  if (tijelo) { opcije.contentType = 'application/json'; opcije.payload = JSON.stringify(tijelo); }
  const odg = UrlFetchApp.fetch(url, opcije);
  const kod = odg.getResponseCode();
  if (kod >= 300) {
    if (kod === 403) throw new Error('Pristup Firestoreu odbijen (403). Račun pod kojim radi skripta mora imati pristup Firebase projektu ' + PROJEKT + '.');
    throw new Error(`Firestore je vratio grešku ${kod}: ${odg.getContentText().slice(0, 300)}`);
  }
  return JSON.parse(odg.getContentText() || '{}');
}

function polja_(zapis) {
  const f = {};
  POLJA.forEach(p => { f[p] = { stringValue: zapis[p] || '' }; });
  return f;
}

function cisti_(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
}

function vrijednost_(polje, v) {
  if (DATUMI.includes(polje)) return datum_(v);
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Zagreb', 'dd.MM.yyyy.');
  if (typeof v === 'number' && Number.isInteger(v)) v = String(v);
  let s = cisti_(v);
  if (EMAILOVI.includes(polje)) return s.toLowerCase();
  if (VELIKA_SLOVA.includes(polje)) return veliko_(s);
  return s;
}

function datum_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Zagreb', 'dd.MM.yyyy.');
  if (typeof v === 'number') { // serijski broj datuma
    const d = new Date(Math.round((v - 25569) * 86400000));
    return Utilities.formatDate(d, 'UTC', 'dd.MM.yyyy.');
  }
  const s = cisti_(v);
  const m = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(s);
  return m ? `${('0' + m[1]).slice(-2)}.${('0' + m[2]).slice(-2)}.${m[3]}.` : s;
}

function veliko_(s) { // „HORVAT ANA” -> „Horvat Ana”; mješovito pisanje ostaje kakvo jest
  return s.split(' ').map(w => (w === w.toUpperCase() || w === w.toLowerCase()) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w).join(' ');
}

/* =============================== UPUTE ===============================
 1. Otvorite Google tablicu s registrom (onu u kojoj je list „Aktivni članovi”).
 2. Proširenja (Extensions) → Apps Script.
 3. Obrišite sve u datoteci Code.gs i zalijepite ovu cijelu datoteku. Spremite (Ctrl+S).
 4. Lijevo kliknite zupčanik „Postavke projekta” (Project Settings) i uključite
    „Prikaži datoteku manifesta appsscript.json u uređivaču”.
 5. Vratite se u Uređivač, otvorite appsscript.json i zamijenite sadržaj datotekom
    appsscript.json iz iste mape repozitorija. Spremite.
 6. Gore odaberite funkciju „posaljiRegistar” i kliknite Pokreni (Run).
    Google će tražiti dopuštenje: odaberite račun → Napredno (Advanced) → Idi na projekt → Dopusti.
 7. Vratite se u tablicu i osvježite je: pojavit će se izbornik „Portal”.
    „Pošalji registar na portal” šalje odmah; „Uključi automatsko slanje” šalje svaki sat.
 ===================================================================== */
