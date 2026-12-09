# Volunteero MCP strežnik

MCP strežnik, prek katerega kodirni agent (npr. Claude Code) **uporablja** aplikacijo Volunteero: bere javni seznam akcij in akcije svoje organizacije, objavlja nove akcije in jih prekliče. Strežnik ne dostopa neposredno do baze, ampak kliče obstoječi REST API backenda (`/api/vpis`, `/api/akcije`, `/api/akcije/moje`, `/api/akcije/:id/preklici`).

- SDK: uradni TypeScript SDK [`@modelcontextprotocol/server`](https://github.com/modelcontextprotocol/typescript-sdk) (v2), sheme in validacija z [`zod`](https://zod.dev).
- Transport: stdio (strežnik teče lokalno, agent ga zažene sam).
- Koda: JavaScript (ESM), Node.js ≥ 20.

```
mcp-server/
  src/index.js      zagon strežnika (serveStdio)
  src/api.js        odjemalec za REST API: prijava agenta, žeton, ponovna prijava ob 401
  src/orodja.js     orodja (tools) s shemami zod
  src/viri.js       vir (resource) s podatkovnim modelom
  src/pretvorbe.js  filtriranje in skrajšanje odgovorov
  test/             node:test testi (brez backenda)
```

## Račun agenta

Strežnik se prijavi prek obstoječe prijave (`POST /api/vpis`) z **ločenim računom organizatorja**, ki ni račun nobene prave osebe:

1. V aplikaciji izberi **Registracija → Organizacija** in ustvari račun, npr. `agent@volunteero-test.si`, organizacija »Volunteero – testni račun agenta«.
2. Kot skrbnik organizacijo odobri (stran Skrbnik → Organizacije → Odobri). Brez odobritve orodje `ustvari_akcijo` vrne 403.

Agent tako vidi in spreminja samo akcije svoje testne organizacije (backend za tuje akcije vrne 404).

## Okoljske spremenljivke

| Spremenljivka | Pomen | Privzeto |
|---|---|---|
| `VOLUNTEERO_API_URL` | osnovni URL API-ja | `http://localhost:5050/api` |
| `VOLUNTEERO_EPOSTA` | e-naslov računa agenta | – (obvezno za `moje_akcije`, `ustvari_akcijo`, `preklici_akcijo`) |
| `VOLUNTEERO_GESLO` | geslo računa agenta | – |

Poverilnice so **samo v okoljskih spremenljivkah** terminala, iz katerega zaženeš agenta. V repozitoriju (`.mcp.json`) so le sklici `${VOLUNTEERO_EPOSTA}`, nikoli vrednosti.

PowerShell (Windows):

```powershell
$env:VOLUNTEERO_API_URL = "https://volunteero.onrender.com/api"   # ali lokalni backend
$env:VOLUNTEERO_EPOSTA  = "agent@volunteero-test.si"
$env:VOLUNTEERO_GESLO   = "<geslo računa agenta>"
```

Bash (macOS/Linux): `export VOLUNTEERO_EPOSTA=...` itd.

## Zagon

```
cd mcp-server
npm install
npm test          # testi odjemalca in pretvorb, brez backenda
npm start         # ročni zagon; strežnik čaka na stdin (Ctrl+C za izhod)
```

Ročni preizkus z MCP Inspectorjem (iz korena repozitorija):

```
npx @modelcontextprotocol/inspector node mcp-server/src/index.js
```

### Konfiguracija agenta

Strežnik je dodan v `.mcp.json` v korenu repozitorija pod imenom `volunteero` in omogočen v `.claude/settings.json` (`enabledMcpjsonServers`). Claude Code ga zažene sam z ukazom `node mcp-server/src/index.js`, zato ga zaženi iz korena repozitorija. Preveri z `/mcp` → `volunteero ✔`.

Orodji za branje sta v `.claude/settings.json` dovoljeni brez vprašanja, orodji za pisanje (`ustvari_akcijo`, `preklici_akcijo`) pa zahtevata potrditev uporabnika.

## Orodja (tools)

| Orodje | Vrsta | Argumenti (validacija) | Klic API |
|---|---|---|---|
| `seznam_akcij` | branje | `kraj?` niz 3–100 znakov, `datum?` `YYYY-MM-DD` | `GET /api/akcije` |
| `moje_akcije` | branje | `status?` `OBJAVLJENA` \| `PREKLICANA` \| `ZAKLJUCENA` | `GET /api/akcije/moje` |
| `ustvari_akcijo` | pisanje | `naziv` 3–120, `opis` 10–2000, `lokacija` 3–200, `zacetek`/`konec` ISO 8601 (začetek v prihodnosti, konec po začetku), `steviloMest` celo število 1–500 | `POST /api/akcije` |
| `preklici_akcijo` | pisanje (nepovratno) | `id` 24-mestni MongoDB ObjectId | `PATCH /api/akcije/:id/preklici` |

- Argumente pred klicem preveri SDK po shemi zod; neveljaven klic se vrne kot napaka (`isError`), handler se ne izvede.
- Napake backenda (npr. 403 »Organizacija še ni odobrena«, 409 »Akcija se je že začela«) se agentu vrnejo kot `isError` z izvirnim sporočilom.
- Odgovori so skrajšani na bistvena polja (`id`, `naziv`, `lokacija`, `zacetek`, `konec`, `status`, `steviloMest`, `zasedena`, `prostaMesta` …).

## Viri (resources)

| URI | Vsebina |
|---|---|
| `volunteero://podatkovni-model` | entitete in polja, statusi akcij in prijav, prehodi stanj, poslovna pravila in kode napak API-ja (markdown) |

Agent vir prebere pred uporabo orodij za pisanje, da ve, kaj pomenijo statusi in kdaj je preklic mogoč.

## Primer uporabe z agentom

Poziv v Claude Code (zahteva več klicev orodij):

```
Z MCP strežnikom volunteero preberi vir s podatkovnim modelom, nato objavi testno akcijo
»Testna akcija agenta« v kraju »FERI, Maribor« čez 14 dni od 10:00 do 12:00 za 2 mesti,
preveri, da je med mojimi akcijami, in jo nato prekliči. Na koncu povej, kateri status ima.
```

Pričakovan potek:

1. `volunteero://podatkovni-model` – agent prebere pravila (preklic le pred začetkom).
2. `ustvari_akcijo` – vrne novo akcijo z `id` in statusom `OBJAVLJENA` (Claude Code vpraša za potrditev).
3. `moje_akcije` (`status: "OBJAVLJENA"`) – akcija je na seznamu, `zasedena: 0`, `prostaMesta: 2`.
4. `preklici_akcijo` (`id` iz koraka 2) – vrne »Akcija preklicana.« in status `PREKLICANA` (potrditev).
5. Agent odgovori, da je akcija preklicana in ni več na javnem seznamu (po želji preveri s `seznam_akcij`).
