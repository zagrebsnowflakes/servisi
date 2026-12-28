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
- `public/sponzori.html` – CRM sponzora (admin ili ovlast `crm:true`): status (Potencijalni → Kontaktiran → U pregovorima → Dogovoren / Odbijen / Na čekanju), iznos, kontakt, sljedeći korak s rokom, dnevnik razgovora, CSV.
- `public/admin.html` – Korisnici i ovlasti (samo admin): e-mail, ime i rod za pozdrav, uloga (admin/korisnik), usluga CRM.
- `public/registar.html` – Registar članova (samo administratori), **samo za čitanje** (od 28.12.2026.): „Pregled članstva” (aktivni, upisani i ispisani u kalendarskoj godini ili sezoni od 1.9., neto, broj po ekipama; klik na karticu filtrira popis), pretraga, filtri, detalji članice, CSV, gumb „Uredi u Google tablici”, vrijeme zadnjeg preuzimanja.
- Skupština 18.12.2026. je završena; stranica `skupstina.html` uklonjena (kolekcije `clanovi` i `dol` ostale su u bazi).
- `public/firebase-config.js` – firebaseConfig i `ADMINI` (mora odgovarati funkciji `ADMINI()` u `firestore.rules`).
- `firestore.rules` – pristup samo računima iz kolekcije `ovlasti`.

## Firestore
- `ovlasti/{email malim slovima}`: `{uloga: "admin"|"korisnik"(ili stari "povjerenica"), crm: bool, ekipe: [..], ime, rod: "m"|"z"}` – ime i rod za pozdrav „Dobrodošao/Dobrodošla, ime!” na naslovnoj
- `clanovi/{id}`: `{ime, ekipe[], vrsta: "redovni"|"počasni"|"podupirući", glas: bool, punoljetna?, napomena?}` – id `kNNN` = šifra iz REGISTRA, `pNN` počasni, `sNN` podupirući.
- `registar/{id člana}`: `{sifra, prezime, ime, datumRodjenja, oib, datumPristupanja, datumPrestanka, adresa, postanskiBroj, mjesto, majka, majkaMob, majkaEmail, otac, otacMob, otacEmail, mob, email, ekipe[], kategorija, status}` – čitanje samo admin, **pisanje zabranjeno pravilima**. **Glavna evidencija je Google tablica „2026-2027_REGISTAR ČLANOVA”** (listovi „Aktivni članovi” + stupac „Ekipa”, i „Ispisani i prazni” → status neaktivan). Upisuje ga samo `apps-script/registar-sync.gs` (ugrađen u tablicu, okidač svakih 10 min, šalje samo promijenjene redove, briše što nestane iz tablice, OAuth vlasnika projekta – bez ključeva). Ne vraćati uređivanje na portal.
- `meta/registar`: `{sinkronizirano, aktivnih, ispisanih, tablica (URL)}` – piše skripta, čita admin.
- `sponzori/{id}`: `{naziv, status, vrsta, iznos, paket, kontakt, funkcija, email, tel, web, odgovoran, korak, rok (gggg-mm-dd), napomena, zadnji, zadnjiSazetak, unio, izmijenio, izmijenjeno}`; podkolekcija `razgovori/{id}`: `{datum, vrsta, sazetak, tko, kad}`.
- `dol/{id člana}`: `{d: bool (dolazi), x: 0–20 (dodatne osobe), n: bool (javljeno da ne dolazi; nikad zajedno s d), tko, kad}` – povjerenica piše samo za članove svojih ekipa.

## Pravila koja se ne krše
- **Osobni podaci ne idu u repozitorij** (repo nije javan, ali svejedno): `seed.json`, xlsx registri i slično su u `.gitignore`. Imena članova žive samo u Firestoreu.
- Ekipe: Seniorke, Juniorke, Mlađe juniorke, Kadetkinje A, Kadetkinje B, Kadetkinje C, Sinkro škola, Mixed age; uz to skupine Počasni i Podupirući.
- Pravo glasa (Statut 2024., čl. 15, 20, 25): redoviti aktivni, počasni i podupirući; za maloljetne glasuje roditelj; podupirući glasuje „po jednoj osnovi” (ako zastupa maloljetnu kćer, nema zaseban glas).
- Klub ima predsjednicu (ženski rod).
- Dizajn: led `#e6f2fa`, duboka plava `#0b2e59`, plava `#2f7fd1`, svijetla `#6fb0ff`; fontovi Lexend (naslovi) + Inter; mobilni prikaz mora raditi (povjerenice uglavnom s mobitela).

## Novi servis
Nova stranica u `public/` (kopirati obrazac prijave/ovlasti iz `sponzori.html` ili `registar.html`), novi redak u polju `USLUGE` u `index.html` (svaka usluga = jedan gumb; `admin:true` = vidi samo administrator, `crm:true` = admin ili ovlast crm), po potrebi nova kolekcija + pravila u `firestore.rules`. Nakon pusha provjeriti zelenu kvačicu u Actions.
