# Skupština – dolasci po ekipama (Firebase)

Stranica s prijavom Google računom. Upisivati smiju samo adrese koje administrator doda,
i to samo za svoje ekipe. Popis članova nije u kodu stranice nego u bazi i vidi se tek nakon prijave.

## Sadržaj mape

| Datoteka | Čemu služi |
|---|---|
| `public/index.html` | početna stranica – prijava na klupske servise |
| `public/skupstina.html` | potvrda dolaska na skupštinu (vidljivo nakon prijave) |
| `public/firebase-config.js` | postavke Firebase projekta i administrator |
| `firestore.rules` | sigurnosna pravila baze |
| `firebase.json`, `.firebaserc` | postavke za objavu |
| `seed.json` | popis članova – **nije u repozitoriju** (`.gitignore`), čuva se lokalno i učitava jednom kroz Administraciju |

## 1. Firebase projekt (klupski Gmail)

1. Otvorite https://console.firebase.google.com → **Create a project** (npr. `pahuljice-skupstina`). Google Analytics možete isključiti.
2. **Build → Authentication → Get started → Sign-in method → Google → Enable**, odaberite e-mail za podršku → Save.
3. **Build → Firestore Database → Create database** → lokacija `eur3 (europe-west)` → **production mode**.
4. **Project settings (zupčanik) → Your apps → ikona `</>`** → naziv `skupstina` → Register app.
   Kopirajte vrijednosti iz `firebaseConfig` (apiKey, authDomain, projectId, appId) u `public/firebase-config.js`.
5. U `.firebaserc` umjesto `UPISITE-ID-PROJEKTA` upišite Project ID (piše u Project settings).

## 2. Administrator

Prvi administrator je `kresimir.vidovic@ksk-zagrebacke-pahuljice.hr`, upisan na dva mjesta:
`firestore.rules` (funkcija `ADMINI`) i `public/firebase-config.js` (`ADMINI`).
Ako želite drugu adresu (npr. klupski Gmail), promijenite je na oba mjesta.

## 3. Objava (jednom, ~5 minuta)

Treba vam Node.js (https://nodejs.org). U terminalu, u ovoj mapi:

```
npm install -g firebase-tools
firebase login
firebase deploy
```

Na kraju dobijete adresu oblika `https://ID-PROJEKTA.web.app`. Ta domena je automatski dopuštena za prijavu Googleom.
Naredba `firebase deploy` objavljuje i stranicu i pravila baze. Kad nešto promijenite, samo je ponovite.

## 4. Prvo pokretanje

1. Otvorite adresu i prijavite se administratorskim računom, pa kliknite **Potvrda dolaska na skupštinu**.
2. Gumb **Administracija** (gore) → **Popis članova** → odaberite `seed.json`. Treba pisati „Učitano 175 članova”.
3. **Administracija → Ovlasti**: za svaku povjerenicu upišite Gmail adresu i označite njezinu ekipu (ili više njih).
   Počasne i podupiruće članove možete zadržati za sebe ili ih dodijeliti nekome.
4. Pošaljite povjerenicama poveznicu. Prijavljuju se Google računom s adrese koju ste upisali.

## Napomene

- Početna stranica koristi logo i fotografiju izravno s ksk-zagrebacke-pahuljice.hr. Ako se na webu promijene putanje slika, promijenite ih u `public/index.html`.
- Novi servisi dodaju se kao nova stranica u `public/` i nova pločica na početnoj stranici (blok `class="svc"`).

- Povjerenica vidi zbroj svih ekipa, ali kvačice stavlja samo u svojoj ekipi. Ostale ekipe vidi samo za čitanje.
- Klizačice koje su u dvije ekipe (Seniorke i Juniorke) mogu označiti obje povjerenice, a broje se jednom.
- **Izvoz:** u Administraciji možete preuzeti CSV (otvara se u Excelu) s dolascima i dodatnim osobama.
- **Obriši sve dolaske** služi kad stranicu ponovno koristite za iduću skupštinu.
- Besplatni paket (Spark) je dovoljan i ne traži karticu.
- Ako netko javi „Ovaj račun nema ovlast”, provjerite je li adresa u Ovlastima napisana točno (malim slovima).

## Automatska objava (GitHub Actions)

Svaki push na granu `main` automatski objavljuje mapu `public/` i pravila baze (`firestore.rules`)
na projekt `pahuljice-4c640`, na adrese https://zagrebsnowflakes.web.app i https://pahuljice-4c640.web.app (`.github/workflows/firebase-hosting-merge.yml`).

Prijava GitHuba na Google Cloud ide bez ključa, preko Workload Identity Federation:
pool `github`, provider `servisi` (prihvaća samo repozitorij `zagrebsnowflakes/servisi`),
servisni račun `github-deploy@pahuljice-4c640.iam.gserviceaccount.com`.
