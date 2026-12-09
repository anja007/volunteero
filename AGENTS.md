# AGENTS.md – Volunteero

Navodila za kodirnega agenta. Projekt: spletna aplikacija za prostovoljske akcije (študenti, organizatorji, skrbnik).
Repozitorij je fork; razvija se po GitHub Flow (veja → PR v `main`, `main` je zaščitena).

## Ukazi

Backend in frontend sta ločena npm projekta, ukaze zaganjaj v ustrezni mapi.

| Namen | Backend (`backend/`) | Frontend (`frontend/`) |
|---|---|---|
| Namestitev | `npm install` | `npm install` |
| Zagon | `npm run dev` (port 5050) | `npm run dev` (port 5173) |
| Lint | `npm run lint` | `npm run lint` |
| Testi | `npm test` | `npm test` |
| Pokritost | `npm run test:coverage` | `npm run test:coverage` |
| Gradnja | – | `npm run build` |

- Lokalna baza: MongoDB na `mongodb://localhost:27017/volunteero` (npr. Docker: `docker start volunteero-mongo`).
- Prvi skrbnik: v `backend/` `npm run skrbnik` (skrbnik@volunteero.si / skrbnik123).
- Backend bere `backend/.env` (vzorec: `backend/.env.example`). Frontend bere `VITE_API_URL`, privzeto `http://localhost:5050/api`.
- MCP strežnik aplikacije (`mcp-server/`, ESM): `npm install`, `npm test`, `npm start`. Navodila: `mcp-server/README.md`.

## Pravilo pred oddajo spremembe

Preden rečeš, da je naloga končana, **sam zaženi lint in teste** v vsaki mapi, ki si jo spremenil:

```
cd backend && npm run lint && npm test
cd frontend && npm run lint && npm test && npm run build
```

Če kaj pade, popravi in ponovi. Ne oddajaj spremembe z rdečim lintom ali testi. CI (`.github/workflows/ci-cd.yml`) poganja iste ukaze.

## Struktura

```
backend/            Express REST API (CommonJS)
  server.js         zagon, povezava z MongoDB, registracija rut pod /api
  middleware/       preveriZeton (JWT), zahtevajVlogo(vloga)
  models/           Mongoose: Uporabnik, Organizacija, Akcija, Prijava
  routes/           avtentikacija, akcije, prijave, skrbnik
  services/         cakalnaVrsta.js – samodejno napredovanje čakalne vrste
  scripts/          ustvariSkrbnika.js
  test/             node:test testi (*.test.js)
frontend/           React + Vite (ESM)
  src/api.js        klic(pot, metoda, telo), oblikovanje datumov, STATUSI
  src/pages/        Akcije, Profil, Organizator, Skrbnik, Vpis
  src/components/   Naslovnica, Statistika, Obvestilo (useObvestilo)
  test/             node:test testi
mcp-server/         MCP strežnik za agenta (kliče REST API backenda)
  src/              index.js (zagon), api.js (odjemalec), orodja.js, viri.js
docs/               projektna dokumentacija
.claude/            nastavitve agenta, hooki, skills
```

## Dokumentacija – kdaj jo prebrati

| Datoteka | Preberi, ko … |
|---|---|
| `docs/02-funkcionalnosti-in-obseg.md` | spreminjaš poslovna pravila (prekrivanje, čakalna vrsta, ure – poglavje 3) |
| `docs/03-podatkovni-model.md` | dodajaš ali spreminjaš polje v modelu |
| `docs/05-uporabniske-zgodbe.md` | implementiraš funkcionalnost – pogoji sprejemljivosti so obvezni |
| `docs/adr/` | izbiraš knjižnico, vzorec ali spreminjaš arhitekturo |
| `docs/06-wireframes.md`, `docs/wireframes/` | dodajaš ali spreminjaš stran |
| `docs/specs/NNN-ime/` | razvijaš novo funkcionalnost po specifikaciji (spodaj) |

## Razvoj nove funkcionalnosti (specifikacijski tok)

1. `docs/specs/NNN-ime/spec.md` – zahteve in pogoji sprejemljivosti (napiše uporabnik).
2. `plan.md` – agent pripravi tehnični načrt; **počakaj na potrditev uporabnika**.
3. `tasks.md` – agent razdeli načrt na oštevilčene naloge s potrditvenimi polji.
4. Implementacija po nalogah, vključno s testi; sproti odkljukaj naloge v `tasks.md`.

## Konvencije

- **Jezik:** imena spremenljivk, funkcij, poti in sporočila v slovenščini brez šumnikov v identifikatorjih (`prijava`, `steviloMest`, `/prijave/:id/preklici`). Uporabniška besedila s šumniki.
- **Backend:** CommonJS (`require`), `async` handlerji, Express 5. Napake vračaj kot `res.status(koda).json({ napaka: 'Sporočilo' })`.
  Kode: 400 neveljaven vnos, 401 brez žetona, 403 napačna vloga, 404 ne obstaja ali tuj vir (organizator ne vidi tujih akcij), 409 konflikt stanja.
- **Zaščita rut:** `preveriZeton, zahtevajVlogo('VLOGA')`; lastništvo preveri v handlerju (npr. organizator samo svoje akcije).
- **Statusi:** velike črke iz enumov v `models/` (`OBJAVLJENA`, `PREKLICANA`, `POTRJENA` …). Novih statusov ne dodajaj brez potrditve.
- **Frontend:** funkcijske komponente, klici samo prek `klic()` iz `src/api.js`, sporočila prek `useObvestilo`, obstoječi CSS razredi iz `src/index.css`.
- **Testi:** `node:test` + `node:assert/strict`, brez baze (modeli z `new Model()` in `validateSync`, middleware z lažnim `res`). Glej skill `pisanje-testov`.
- **Commiti:** Conventional Commits v slovenščini, npr. `feat: preklic akcije (US-14)`.

## Česa ne spreminjaj brez izrecne potrditve uporabnika

- `.github/workflows/` (CI/CD in deploy),
- `.env`, `.env.*`, `backend/.env.example`, nastavitve okolja in skrivnosti,
- sheme v `backend/models/` (pomeni spremembo podatkov v obstoječi bazi – kot migracija),
- `package.json` odvisnosti (dodajanje paketov), `frontend/public/_redirects`,
- `.claude/settings.json`, `.mcp.json`, ta datoteka.

## Varnostne omejitve agenta (`.claude/settings.json`)

- **Prepovedano branje:** `.env` datoteke, `*.pem`, `*.key`.
- **Prepovedani ukazi:** `rm -rf`, `git push --force` / `-f`, `git reset --hard`, `git clean`, `curl`/`wget` na zunanje naslove.
- **Z vprašanjem:** urejanje `.github/workflows/`, `git push`, `npm install <paket>`, `git stash`, `git restore`.
- **Delovno drevo:** ukazov, ki premaknejo delovno drevo (`git stash`, `git checkout <datoteka>`, `git restore`), ne uporabljaj brez potrditve uporabnika. Za primerjavo z `main` uporabi `git diff main`.
- **Hook:** po vsakem `Edit`/`Write` datoteke `.js`/`.jsx` v `backend/` ali `frontend/` se samodejno zažene `eslint --fix` za to datoteko (`.claude/hooks/lint-datoteke.mjs`); preostale napake agent vidi in jih mora popraviti.

## MCP

`.mcp.json` definira strežnik **mongodb** (`mongodb-mcp-server`, samo branje). Uporabi ga za pregled zbirk in dokumentov v lokalni bazi (npr. pred spremembo modela ali pri iskanju napake). Povezava: okoljska spremenljivka `MDB_MCP_CONNECTION_STRING`, privzeto lokalna baza. Gesel ne zapisuj v datoteke.

**Opomba – Atlas namesto lokalnega Dockerja:**
- Če `docker ps` pri kontejnerju ne pokaže `0.0.0.0:27017->27017`, lokalna baza ni dosegljiva.
- V tem primeru pred zagonom `claude` v terminalu nastavi `MDB_MCP_CONNECTION_STRING` na Atlas.
- Za prvi zagon (`npx` prenese strežnik) nastavi še `MCP_TIMEOUT=120000`.
- Enako za backend: `MONGODB_URI` nastavi na Atlas v terminalu pred `npm run dev`.
- Povezovalnega niza ne zapisuj v nobeno datoteko.

### MCP strežnik aplikacije `volunteero`

- `mcp-server/` – orodja `seznam_akcij`, `moje_akcije` (branje), `ustvari_akcijo`, `preklici_akcijo` (pisanje) in vir `volunteero://podatkovni-model`.
- Kliče obstoječi API (`VOLUNTEERO_API_URL`) z ločenim računom agenta (organizator); poverilnice samo v okoljskih spremenljivkah `VOLUNTEERO_EPOSTA`, `VOLUNTEERO_GESLO`.
- Uporabi ga, ko moraš aplikacijo **uporabiti** (pregled ali sprememba akcij), ne za pisanje kode. Orodja za pisanje zahtevajo potrditev uporabnika.
- Ko dodaš končno točko v backend, po potrebi dodaj orodje v `mcp-server/src/orodja.js` in ga opiši v `mcp-server/README.md`.

## Skills (`.claude/skills/`)

- `nova-api-koncna-tocka` – dodajanje končne točke REST API.
- `pisanje-testov` – testi po konvencijah projekta.
- `nova-stran` – nova stran ali komponenta v frontendu.
