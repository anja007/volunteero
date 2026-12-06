# 001 – Preklic akcije: naloge

- **Specifikacija:** [`spec.md`](spec.md)
- **Načrt:** [`plan.md`](plan.md) (potrjen)
- **Veja:** `feat/preklic-akcije` (GitHub Flow, PR v `main`)

Naloge odkljukaj sproti. Ob koncu vsake faze morata biti lint in testi v spremenjeni mapi zeleni.

## Faza 0 – Priprava

- [x] **0.1** Ustvari vejo `feat/preklic-akcije` iz posodobljenega `main`.

## Faza 1 – Backend: skupna funkcija za lastništvo (načrt 3.1)

- [x] **1.1** Ustvari `backend/utils/lastnistvo.js` s funkcijama `pripadaOrganizaciji(organizator, akcija)` (čista) in `jeOrganizatorAkcije(uporabnikId, akcija)`.
- [x] **1.2** V `backend/routes/prijave.js` odstrani lokalno `jeOrganizatorAkcije` in jo uvozi iz `utils/lastnistvo.js`. Obnašanje obstoječih rut se ne spremeni.
- [x] **1.3** Testi za `pripadaOrganizaciji` (PS 6):
  - ista organizacija vrne `true`,
  - druga organizacija vrne `false`,
  - manjkajoč organizator vrne `false`.
- [x] **1.4** Test, da `zahtevajVlogo('ORGANIZATOR')` vrne 403 za vlogi `STUDENT` in `SKRBNIK` (PS 6).

## Faza 2 – Backend: poslovna logika preklica (načrt 3.2)

- [x] **2.1** Ustvari `backend/services/preklicAkcije.js` s konstanto `AKTIVNI_STATUSI_PRIJAV`.
- [x] **2.2** Implementiraj `preveriPreklic(akcija, zdaj)`:
  - najprej preveri »Akcija je že preklicana« (409),
  - nato »Akcija se je že začela« (409) za začete in `ZAKLJUCENA` akcije,
  - sicer vrne `null`.
- [x] **2.3** Implementiraj `prekliciAkcijo(akcijaId, zdaj)`:
  - pogojni `Akcija.findOneAndUpdate` (`OBJAVLJENA`, `zacetek > zdaj`),
  - nato `Prijava.updateMany` aktivnih prijav v `PREKLICANA`,
  - vrne `null`, če akcije ni bilo mogoče posodobiti.
- [x] **2.4** Testi za `preveriPreklic` v `backend/test/preklicAkcije.test.js`:
  - začeta akcija vrne 409 (PS 1),
  - `ZAKLJUCENA` akcija vrne 409 (PS 1),
  - prihodnja `OBJAVLJENA` akcija vrne `null` (PS 1),
  - `PREKLICANA` akcija vrne 409 »Akcija je že preklicana« (PS 5).
- [x] **2.5** Testi za `prekliciAkcijo` z `mock.method` na `Akcija.findOneAndUpdate` in `Prijava.updateMany` (PS 4):
  - filter vsebuje točno `ODDANA`, `POTRJENA`, `KONFLIKT`, `CAKALNA_VRSTA`,
  - filter ne vsebuje `ZAVRNJENA`, `PREKLICANA`, `UDELEZEN`,
  - nov status je `PREKLICANA`,
  - če `findOneAndUpdate` vrne `null`, se `updateMany` ne pokliče.

## Faza 3 – Backend: ruta (načrt 3.3)

- [x] **3.1** V `backend/routes/akcije.js` dodaj `PATCH /:id/preklici` z `preveriZeton, zahtevajVlogo('ORGANIZATOR')`.
- [x] **3.2** V ruti uredi odgovore:
  - neveljaven ObjectId, neobstoječa ali tuja akcija: 404 »Akcija ne obstaja«,
  - zavrnitev iz `preveriPreklic`: 409 z ustreznim sporočilom,
  - neuspel pogojni update: 409,
  - uspeh: posodobljena akcija.
- [x] **3.3** V `backend/` zaženi `npm run lint && npm test`; oboje mora biti zeleno.

## Faza 4 – Frontend (načrt 4)

- [x] **4.1** V `frontend/src/api.js` dodaj `lahkoPreklicem(akcija, zdaj)`.
- [x] **4.2** Testi za `lahkoPreklicem` v `frontend/test/api.test.js`:
  - prihodnja `OBJAVLJENA` akcija vrne `true`,
  - pretekla akcija vrne `false`,
  - `PREKLICANA` in `ZAKLJUCENA` vrneta `false`.
- [x] **4.3** V `frontend/src/pages/Organizator.jsx` dodaj gumb:
  - prazen zadnji stolpec v tabeli akcij,
  - gumb `gumb-mali` z ikono `Ban` »Prekliči akcijo«, samo kjer `lahkoPreklicem(a)` vrne `true`,
  - `e.stopPropagation()` ob kliku, ker je vrstica klikljiva.
- [x] **4.4** Implementiraj `prekliciAkcijo(a)`:
  - `window.confirm`; brez potrditve se ne zgodi nič (PS 2),
  - `klic('/akcije/:id/preklici', 'PATCH')`,
  - `prikazi('Akcija preklicana.')`,
  - `naloziAkcije(a._id)`,
  - ob napaki `prikazi(err.message, true)`.
- [x] **4.5** Statistike in preostanka strani ne spreminjaj (odločitvi 1 in 2 v načrtu).
- [x] **4.6** V `frontend/` zaženi `npm run lint && npm test && npm run build`; vse mora biti zeleno.

## Faza 5 – Dokumentacija in preverjanje

- [x] **5.1** V `README.md` dodaj vrstico `PATCH | /api/akcije/:id/preklici | organizator` v tabelo »Glavne končne točke API-ja«.
- [ ] **5.2** Ročno preverjanje po načrtu (poglavje 7):
  - preklic akcije s prijavami v različnih statusih,
  - preklic potrditvenega okna ne spremeni ničesar,
  - akcija izgine z javnega seznama,
  - študent vidi status »Preklicana«,
  - ponovni preklic vrne 409, tuja akcija 404, študentski žeton 403.
- [x] **5.3** Končni zagon lint in testov v `backend/` in `frontend/`.
- [x] **5.4** Commit `feat: preklic akcije (US-14)` in push veje `feat/preklic-akcije`. PR v `main` odpre uporabnica.
