/**
 * KSK Zagrebačke pahuljice – registar iz Google tablice na portal (zagrebsnowflakes.web.app)
 *
 * GLAVNA EVIDENCIJA JE OVA GOOGLE TABLICA. Portal registar samo prikazuje.
 *
 * Skripta šalje u Firestore (projekt pahuljice-4c640, kolekcija `registar`):
 *  - list „Aktivni članovi”  (status iz stupca „Status članstva”, ekipe iz stupca „Ekipa”),
 *  - list „Ispisani i prazni” (status „neaktivan”, s datumom prestanka – za pregled upisanih/ispisanih).
 * Šalju se samo promijenjeni redovi; zapisi kojih više nema u tablici brišu se s portala.
 *
 * Radi pod Google računom koji je uključio automatsko slanje – taj račun mora imati pristup
 * Firebase projektu (vlasnik projekta). Ne koristi ključeve ni lozinke.
 *
 * Postavljanje: UPUTE na dnu datoteke.
 */

const PROJEKT = 'pahuljice-4c640';
const DOC = `projects/${PROJEKT}/databases/(default)/documents`;
const BAZA = `https://firestore.googleapis.com/v1/${DOC}`;
const LIST_AKTIVNI = 'Aktivni članovi';
const LIST_ISPISANI = 'Ispisani i prazni';

// naziv stupca u 1. retku (malim slovima) -> polje na portalu
const STUPCI = {
  'šifra': 'sifra',
  'kategorija članstva': 'kategorija',
  'status članstva': 'status',
  'prezime': 'prezime',
  'ime': 'ime',
  'datum rođenja': 'datumRodjenja',
  'oib': 'oib',
  'datum pristupanja/ registracije': 'datumPristupanja',
  'datum pristupanja': 'datumPristupanja',
  'datum prestanka članstva': 'datumPrestanka',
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
  'ekipa': 'ekipe',
  'ekipe': 'ekipe',
};
const POLJA = ['sifra', 'kategorija', 'status', 'prezime', 'ime', 'datumRodjenja', 'oib', 'datumPristupanja', 'datumPrestanka',
  'adresa', 'postanskiBroj', 'mjesto', 'majka', 'majkaMob', 'majkaEmail', 'otac', 'otacMob', 'otacEmail', 'mob', 'email'];
const EKIPE = ['Seniorke', 'Juniorke', 'Mlađe juniorke', 'Kadetkinje A', 'Kadetkinje B', 'Kadetkinje C', 'Sinkro škola', 'Mixed age'];
const VELIKA_SLOVA = ['prezime', 'ime', 'mjesto', 'majka', 'otac'];
const EMAILOVI = ['majkaEmail', 'otacEmail', 'email'];

// ---------------------------------------------------------------- izbornik i okidači

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Portal')
    .addItem('Pošalji promjene na portal sada', 'posaljiRegistar')
    .addItem('Uključi automatsko slanje (svakih 10 min)', 'ukljuciAutomatski')
    .addItem('Isključi automatsko slanje', 'iskljuciAutomatski')
    .addSeparator()
    .addItem('Pošalji cijeli registar ponovno', 'posaljiSve')
    .addToUi();
}

function posaljiRegistar() { poruka_(sinkroniziraj_(false)); }
function posaljiSve() { poruka_(sinkroniziraj_(true)); }

function automatskiPosalji() { // poziva ga okidač
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try { console.log(JSON.stringify(sinkroniziraj_(false))); } finally { lock.releaseLock(); }
}

function ukljuciAutomatski() {
  iskljuciAutomatski();
  ScriptApp.newTrigger('automatskiPosalji').timeBased().everyMinutes(10).create();
  const rez = sinkroniziraj_(false);
  SpreadsheetApp.getUi().alert('Automatsko slanje je uključeno – promjene u tablici stižu na portal najkasnije za 10 minuta.\n\n' + opis_(rez));
}

function iskljuciAutomatski() {
  ScriptApp.getProjectTriggers()
    .filter(t => ['automatskiPosalji'].includes(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
}

function poruka_(rez) {
  const t = opis_(rez);
  try { SpreadsheetApp.getUi().alert(t); } catch (e) { console.log(t); }
}
function opis_(r) {
  return `Aktivnih: ${r.aktivnih}, ispisanih: ${r.ispisanih}\nPoslano promjena: ${r.upisano}, uklonjeno s portala: ${r.obrisano}` +
    (r.preskoceno.length ? `\nPreskočeno (nema šifre ili prezimena, ili dvostruka šifra): ${r.preskoceno.length}\n– ${r.preskoceno.slice(0, 15).join('\n– ')}` : '') +
    (r.nepoznateEkipe.length ? `\nNepoznat naziv ekipe: ${r.nepoznateEkipe.slice(0, 10).join('; ')}` : '');
}

// ---------------------------------------------------------------- sinkronizacija

function sinkroniziraj_(sve) {
  const ss = SpreadsheetApp.getActive();
  const zapisi = {};
  const preskoceno = [], nepoznateEkipe = [];
  let aktivnih = 0, ispisanih = 0;

  procitaj_(ss.getSheetByName(LIST_AKTIVNI), false, zapisi, preskoceno, nepoznateEkipe).forEach(() => aktivnih++);
  procitaj_(ss.getSheetByName(LIST_ISPISANI), true, zapisi, preskoceno, nepoznateEkipe).forEach(() => ispisanih++);

  // otisci zadnjeg slanja (id -> sažetak sadržaja)
  const prije = sve ? null : ucitajOtiske_();
  const sada = {};
  const pisanja = [];
  Object.keys(zapisi).forEach(id => {
    const o = otisak_(zapisi[id]);
    sada[id] = o;
    if (!prije || prije[id] !== o) {
      pisanja.push({ update: { name: `${DOC}/registar/${id}`, fields: polja_(zapisi[id]) } });
    }
  });

  // brisanje: što je bilo poslano, a više nije u tablici (pri prvom/punom slanju: sve na portalu što nije u tablici)
  const ranije = prije ? Object.keys(prije) : popisDokumenata_('registar');
  const zaBrisanje = ranije.filter(id => !zapisi[id]);
  zaBrisanje.forEach(id => pisanja.push({ delete: `${DOC}/registar/${id}` }));

  if (pisanja.length) {
    pisanja.push({ update: { name: `${DOC}/meta/registar`, fields: {
      sinkronizirano: { timestampValue: new Date().toISOString() },
      aktivnih: { integerValue: String(aktivnih) }, ispisanih: { integerValue: String(ispisanih) },
      tablica: { stringValue: ss.getUrl() } } } });
  }
  for (let i = 0; i < pisanja.length; i += 400) poziv_('post', `${BAZA}:commit`, { writes: pisanja.slice(i, i + 400) });
  spremiOtiske_(sada);
  return { aktivnih, ispisanih, upisano: pisanja.length ? pisanja.length - zaBrisanje.length - 1 : 0, obrisano: zaBrisanje.length, preskoceno, nepoznateEkipe };
}

function procitaj_(sh, ispisani, zapisi, preskoceno, nepoznateEkipe) {
  const ids = [];
  if (!sh) return ids;
  const v = sh.getDataRange().getValues();
  if (!v.length) return ids;
  const zag = v[0].map(h => cisti_(h).toLowerCase());
  const idx = {};
  zag.forEach((h, i) => { const p = STUPCI[h]; if (p && idx[p] === undefined) idx[p] = i; });
  ['sifra', 'prezime'].forEach(p => {
    if (idx[p] === undefined) throw new Error(`List „${sh.getName()}”: u 1. retku nema stupca za „${p}”.`);
  });
  for (let r = 1; r < v.length; r++) {
    const red = v[r];
    const z = {};
    POLJA.forEach(p => { z[p] = idx[p] === undefined ? '' : vrijednost_(p, red[idx[p]]); });
    const sifra = z.sifra.replace(/\.0+$/, '').replace(/\D/g, '');
    if (!z.prezime && !z.ime) continue;
    if (!sifra || !z.prezime) { preskoceno.push(`${sh.getName()} r.${r + 1}: ${z.prezime} ${z.ime}`.trim()); continue; }
    z.sifra = sifra.length < 3 ? ('000' + sifra).slice(-3) : sifra;
    const id = 'k' + z.sifra;
    if (ispisani) {
      z.status = 'neaktivan';
    } else {
      z.status = (z.status || 'aktivan').toLowerCase();
    }
    // ekipe
    const ek = idx.ekipe === undefined ? '' : cisti_(red[idx.ekipe]);
    z.ekipe = ek ? ek.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).map(s => {
      const n = EKIPE.find(e => e.toLowerCase() === s.toLowerCase());
      if (!n) nepoznateEkipe.push(`${z.prezime} ${z.ime}: „${s}”`);
      return n || s;
    }) : [];
    if (zapisi[id]) { // ista šifra: aktivni imaju prednost, među ispisanima vrijedi prvi
      if (ispisani) continue;
      preskoceno.push(`${sh.getName()} r.${r + 1}: šifra ${z.sifra} već postoji`);
      continue;
    }
    zapisi[id] = z;
    ids.push(id);
  }
  return ids;
}

// ---------------------------------------------------------------- pomoćne

function otisak_(z) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(z), Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(b).slice(0, 10);
}
function ucitajOtiske_() {
  const p = PropertiesService.getScriptProperties();
  const n = Number(p.getProperty('otisci_n') || 0);
  if (!n) return null;
  let s = '';
  for (let i = 0; i < n; i++) s += p.getProperty('otisci_' + i) || '';
  try { return JSON.parse(s); } catch (e) { return null; }
}
function spremiOtiske_(m) {
  const p = PropertiesService.getScriptProperties();
  const s = JSON.stringify(m), dio = 8000, n = Math.ceil(s.length / dio);
  const o = { otisci_n: String(n) };
  for (let i = 0; i < n; i++) o['otisci_' + i] = s.slice(i * dio, (i + 1) * dio);
  p.setProperties(o);
}

function popisDokumenata_(kolekcija) {
  const ids = [];
  let token = '';
  do {
    const url = `${BAZA}/${kolekcija}?pageSize=300&mask.fieldPaths=sifra` + (token ? `&pageToken=${encodeURIComponent(token)}` : '');
    const odg = poziv_('get', url);
    (odg.documents || []).forEach(d => ids.push(d.name.split('/').pop()));
    token = odg.nextPageToken || '';
  } while (token);
  return ids;
}

function poziv_(metoda, url, tijelo) {
  const opcije = { method: metoda, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (tijelo) { opcije.contentType = 'application/json'; opcije.payload = JSON.stringify(tijelo); }
  const odg = UrlFetchApp.fetch(url, opcije);
  const kod = odg.getResponseCode();
  if (kod >= 300) {
    if (kod === 403) throw new Error('Pristup Firestoreu odbijen (403). Google račun pod kojim radi skripta mora biti vlasnik Firebase projekta ' + PROJEKT + '.');
    throw new Error(`Firestore je vratio grešku ${kod}: ${odg.getContentText().slice(0, 300)}`);
  }
  return JSON.parse(odg.getContentText() || '{}');
}

function polja_(z) {
  const f = {};
  POLJA.forEach(p => { f[p] = { stringValue: z[p] || '' }; });
  f.ekipe = { arrayValue: { values: (z.ekipe || []).map(e => ({ stringValue: e })) } };
  return f;
}

function cisti_(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function vrijednost_(polje, v) {
  if (polje.startsWith('datum')) return datum_(v);
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Zagreb', 'dd.MM.yyyy.');
  if (typeof v === 'number' && Number.isInteger(v)) v = String(v);
  let s = cisti_(v).replace(/^'+/, '');
  if (polje === 'oib' && /^\d{1,10}$/.test(s)) s = ('00000000000' + s).slice(-11); // vodeće nule
  if (EMAILOVI.includes(polje)) return s.toLowerCase();
  if (VELIKA_SLOVA.includes(polje)) return veliko_(s);
  return s;
}

function datum_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Zagreb', 'dd.MM.yyyy.');
  if (typeof v === 'number' && v > 20000 && v < 60000) {
    return Utilities.formatDate(new Date(Math.round((v - 25569) * 86400000)), 'UTC', 'dd.MM.yyyy.');
  }
  const s = cisti_(v).replace(/^'+/, '');
  const svi = s.match(/\d{1,2}\s*\.\s*\d{1,2}\s*\.\s*\d{4}/g) || [];
  if (svi.length === 1 && s.replace(svi[0], '').replace(/[.\s]/g, '') === '') {
    const m = /(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})/.exec(svi[0]);
    return `${('0' + m[1]).slice(-2)}.${('0' + m[2]).slice(-2)}.${m[3]}.`;
  }
  return s; // više datuma ili tekst (npr. „19. 9. 2016. / ponovni upis 1. 9. 2024.”) ostaje kako piše
}

function veliko_(s) { // „HORVAT ANA” -> „Horvat Ana”; mješovito pisanje ostaje
  return s.split(' ').map(w => (w === w.toUpperCase() || w === w.toLowerCase())
    ? w.split('-').map(x => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()).join('-') : w).join(' ');
}

/* =============================== UPUTE ===============================
 Jednom, u Google tablici „2026-2027_REGISTAR ČLANOVA”:
 1. Proširenja (Extensions) → Apps Script.
 2. Ako tamo već postoji stara skripta (registar-sync ili registar-s-portala): najprije u njoj
    pokrenite „iskljuciAutomatski”, zatim obrišite sav sadržaj datoteke Code.gs.
 3. Zalijepite ovu cijelu datoteku u Code.gs i spremite (Ctrl+S).
 4. Zupčanik „Postavke projekta” → uključite „Prikaži datoteku manifesta appsscript.json”.
    U uređivaču otvorite appsscript.json, zamijenite sadržaj datotekom appsscript.json iz repozitorija, spremite.
 5. Gore odaberite funkciju „posaljiSve” i kliknite Pokreni (Run). Odobrite pristup
    (račun → Napredno/Advanced → Idi na projekt → Dopusti).
 6. Osvježite tablicu: izbornik „Portal” → „Uključi automatsko slanje (svakih 10 min)”.
 Od tada: upisujete samo u tablicu (i stupac „Ekipa”, npr. „Seniorke, Juniorke”); portal se sam osvježi.
 Ispis iz kluba = premjestite red u list „Ispisani i prazni” s datumom prestanka.
 ===================================================================== */
