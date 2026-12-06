---
name: pisanje-testov
description: Pisanje testov za backend in frontend po konvencijah projekta (node:test, brez baze). Uporabi, ko dodajaš ali spreminjaš logiko, končno točko, middleware ali funkcijo v src/api.js, ali ko uporabnik zahteva teste.
---

# Pisanje testov

## Orodje in lokacija

- Vgrajen Node test runner: `node:test` + `node:assert/strict`. Brez Jesta, Vitesta ali novih paketov.
- Backend: `backend/test/*.test.js`, CommonJS (`require`). Frontend: `frontend/test/*.test.js`, ESM (`import`).
- Zagon: `npm test` v ustrezni mapi; pokritost `npm run test:coverage` (CI shrani `coverage/lcov.info`).
- Imena testov v slovenščini, opisno: `it('akciji, ki se le stikata, se ne prekrivata', …)`.

## Testi ne potrebujejo baze

CI nima MongoDB, zato testi nikoli ne kličejo `mongoose.connect` ali shranjevanja v bazo.

- **Modeli:** ustvari dokument z `new Model({...})` in preveri metode ali `validateSync()`.
  ```js
  const a = new Akcija({ organizacijaId: new mongoose.Types.ObjectId(), naziv: 'A', opis: 'O', lokacija: 'MB',
    zacetek: new Date('2030-05-10T09:00'), konec: new Date('2030-05-10T13:00'), steviloMest: 2 });
  assert.equal(a.trajanjeUr(), 4);
  ```
- **Middleware in handlerji:** lažni `res`:
  ```js
  function odgovor() {
    return { koda: 200, telo: null, status(k) { this.koda = k; return this; }, json(t) { this.telo = t; return this; } };
  }
  ```
- **Logika v rutah:** če je pogoj (npr. »preklic je mogoč le pred začetkom«) v handlerju, ga izloči v majhno čisto funkcijo (npr. v `backend/utils/`) in testiraj to funkcijo.
- **Frontend `src/api.js`:** nadomesti `globalThis.fetch` in `globalThis.localStorage` (glej `frontend/test/api.test.js`).

## Kaj pokriti

Za vsak pogoj sprejemljivosti iz uporabniške zgodbe vsaj en test: veljaven primer in vsak zavrnjen primer (napačna vloga, tuj vir, napačno stanje, mejni čas).

## Pred oddajo

```
cd backend && npm test && npm run lint
cd frontend && npm test && npm run lint
```
Vsi testi morajo uspeti; skupno število testov se ne sme zmanjšati.
