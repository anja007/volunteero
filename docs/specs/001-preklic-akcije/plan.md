# 001 – Preklic akcije: tehnični načrt

- **Specifikacija:** [`spec.md`](spec.md)
- **Uporabniška zgodba:** US-14, funkcionalnost F10
- **Stanje:** potrjen (odločitvi v poglavju 8)

## 1. Povzetek

Dodamo končno točko `PATCH /api/akcije/:id/preklici`. Ta akciji nastavi status `PREKLICANA`, vse aktivne prijave nanjo pa prav tako prestavi v `PREKLICANA`. Na strani »Moje akcije« dodamo gumb **Prekliči akcijo** s potrditvenim oknom.

Modelov ne spreminjamo: oba statusa `PREKLICANA` že obstajata v `Akcija.js` in `Prijava.js`.

## 2. Kaj že deluje (brez sprememb)

| Zahteva | Zakaj že deluje |
|---|---|
| PS 3 – preklicana akcija ni na javnem seznamu | `GET /api/akcije` vrača samo akcije s `status: 'OBJAVLJENA'` in začetkom v prihodnosti (`routes/akcije.js`). |
| Zahteva 5 – študent vidi »Preklicana« | `Profil.jsx` prikaže prijave `PREKLICANA` v zavihku »ostalo«, oznako pa vzame iz `STATUSI.PREKLICANA` = »Preklicana«. CSS razred `.znacka.PREKLICANA` že obstaja. |
| Brez prijav na preklicano akcijo | `POST /akcije/:id/prijave` zavrne akcijo, ki ni `OBJAVLJENA`. |
| Čakalna vrsta ne napreduje | `napredujCakalnoVrsto` takoj konča, če akcija ni `OBJAVLJENA`. |
| PS 6 – študent in skrbnik dobita 403 | To naredi obstoječi `zahtevajVlogo('ORGANIZATOR')`. |

## 3. Backend

### 3.1 Skupna funkcija za lastništvo – `backend/utils/lastnistvo.js` (nova)

`jeOrganizatorAkcije` iz `routes/prijave.js` premaknemo v skupno datoteko, kot predlaga skill `nova-api-koncna-tocka`. Razdelimo jo na dva dela:

```js
// čista funkcija, testabilna brez baze
function pripadaOrganizaciji(organizator, akcija) {
  return Boolean(organizator) && String(organizator.organizacijaId) === String(akcija.organizacijaId);
}

async function jeOrganizatorAkcije(uporabnikId, akcija) {
  return pripadaOrganizaciji(await Uporabnik.findById(uporabnikId), akcija);
}

module.exports = { pripadaOrganizaciji, jeOrganizatorAkcije };
```

`routes/prijave.js` po spremembi uvozi funkcijo iz te datoteke. Obnašanje obstoječih rut ostane enako.

### 3.2 Poslovna logika – `backend/services/preklicAkcije.js` (nova)

```js
const AKTIVNI_STATUSI_PRIJAV = ['ODDANA', 'POTRJENA', 'KONFLIKT', 'CAKALNA_VRSTA'];

// vrne null, če je preklic dovoljen, sicer { koda, napaka }
function preveriPreklic(akcija, zdaj = new Date()) {
  if (akcija.status === 'PREKLICANA') return { koda: 409, napaka: 'Akcija je že preklicana' };
  if (akcija.status !== 'OBJAVLJENA' || akcija.zacetek <= zdaj) {
    return { koda: 409, napaka: 'Akcija se je že začela' };
  }
  return null;
}

async function prekliciAkcijo(akcijaId, zdaj = new Date()) {
  // 1. pogojna posodobitev akcije (varno pred hkratnimi zahtevki)
  const akcija = await Akcija.findOneAndUpdate(
    { _id: akcijaId, status: 'OBJAVLJENA', zacetek: { $gt: zdaj } },
    { status: 'PREKLICANA' },
    { new: true }
  );
  if (!akcija) return null; // stanje se je vmes spremenilo → handler vrne 409
  // 2. aktivne prijave → PREKLICANA; ZAVRNJENA, PREKLICANA in UDELEZEN ostanejo
  const { modifiedCount } = await Prijava.updateMany(
    { akcijaId, status: { $in: AKTIVNI_STATUSI_PRIJAV } },
    { status: 'PREKLICANA' }
  );
  return { akcija, preklicanihPrijav: modifiedCount };
}
```

Odločitve:

- **Vrstni red preverjanj:** najprej »že preklicana«, nato »že začela«. Preklicana akcija, ki se je med tem že začela, tako vrne »Akcija je že preklicana« (PS 5), kar je bolj informativno.
- **Akcija `ZAKLJUCENA`** vrne 409 »Akcija se je že začela«, ker je zaključena akcija nujno že začeta (PS 1: »za začeto ali končano akcijo«).
- **Najprej akcija, nato prijave:** ko je akcija `PREKLICANA`, nove prijave niso več mogoče, zato po `updateMany` ne more ostati aktivna prijava. Če bi šli v obratnem vrstnem redu, bi se lahko vmes oddala nova prijava, ki bi ostala `ODDANA`.
- **Brez transakcije:** lokalni MongoDB teče kot samostojna instanca brez replica seta, zato transakcije niso na voljo. Če `updateMany` pade po posodobitvi akcije, je akcija že preklicana, prijave pa ne. Tveganje je majhno, napaka pa se zapiše v log (Express 5 jo posreduje privzetemu handlerju, ki vrne 500). Popolna rešitev s transakcijo je izven obsega.
- **Čakalna vrsta:** `napredujCakalnoVrsto` ne kličemo, ker se na preklicani akciji nihče ne sme potrditi.
- **Konflikti na drugih akcijah** se ne spreminjajo (izven obsega po specifikaciji).

### 3.3 Ruta – `backend/routes/akcije.js`

```js
// US-14: preklic akcije
router.patch('/:id/preklici', preveriZeton, zahtevajVlogo('ORGANIZATOR'), async (req, res) => {
  const akcija = mongoose.isValidObjectId(req.params.id) ? await Akcija.findById(req.params.id) : null;
  if (!akcija || !(await jeOrganizatorAkcije(req.uporabnik.id, akcija))) {
    return res.status(404).json({ napaka: 'Akcija ne obstaja' });
  }
  const zavrnitev = preveriPreklic(akcija);
  if (zavrnitev) return res.status(zavrnitev.koda).json({ napaka: zavrnitev.napaka });

  const rezultat = await prekliciAkcijo(akcija._id);
  if (!rezultat) return res.status(409).json({ napaka: 'Akcije ni več mogoče preklicati' });
  res.json(rezultat.akcija);
});
```

- Neveljaven `:id` (ki ni ObjectId) vrne 404 namesto 500. Druge rute tega ne preverjajo, zato je to lokalna izboljšava.
- Odgovor je posodobljena akcija, kot pri drugih rutah.

### 3.4 Dokumentacija

- `README.md`, tabela »Glavne končne točke API-ja«: dodamo vrstico `PATCH | /api/akcije/:id/preklici | organizator`.

## 4. Frontend

### 4.1 `frontend/src/api.js`

Dodamo čisto pomožno funkcijo, ki se uporabi v komponenti in se jo testira:

```js
export function lahkoPreklicem(akcija, zdaj = new Date()) {
  return akcija.status === 'OBJAVLJENA' && new Date(akcija.zacetek) > zdaj;
}
```

### 4.2 `frontend/src/pages/Organizator.jsx`

- V tabelo akcij dodamo prazen zadnji stolpec (`<th></th>`, `<td className="desno">`), enako kot v `TabelaPrijav`.
- Za akcije, kjer `lahkoPreklicem(a)` vrne true, se prikaže gumb `gumb-mali` z ikono `Ban` in besedilom »Prekliči akcijo«.
- Klik na gumb pokliče `e.stopPropagation()`, ker je vrstica že klikljiva (izbira akcije).
- Funkcija `prekliciAkcijo(a)`:
  1. `window.confirm(`Ali res želiš preklicati akcijo »${a.naziv}«? Vse aktivne prijave bodo preklicane.`)`. Če uporabnik ne potrdi, funkcija takoj konča in ne pošlje zahtevka (PS 2).
  2. `await klic(`/akcije/${a._id}/preklici`, 'PATCH')`.
  3. `prikazi('Akcija preklicana.')` in `naloziAkcije(a._id)`, da se osvežita seznam in tabela prijav.
  4. Napaka: `prikazi(err.message, true)`.
- Statistike ne spreminjamo (odločitev 1 v poglavju 8).
- Preklicane akcije ostanejo v seznamu »Moje akcije« z obstoječo značko »Preklicana«. Drugih sprememb strani ni (odločitev 2).

Novih CSS razredov ne potrebujemo.

## 5. Testi

Vsi testi so brez baze (`node:test`, `node:assert/strict`). Modele stubamo z `mock.method`, middleware testiramo z lažnim `res` po vzoru iz `backend/test/backend.test.js`.

**Backend:** nova datoteka `backend/test/preklicAkcije.test.js`.

| PS | Test |
|---|---|
| 1 | `preveriPreklic`: akcija z začetkom v preteklosti vrne `{ 409, 'Akcija se je že začela' }`. Enako za `ZAKLJUCENA`. Prihodnja `OBJAVLJENA` akcija vrne `null`. |
| 5 | `preveriPreklic`: akcija `PREKLICANA` vrne `{ 409, 'Akcija je že preklicana' }`, tudi če je začetek v prihodnosti. |
| 4 | `prekliciAkcijo` z `mock.method(Akcija, 'findOneAndUpdate')` in `mock.method(Prijava, 'updateMany')`: filter vsebuje točno `ODDANA`, `POTRJENA`, `KONFLIKT`, `CAKALNA_VRSTA` in ne vsebuje `ZAVRNJENA`, `PREKLICANA`, `UDELEZEN`; nov status je `PREKLICANA`. Če `findOneAndUpdate` vrne `null`, se `updateMany` ne pokliče. |
| 6 | `pripadaOrganizaciji`: organizator druge organizacije vrne `false` (→ 404), organizator iste organizacije vrne `true`, brez organizatorja vrne `false`. `zahtevajVlogo('ORGANIZATOR')` za vlogi `STUDENT` in `SKRBNIK` vrne 403. |

**Frontend:** v `frontend/test/api.test.js` dodamo teste za `lahkoPreklicem`: prihodnja `OBJAVLJENA` vrne true, pretekla, `PREKLICANA` in `ZAKLJUCENA` pa false.

PS 2 (potrditveno okno) preverimo ročno, ker projekt nima testov komponent.

## 6. Datoteke

| Datoteka | Sprememba |
|---|---|
| `backend/utils/lastnistvo.js` | nova |
| `backend/services/preklicAkcije.js` | nova |
| `backend/routes/akcije.js` | nova ruta |
| `backend/routes/prijave.js` | uvoz `jeOrganizatorAkcije` iz utils |
| `backend/test/preklicAkcije.test.js` | nova |
| `frontend/src/api.js` | `lahkoPreklicem` |
| `frontend/src/pages/Organizator.jsx` | gumb, potrditev |
| `frontend/test/api.test.js` | testi za `lahkoPreklicem` |
| `README.md` | vrstica v tabeli API |

Brez sprememb: modeli, `package.json` (brez novih paketov), CI, `.env`.

## 7. Ročno preverjanje

1. Kot organizator prekliči prihodnjo akcijo s prijavami v različnih statusih. Akcija postane »Preklicana«, gumb izgine, aktivne prijave so v zavihku »Zavrnjene in preklicane«.
2. Klikni »Prekliči« v potrditvenem oknu in preveri, da se nič ne spremeni.
3. Akcija ni več na javni strani »Akcije«.
4. Kot študent v »Moj profil« vidiš prijavo s statusom »Preklicana«.
5. Prek API-ja ponovni preklic vrne 409, tuja akcija 404, študentski žeton 403.

## 8. Odločitve uporabnika

1. Naj statistika »objavljenih akcij« na strani organizatorja šteje samo akcije `OBJAVLJENA`?
   **Ne.** Statistike ne spreminjamo, ker to ni v obsegu specifikacije.
2. Naj ostanejo preklicane akcije v seznamu »Moje akcije«, s sivo značko »Preklicana«?
   **Da.** Preklicane akcije ostanejo v seznamu z značko »Preklicana«, drugih sprememb strani ni.
