# Klupski servisi – KSK Zagrebačke pahuljice

Portal za članove, povjerenice ekipa i Izvršni odbor kluba sinkroniziranog klizanja.
Vlasnik: Krešimir Vidović, tajnik kluba (kresimir.vidovic@ksk-zagrebacke-pahuljice.hr). Komunikacija i sav tekst na stranicama: hrvatski.

## Adrese i objava
- https://zagrebsnowflakes.web.app (glavna) i https://pahuljice-4c640.web.app – ista mapa `public/`.
- Firebase projekt `pahuljice-4c640` (plan Spark, bez kartice).
- Svaki push na `main` → GitHub Actions (`.github/workflows/firebase-hosting-merge.yml`) objavljuje hosting **i** `firestore.rules`.
  Prijava bez ključa (Workload Identity Federation: pool `github`, provider `servisi`, SA `github-deploy@pahuljice-4c640.iam.gserviceaccount.com`). Ključevi servisnih računa zabranjeni su pravilom organizacije – ne predlagati ih.
- Nema build koraka: čisti HTML/CSS/JS moduli, Firebase SDK s `https://www.gstatic.com/firebasejs/13.4.0/`.

## Struktura
- `public/index.html` – početna: samo logo (s ksk-zagrebacke-pahuljice.hr, na bijeloj podlozi), naslov „Klupski portal elektroničkih usluga”, boje kluba i prijava Google računom; nakon prijave pločice servisa.
- `public/skupstina.html` – „Evidencija najavljenih dolazaka” (skupština): potvrda dolaska na skupštinu po ekipama (kvačica / ne dolazi + dodatne osobe), administracija (ovlasti, učitavanje članova, CSV izvoz). Povjerenica vidi samo svoje ekipe; zbroj po ekipama i ukupno vide samo administratori (skriveno u sučelju – pravila baze još dopuštaju čitanje svima s ovlašću).
- `public/registar.html` – Registar aktivnih članova (samo administratori): pretraga, filtar po ekipi/uzrastu, sortiranje, detalji članice i roditelja, učitavanje registar.json, CSV izvoz.
- `public/firebase-config.js` – firebaseConfig i `ADMINI` (mora odgovarati funkciji `ADMINI()` u `firestore.rules`).
- `firestore.rules` – pristup samo računima iz kolekcije `ovlasti`.

## Firestore
- `ovlasti/{email malim slovima}`: `{uloga: "admin"|"povjerenica", ekipe: [..], ime, rod: "m"|"z"}` – ime i rod za pozdrav „Dobrodošao/Dobrodošla, ime!” na naslovnoj
- `clanovi/{id}`: `{ime, ekipe[], vrsta: "redovni"|"počasni"|"podupirući", glas: bool, punoljetna?, napomena?}` – id `kNNN` = šifra iz REGISTRA, `pNN` počasni, `sNN` podupirući.
- `registar/{id člana}`: `{sifra, prezime, ime, datumRodjenja, oib, datumPristupanja, adresa, postanskiBroj, mjesto, majka, majkaMob, majkaEmail, otac, otacMob, otacEmail, mob, email, ekipe[], kategorija, status}` – čitanje i pisanje samo admin. Puni se automatski iz Google tablice registra skriptom `apps-script/registar-sync.gs` (Apps Script u tablici, izbornik „Portal”, okidač svaki sat; piše preko Firestore REST API-ja pod računom vlasnika tablice, ne dira `ekipe`, briše neaktivne) ili ručno iz `registar.json`.
- `dol/{id člana}`: `{d: bool (dolazi), x: 0–20 (dodatne osobe), n: bool (javljeno da ne dolazi; nikad zajedno s d), tko, kad}` – povjerenica piše samo za članove svojih ekipa.

## Pravila koja se ne krše
- **Osobni podaci ne idu u repozitorij** (repo nije javan, ali svejedno): `seed.json`, xlsx registri i slično su u `.gitignore`. Imena članova žive samo u Firestoreu.
- Ekipe: Seniorke, Juniorke, Mlađe juniorke, Kadetkinje A, Kadetkinje B, Kadetkinje C, Sinkro škola, Mixed age; uz to skupine Počasni i Podupirući.
- Pravo glasa (Statut 2024., čl. 15, 20, 25): redoviti aktivni, počasni i podupirući; za maloljetne glasuje roditelj; podupirući glasuje „po jednoj osnovi” (ako zastupa maloljetnu kćer, nema zaseban glas).
- Klub ima predsjednicu (ženski rod).
- Dizajn: led `#e6f2fa`, duboka plava `#0b2e59`, plava `#2f7fd1`, svijetla `#6fb0ff`; fontovi Lexend (naslovi) + Inter; mobilni prikaz mora raditi (povjerenice uglavnom s mobitela).

## Novi servis
Nova stranica u `public/` (kopirati obrazac prijave/ovlasti iz `skupstina.html`), novi redak u polju `USLUGE` u `index.html` (svaka usluga = jedan gumb; `admin:true` = vidi samo administrator), po potrebi nova kolekcija + pravila u `firestore.rules`. Nakon pusha provjeriti zelenu kvačicu u Actions.
