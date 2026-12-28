/**
 * Popis svih datoteka u mapi "Liječnički" (sa svim podmapama) u Google tablicu.
 * Potrebno jer Claude preko Drive veze ne vidi datoteke koje je uploadao netko drugi.
 *
 * Pokretanje: script.google.com → Novi projekt → zalijepiti ovo → Pokreni "popisLijecnickih".
 * Rezultat: tablica "Popis liječničkih" u tvom Disku (pri ponovnom pokretanju se osvježi).
 */
const MAPA_LIJECNICKI = '1-YZn048zarrWqt0NovbMdiHKZRzJ0Psx';
const NAZIV_TABLICE = 'Popis liječničkih';

function popisLijecnickih() {
  const redovi = [['Mapa', 'Naziv datoteke', 'Vrsta', 'Vlasnik', 'Dodano', 'Poveznica']];
  obidi_(DriveApp.getFolderById(MAPA_LIJECNICKI), '', redovi);

  const postojeca = DriveApp.getFilesByName(NAZIV_TABLICE);
  const ss = postojeca.hasNext()
    ? SpreadsheetApp.open(postojeca.next())
    : SpreadsheetApp.create(NAZIV_TABLICE);
  const list = ss.getSheets()[0];
  list.clear();
  list.getRange(1, 1, redovi.length, redovi[0].length).setValues(redovi);
  list.setFrozenRows(1);
  list.autoResizeColumns(1, redovi[0].length);
  Logger.log('Upisano datoteka: ' + (redovi.length - 1) + ' → ' + ss.getUrl());
}

function obidi_(mapa, put, redovi) {
  const ime = put ? put + '/' + mapa.getName() : mapa.getName();
  const datoteke = mapa.getFiles();
  while (datoteke.hasNext()) {
    const f = datoteke.next();
    let vlasnik = '';
    try { vlasnik = f.getOwner() ? f.getOwner().getEmail() : ''; } catch (e) {}
    redovi.push([ime, f.getName(), f.getMimeType(), vlasnik, f.getDateCreated(), f.getUrl()]);
  }
  const podmape = mapa.getFolders();
  while (podmape.hasNext()) obidi_(podmape.next(), ime, redovi);
}
