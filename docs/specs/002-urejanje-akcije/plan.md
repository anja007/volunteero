# 002 – Urejanje akcije: tehnični načrt

- **Specifikacija:** [`spec.md`](spec.md)
- **Uporabniška zgodba:** US-16 (nova), funkcionalnost F3
- **Stanje:** potrjen (odločitve v poglavju 8)

## 1. Povzetek

Dodamo končno točko `PATCH /api/akcije/:id`, ki pri objavljeni akciji, ki se še ni začela, spremeni polja `naziv`, `opis`, `lokacija` in `steviloMest`. Če se število mest poveča, se sproži obstoječe napredovanje čakalne vrste (`napredujCakalnoVrsto`). Na strani »Moje akcije« dodamo gumb **Uredi** in modalni obrazec z vnaprej izpolnjenimi polji.

Modelov ne spreminjamo: vsa polja že obstajajo v `Akcija.js`, shema pa že zahteva `steviloMest` ≥ 1.

## 2. Kaj že deluje (brez sprememb)

| Zahteva | Zakaj že deluje |
|---|---|
| PS 4 – napredovanje s čakalne vrste po vrstnem redu in s pravilom prekrivanja | `napredujCakalnoVrsto(akcijaId)` (`services/cakalnaVrsta.js`) pregleda prijave `CAKALNA_VRSTA` po `nastopVVrsto`, pred vsako potrditvijo znova prešteje zasedena mesta glede na **trenutni** `akcija.steviloMest` in preskoči kandidate s prekrivanjem (pravilo P10). Ker funkcija akcijo prebere iz baze, jo moramo poklicati **po** shranjenem novem številu mest. |
| PS 5 – študent in skrbnik dobita 403 | Obstoječi `zahtevajVlogo('ORGANIZATOR')`. |
| PS 5 – tuja akcija vrne 404 | Obstoječi `jeOrganizatorAkcije` / `pripadaOrganizaciji` iz `utils/lastnistvo.js` (uvedeno v 001). |
| Javni seznam in profil študenta pokažeta nove podatke | Oba berejo akcijo iz baze ob vsakem nalaganju. |

## 3. Backend

### 3.1 Poslovna logika – `backend/services/urejanjeAkcije.js` (nova)

Čiste funkcije (testabilne brez baze) in ena funkcija z dostopom do baze, po vzoru `preklicAkcije.js`.

```js
const DOVOLJENA_POLJA = ['naziv', 'opis', 'lokacija', 'steviloMest'];
const OMEJITVE = {
  naziv: { min: 3, max: 120 },
  opis: { min: 1, max: 2000 },
  lokacija: { min: 3, max: 200 }
};

// vrne null, če je urejanje dovoljeno, sicer { koda, napaka }
function preveriUrejanje(akcija, zdaj = new Date()) {
  if (akcija.status !== 'OBJAVLJENA' || akcija.zacetek <= zdaj) {
    return { koda: 409, napaka: 'Akcije ni več mogoče urejati' };
  }
  return null;
}

// vrne { spremembe } ali { koda: 400, napaka }
function preveriSpremembe(telo) {
  const kljuci = telo && typeof telo === 'object' && !Array.isArray(telo) ? Object.keys(telo) : [];
  if (kljuci.some((k) => !DOVOLJENA_POLJA.includes(k))) {
    return { koda: 400, napaka: 'Spremeniti je mogoče le naziv, opis, lokacijo in število mest' };
  }
  if (kljuci.length === 0) {
    return { koda: 400, napaka: 'Ni podatkov za spremembo' };
  }
  const spremembe = {};
  for (const [polje, { min, max }] of Object.entries(OMEJITVE)) {
    if (!(polje in telo)) continue;
    const vrednost = typeof telo[polje] === 'string' ? telo[polje].trim() : '';
    if (vrednost.length < min || vrednost.length > max) {
      return { koda: 400, napaka: `Polje ${polje} mora imeti od ${min} do ${max} znakov` };
    }
    spremembe[polje] = vrednost;
  }
  if ('steviloMest' in telo) {
    if (!Number.isInteger(telo.steviloMest) || telo.steviloMest < 1) {
      return { koda: 400, napaka: 'Število mest mora biti celo število, vsaj 1' };
    }
    spremembe.steviloMest = telo.steviloMest;
  }
  return { spremembe };
}

// vrne null ali { koda: 409, napaka }
function preveriSteviloMest(steviloMest, zasedena) {
  if (steviloMest < zasedena) {
    return { koda: 409, napaka: `Število mest ne sme biti manjše od zasedenih (${zasedena})` };
  }
  return null;
}

// pogojna posodobitev; vrne null, če se je stanje akcije vmes spremenilo
async function urediAkcijo(akcijaId, spremembe, zdaj = new Date()) {
  return Akcija.findOneAndUpdate(
    { _id: akcijaId, status: 'OBJAVLJENA', zacetek: { $gt: zdaj } },
    { $set: spremembe },
    { returnDocument: 'after', runValidators: true }
  );
}
```

Odločitve:

- **Neznana polja imajo prednost pred praznim zahtevkom:** telo `{ zacetek: … }` vrne »Spremeniti je mogoče le …« (PS 2), ne »Ni podatkov za spremembo«. Mešano telo (`{ naziv, status }`) se zavrne v celoti, nič se ne shrani.
- **Besedilna polja se obrežejo** (`trim`) pred preverjanjem dolžine in tako shranijo; `"   "` je prazen vnos → 400. Vrednost, ki ni niz (npr. `null`, število), je prav tako 400.
- **`opis`:** spec določa samo »do 2000 znakov« in »prazen vnos vrne 400«, zato je spodnja meja 1 znak.
- **`steviloMest` mora biti JSON število** (`5`, ne `"5"`), `Number.isInteger` zavrne tudi `2.5`, `NaN` in nize (odločitev 3). Frontend vrednost pred pošiljanjem pretvori z `Number(...)` (poglavje 4.2). Zgornje meje spec ne določa, zato je ne dodajamo.
- **`runValidators: true`** – dodatna varovalka sheme (`min: 1`), čeprav vnos že preverimo sami.

### 3.2 Ruta – `backend/routes/akcije.js`

Ruto dodamo za obstoječe rute; `PATCH /:id` se ne prekriva s `PATCH /:id/preklici`, ker Express primerja celotno pot.

```js
// US-16: urejanje akcije
router.patch('/:id', preveriZeton, zahtevajVlogo('ORGANIZATOR'), async (req, res) => {
  const akcija = mongoose.isValidObjectId(req.params.id) ? await Akcija.findById(req.params.id) : null;
  if (!akcija || !(await jeOrganizatorAkcije(req.uporabnik.id, akcija))) {
    return res.status(404).json({ napaka: 'Akcija ne obstaja' });
  }

  const zavrnitev = preveriUrejanje(akcija);
  if (zavrnitev) return res.status(zavrnitev.koda).json({ napaka: zavrnitev.napaka });

  const { spremembe, koda, napaka } = preveriSpremembe(req.body);
  if (napaka) return res.status(koda).json({ napaka });

  if ('steviloMest' in spremembe && spremembe.steviloMest < akcija.steviloMest) {
    const zasedena = await Prijava.countDocuments({ akcijaId: akcija._id, status: { $in: ['POTRJENA', 'KONFLIKT'] } });
    const premalo = preveriSteviloMest(spremembe.steviloMest, zasedena);
    if (premalo) return res.status(premalo.koda).json({ napaka: premalo.napaka });
  }

  const posodobljena = await urediAkcijo(akcija._id, spremembe);
  if (!posodobljena) return res.status(409).json({ napaka: 'Akcije ni več mogoče urejati' });

  if (posodobljena.steviloMest > akcija.steviloMest) {
    await napredujCakalnoVrsto(posodobljena._id);
  }
  res.json(posodobljena);
});
```

- **Vrstni red preverjanj:** 404 → 409 (akcije ni mogoče urejati) → 400 (vnos) → 409 (zasedena mesta). Najprej skrijemo tuje akcije, nato zavrnemo neurejljivo akcijo ne glede na vnos (PS 1), šele potem preverjamo podatke.
- **Zasedena mesta štejemo samo ob zmanjšanju** – pri povečanju ali nespremenjenem številu meja ne more biti kršena.
- **Odgovor:** posodobljena akcija (enako kot preklic). Frontend po uspehu itak osveži seznam z zasedenostjo.
- **Hkratni zahtevki:** pogojni `findOneAndUpdate` prepreči urejanje, če je bila akcija vmes preklicana. Med štetjem zasedenih mest in shranjevanjem lahko organizator v drugem zavihku sprejme prijavo; teoretično bi tako zasedenih postalo več kot mest. Tveganje sprejmemo (isti organizator, brez transakcij na samostojni instanci MongoDB – enako kot v 001).

### 3.3 Dokumentacija

- `README.md`, tabela »Glavne končne točke API-ja«: vrstica `PATCH | /api/akcije/:id | organizator`.
- `docs/02-funkcionalnosti-in-obseg.md`: pravilo P9 dopolnimo, da napredovanje čakalne vrste sproži tudi povečanje števila mest (odločitev 2): »KO se na akciji sprosti mesto (študent prekliče potrjeno prijavo ali jo opusti pri razrešitvi konflikta) ali organizator poveča število mest, sistem samodejno sproži napredovanje čakalne vrste.«
- `docs/05-uporabniske-zgodbe.md`: vrstica `| US-16 | Organizator | Urejanje akcije | F3 |` v pregledni tabeli in poglavje `## US-16: Urejanje akcije` po vzoru US-14 (zgodba iz spec, pogoji sprejemljivosti 1–6 v skrajšani obliki).

## 4. Frontend

### 4.1 `frontend/src/api.js`

```js
// US-16: akcijo je mogoče urejati pod enakimi pogoji kot preklicati
export function lahkoUredim(akcija, zdaj = new Date()) {
  return lahkoPreklicem(akcija, zdaj);
}
```

Ločeno ime ohrani berljivost v komponenti in omogoča, da se pravili v prihodnosti razideta.

### 4.2 `frontend/src/pages/Organizator.jsx`

- Novo stanje `urejana` (akcija ali `null`) in `obrazecUrejanja` (`{ naziv, opis, lokacija, steviloMest }`).
- V zadnjem stolpcu tabele akcij pred gumbom »Prekliči akcijo« gumb `gumb-mali` z ikono `Pencil` (lucide) in besedilom **Uredi**, prikazan, ko `lahkoUredim(a)` vrne true (PS 6). Klik pokliče `e.stopPropagation()` (vrstica je klikljiva), nato nastavi `urejana` in napolni obrazec iz akcije.
- Modalno okno po vzoru obrazca »Nova akcija« (razredi `modal-ozadje`, `kartica modal`, `modal-glava`, `mreza-polj`):
  - polja Naziv (`minLength 3`, `maxLength 120`), Opis (`textarea`, `maxLength 2000`), Kraj (`minLength 3`, `maxLength 200`), Število mest (`type="number"`, `min 1`, `step 1`), vsa `required`;
  - termina ni v obrazcu (izven obsega);
  - gumb **Shrani** (`gumb`, oddaja obrazca) proži `shraniUrejanje`;
  - gumb **Prekliči** (`type="button"`) in X v glavi zapreta okno brez zahtevka (PS 6); klik na ozadje prav tako.
- `shraniUrejanje(e)`:
  1. `e.preventDefault()`;
  2. `await klic(`/akcije/${urejana._id}`, 'PATCH', { ...obrazecUrejanja, steviloMest: Number(obrazecUrejanja.steviloMest) })` – pošljemo vsa štiri polja, kar spec dovoljuje; nespremenjena polja se prepišejo z enako vrednostjo. **Pretvorba z `Number()` je obvezna** (odločitev 3): `<input type="number">` vrne niz, ki bi ga backend zavrnil s 400;
  3. `prikazi('Akcija posodobljena.')`, zapri okno, `naloziAkcije(urejana._id)`;
  4. napaka: `prikazi(err.message, true)`, okno ostane odprto, da lahko uporabnik popravi vnos.
- HTML omejitve na poljih so samo udobje; veljavno preverjanje je na backendu.

Novih CSS razredov ne potrebujemo.

## 5. Testi

Brez baze (`node:test`, `node:assert/strict`, `mock.method`), po vzoru `backend/test/preklicAkcije.test.js`.

**Backend:** nova datoteka `backend/test/urejanjeAkcije.test.js`.

| PS | Test |
|---|---|
| 1 | `preveriUrejanje`: prihodnja `OBJAVLJENA` → `null`; začeta, `PREKLICANA`, `ZAKLJUCENA` → `{ 409, 'Akcije ni več mogoče urejati' }`. `urediAkcijo` (stub `Akcija.findOneAndUpdate`): filter vsebuje `status: 'OBJAVLJENA'` in `zacetek: { $gt: zdaj }`, posodobitev je `$set` samo s poslanimi polji. |
| 2 | `preveriSpremembe`: `{}`, `undefined`, `null` → »Ni podatkov za spremembo«; `{ zacetek }`, `{ status }`, `{ naziv, status }` → »Spremeniti je mogoče le …«; `naziv` 2 in 121 znakov, `"   "`, `opis` 2001 znakov ali prazen, `lokacija` 2 in 201 znakov → 400; `steviloMest` `0`, `-1`, `2.5`, `"5"` → 400; meje (`naziv` 3 in 120 znakov, `steviloMest` 1) in delni vnos (samo `opis`) so veljavni, vrednosti so obrezane. |
| 3 | `preveriSteviloMest`: `(2, 3)` → `{ 409, 'Število mest ne sme biti manjše od zasedenih (3)' }`; `(3, 3)` in `(5, 3)` → `null`. |
| 5 | `pripadaOrganizaciji` za organizatorja druge organizacije → `false` (→ 404); `zahtevajVlogo('ORGANIZATOR')` za `STUDENT` in `SKRBNIK` → 403. |

PS 4 (napredovanje vrste) pokriva obstoječa logika `napredujCakalnoVrsto`; v ruti preverimo samo pogoj, kdaj se pokliče – ročno (poglavje 7), ker projekt nima testov rut z bazo.

**Frontend:** v `frontend/test/api.test.js` testi za `lahkoUredim` (prihodnja `OBJAVLJENA` → true; pretekla, `PREKLICANA`, `ZAKLJUCENA` → false).

## 6. Datoteke

| Datoteka | Sprememba |
|---|---|
| `backend/services/urejanjeAkcije.js` | nova |
| `backend/routes/akcije.js` | nova ruta `PATCH /:id`, uvoz `napredujCakalnoVrsto` |
| `backend/test/urejanjeAkcije.test.js` | nova |
| `frontend/src/api.js` | `lahkoUredim` |
| `frontend/src/pages/Organizator.jsx` | gumb Uredi, modalni obrazec |
| `frontend/test/api.test.js` | testi za `lahkoUredim` |
| `docs/02-funkcionalnosti-in-obseg.md` | dopolnitev pravila P9 |
| `docs/05-uporabniske-zgodbe.md` | US-16 (tabela in poglavje) |
| `README.md` | vrstica v tabeli API |

Brez sprememb: `mcp-server/` (odločitev 1), modeli, `package.json` (ikona `Pencil` je v obstoječem paketu `lucide-react`), CI, `.env`.

## 7. Ročno preverjanje

1. Uredi naziv prihodnje akcije – sporočilo »Akcija posodobljena.«, seznam pokaže nov naziv; javna stran »Akcije« prav tako.
2. Odpri obrazec, spremeni polja in klikni **Prekliči** – nič se ne spremeni.
3. Akcija z 2 mestoma, 2 potrjenima in 2 na čakalni vrsti (eden se prekriva z drugo potrjeno akcijo): povečaj na 4 → potrjen je samo študent brez prekrivanja, drugi ostane na vrsti.
4. Zmanjšaj na 1 pri 2 zasedenih → sporočilo »Število mest ne sme biti manjše od zasedenih (2)«, obrazec ostane odprt.
5. Pri preklicani akciji gumba **Uredi** ni; prek API-ja vrne 409, tuja akcija 404, študentski žeton 403, telo `{ "zacetek": … }` 400.

## 8. Odločitve uporabnika

1. **Orodje MCP:** naj dodamo orodje `uredi_akcijo` v `mcp-server/`?
   **Ne.** Orodje ostane izven obsega te specifikacije; `mcp-server/` se ne spreminja.
2. **Pravilo P9 v `docs/02-funkcionalnosti-in-obseg.md`:** naj ga dopolnimo s povečanjem števila mest?
   **Da.** Dopolnitev je v poglavju 3.3.
3. **`steviloMest` kot niz:** naj backend zahteva JSON število (niz `"5"` vrne 400)?
   **Da**, z dodatno zahtevo: obrazec v frontendu mora vrednost pred pošiljanjem pretvoriti z `Number()`, da gumb **Shrani** ne vrne 400 (poglavje 4.2).
