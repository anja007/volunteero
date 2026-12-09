# 002 – Urejanje akcije: naloge

- **Specifikacija:** [`spec.md`](spec.md)
- **Načrt:** [`plan.md`](plan.md) (potrjen)
- **Veja:** `feat/urejanje-akcije` (GitHub Flow, PR v `main`)

Naloge odkljukaj sproti. Ob koncu vsake faze morata biti lint in testi v spremenjeni mapi zeleni.

## Faza 0 – Priprava

- [x] **0.1** Ustvari vejo `feat/urejanje-akcije` iz posodobljenega `main`.

## Faza 1 – Backend: poslovna logika (načrt 3.1)

- [x] **1.1** Ustvari `backend/services/urejanjeAkcije.js` s konstantama `DOVOLJENA_POLJA` (`naziv`, `opis`, `lokacija`, `steviloMest`) in `OMEJITVE` (`naziv` 3–120, `opis` 1–2000, `lokacija` 3–200 znakov).
- [x] **1.2** Implementiraj `preveriUrejanje(akcija, zdaj)`:
  - akcija, ki ni `OBJAVLJENA` ali se je že začela: `{ koda: 409, napaka: 'Akcije ni več mogoče urejati' }`,
  - sicer `null`.
- [x] **1.3** Implementiraj `preveriSpremembe(telo)`:
  - najprej neznana polja: 400 »Spremeniti je mogoče le naziv, opis, lokacijo in število mest« (mešano telo se zavrne v celoti),
  - nato prazno telo (`{}`, `undefined`, `null`, ne-objekt): 400 »Ni podatkov za spremembo«,
  - besedilna polja: samo nizi, obrezani s `trim()`, dolžina v mejah iz `OMEJITVE`, sicer 400,
  - `steviloMest`: `Number.isInteger` in ≥ 1 (niz `"5"` je neveljaven), sicer 400,
  - vrne `{ spremembe }` samo s poslanimi, obrezanimi polji.
- [x] **1.4** Implementiraj `preveriSteviloMest(steviloMest, zasedena)`: pod zasedenimi vrne `{ koda: 409, napaka: 'Število mest ne sme biti manjše od zasedenih (N)' }`, sicer `null`.
- [x] **1.5** Implementiraj `urediAkcijo(akcijaId, spremembe, zdaj)`: pogojni `Akcija.findOneAndUpdate` (`OBJAVLJENA`, `zacetek > zdaj`) z `$set: spremembe`, `returnDocument: 'after'`, `runValidators: true`; vrne `null`, če se je stanje vmes spremenilo.
- [x] **1.6** Testi za `preveriUrejanje` v novi datoteki `backend/test/urejanjeAkcije.test.js` (PS 1):
  - prihodnja `OBJAVLJENA` akcija vrne `null`,
  - začeta akcija vrne 409,
  - `PREKLICANA` in `ZAKLJUCENA` vrneta 409.
- [x] **1.7** Testi za `preveriSpremembe` (PS 2):
  - `{}`, `undefined` in `null` vrnejo »Ni podatkov za spremembo«,
  - `{ zacetek }`, `{ status }` in `{ naziv, status }` vrnejo »Spremeniti je mogoče le …«,
  - `naziv` z 2 in 121 znaki ter `"   "` vrnejo 400,
  - prazen `opis` in `opis` z 2001 znaki vrneta 400,
  - `lokacija` z 2 in 201 znaki vrne 400,
  - `steviloMest` `0`, `-1`, `2.5` in `"5"` vrnejo 400,
  - meje so veljavne (`naziv` s 3 in 120 znaki, `steviloMest` 1),
  - delni vnos (samo `opis`) vrne samo to polje, vrednosti so obrezane.
- [x] **1.8** Testi za `preveriSteviloMest` (PS 3):
  - `(2, 3)` vrne 409 »Število mest ne sme biti manjše od zasedenih (3)«,
  - `(3, 3)` in `(5, 3)` vrneta `null`.
- [x] **1.9** Test za `urediAkcijo` z `mock.method(Akcija, 'findOneAndUpdate')` (PS 1):
  - filter vsebuje `status: 'OBJAVLJENA'` in `zacetek: { $gt: zdaj }`,
  - posodobitev je `$set` samo s poslanimi polji.
- [x] **1.10** Testi za PS 5:
  - `pripadaOrganizaciji` za organizatorja druge organizacije vrne `false` (→ 404),
  - `zahtevajVlogo('ORGANIZATOR')` vrne 403 za vlogi `STUDENT` in `SKRBNIK`.

## Faza 2 – Backend: ruta (načrt 3.2)

- [x] **2.1** V `backend/routes/akcije.js` uvozi funkcije iz `services/urejanjeAkcije.js` in `napredujCakalnoVrsto` iz `services/cakalnaVrsta.js`.
- [x] **2.2** Dodaj `PATCH /:id` z `preveriZeton, zahtevajVlogo('ORGANIZATOR')` in komentarjem `// US-16: urejanje akcije`.
- [x] **2.3** V ruti uredi preverjanja v tem vrstnem redu:
  - neveljaven ObjectId, neobstoječa ali tuja akcija: 404 »Akcija ne obstaja«,
  - zavrnitev iz `preveriUrejanje`: 409,
  - napaka iz `preveriSpremembe`: 400,
  - samo ob zmanjšanju števila mest: `Prijava.countDocuments` (`POTRJENA`, `KONFLIKT`) in `preveriSteviloMest`: 409.
- [x] **2.4** Shrani z `urediAkcijo`:
  - neuspel pogojni update: 409 »Akcije ni več mogoče urejati«,
  - če je novo `steviloMest` večje od prejšnjega, po shranjevanju pokliči `napredujCakalnoVrsto` (PS 4),
  - uspeh: posodobljena akcija.
- [x] **2.5** Preveri, da `PATCH /:id/preklici` še vedno deluje (rute se ne prekrivajo).
- [x] **2.6** V `backend/` zaženi `npm run lint && npm test`; oboje mora biti zeleno.

## Faza 3 – Frontend (načrt 4)

- [x] **3.1** V `frontend/src/api.js` dodaj `lahkoUredim(akcija, zdaj)`, ki vrne enako kot `lahkoPreklicem`.
- [x] **3.2** Testi za `lahkoUredim` v `frontend/test/api.test.js`:
  - prihodnja `OBJAVLJENA` akcija vrne `true`,
  - pretekla akcija vrne `false`,
  - `PREKLICANA` in `ZAKLJUCENA` vrneta `false`.
- [x] **3.3** V `frontend/src/pages/Organizator.jsx` dodaj stanje `urejana` in `obrazecUrejanja`.
- [x] **3.4** Dodaj gumb **Uredi** (PS 6):
  - `gumb-mali` z ikono `Pencil`, pred gumbom »Prekliči akcijo«,
  - prikazan samo, kjer `lahkoUredim(a)` vrne `true`,
  - `e.stopPropagation()` ob kliku, nato napolni obrazec iz akcije (naziv, opis, kraj, število mest).
- [x] **3.5** Dodaj modalno okno po vzoru obrazca »Nova akcija«:
  - polja Naziv, Opis, Kraj, Število mest z HTML omejitvami iz načrta, vsa `required`, brez termina,
  - gumb **Shrani**,
  - gumb **Prekliči** (`type="button"`), X v glavi in klik na ozadje zaprejo okno brez zahtevka (PS 6).
- [x] **3.6** Implementiraj `shraniUrejanje(e)`:
  - `e.preventDefault()`,
  - `klic('/akcije/:id', 'PATCH', …)` z vsemi štirimi polji, **`steviloMest` pretvorjen z `Number()`** (odločitev 3),
  - `prikazi('Akcija posodobljena.')`, zapri okno, `naloziAkcije(urejana._id)`,
  - ob napaki `prikazi(err.message, true)`, okno ostane odprto.
- [x] **3.7** V `frontend/` zaženi `npm run lint && npm test && npm run build`; vse mora biti zeleno.

## Faza 4 – Dokumentacija in preverjanje

- [x] **4.1** V `docs/02-funkcionalnosti-in-obseg.md` dopolni pravilo P9 z »… ali organizator poveča število mest …« (odločitev 2).
- [x] **4.2** V `docs/05-uporabniske-zgodbe.md` dodaj US-16:
  - vrstico `| US-16 | Organizator | Urejanje akcije | F3 |` v pregledno tabelo,
  - poglavje `## US-16: Urejanje akcije` po vzoru US-14.
- [x] **4.3** V `README.md` dodaj vrstico `PATCH | /api/akcije/:id | organizator` v tabelo »Glavne končne točke API-ja«.
- [x] **4.4** Ročno preverjanje po načrtu (poglavje 7):
  > Opomba: ročno preverjeno urejanje, preklic obrazca in preklicana akcija brez gumba **Uredi**. Čakalna vrsta (povečanje/zmanjšanje mest) ročno ni bila preverjena; avtomatski testi pokrivajo samo zavrnitev zmanjšanja pod zasedena mesta (409), napredovanja s čakalne vrste po povečanju ne.
  - urejanje naziva, sporočilo »Akcija posodobljena.«, nov naziv tudi na javni strani,
  - **Prekliči** v obrazcu ne spremeni ničesar,
  - **Shrani** s spremenjenim številom mest uspe (ni 400 zaradi niza),
  - povečanje mest potrdi študenta s čakalne vrste brez prekrivanja, študent s prekrivanjem ostane na vrsti,
  - zmanjšanje pod zasedena mesta prikaže napako, obrazec ostane odprt,
  - preklicana akcija nima gumba **Uredi**; prek API-ja 409, tuja akcija 404, študentski žeton 403, telo `{ "zacetek": … }` 400.
- [x] **4.5** Končni zagon lint in testov v `backend/` in `frontend/`.
- [ ] **4.6** Commit `feat: urejanje akcije (US-16)` in push veje `feat/urejanje-akcije` (push zahteva potrditev). PR v `main` odpre uporabnica.

`mcp-server/` se ne spreminja (odločitev 1).
