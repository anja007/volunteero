---
name: nova-api-koncna-tocka
description: Dodajanje ali spreminjanje končne točke REST API v backend/ (Express, Mongoose). Uporabi, ko naloga zahteva novo pot pod /api, novo dejanje nad akcijo ali prijavo (npr. PATCH /akcije/:id/preklici) ali spremembo obstoječe končne točke.
---

# Nova končna točka API

## 1. Pred začetkom

- Poišči uporabniško zgodbo v `docs/05-uporabniske-zgodbe.md` in poslovna pravila v `docs/02-funkcionalnosti-in-obseg.md` (poglavje 3). Vsak pogoj sprejemljivosti mora imeti preverjanje v kodi.
- Odloči, v katero datoteko spada: `routes/akcije.js` (akcije), `routes/prijave.js` (prijave), `routes/skrbnik.js` (skrbnik), `routes/avtentikacija.js` (registracija, vpis). Nove datoteke z rutami ne ustvarjaj brez razloga.
- Statuse vzemi iz enumov v `models/`. Novega statusa ali polja ne dodajaj brez potrditve uporabnika.

## 2. Vzorec handlerja

```js
// US-xx: kratek opis (pogoji sprejemljivosti v komentarju samo, če niso očitni)
router.patch('/:id/dejanje', preveriZeton, zahtevajVlogo('ORGANIZATOR'), async (req, res) => {
  const akcija = await Akcija.findById(req.params.id);
  // lastništvo: organizator sme spreminjati samo akcije svoje organizacije;
  // tuja akcija vrne 404 kot neobstoječa (enako kot jeOrganizatorAkcije v routes/prijave.js)
  if (!akcija || !(await jeOrganizatorAkcije(req.uporabnik.id, akcija))) {
    return res.status(404).json({ napaka: 'Akcija ne obstaja' });
  }
  if (akcija.zacetek <= new Date()) {
    return res.status(409).json({ napaka: 'Akcija se je že začela' });
  }

  // sprememba stanja …
  await akcija.save();
  res.json(akcija);
});
```

Pravila:
- Zaščita: vedno `preveriZeton`, nato `zahtevajVlogo(...)`. Brez vloge samo za javne poti (npr. `GET /akcije`).
- Napake: `res.status(koda).json({ napaka })`; 400 vnos, 403 napačna vloga (to naredi `zahtevajVlogo`), 404 ne obstaja ali tuj vir, 409 stanje ne dovoli dejanja.
- `jeOrganizatorAkcije` je v `routes/prijave.js`; če ga potrebuješ v drugi datoteki, ga premakni v skupno datoteko (npr. `backend/utils/`) in ga uvozi na obeh mestih.
- Uspeh: vrni spremenjen dokument (ali `{ sporocilo }`, če ni dokumenta).
- Več dokumentov naenkrat (npr. vse prijave akcije): `Prijava.updateMany({ akcijaId, status: { $in: [...] } }, { status: '...' })`.
- Če se sprosti mesto, pokliči `napreduj(akcijaId)` iz `services/cakalnaVrsta.js` (glej `PATCH /prijave/:id/preklici`).

## 3. Frontend

- Klic iz strani prek `klic('/akcije/' + id + '/dejanje', 'PATCH')` iz `src/api.js`.
- Če je dejanje nepovratno, pred klicem zahtevaj potrditev (`window.confirm`) in pokaži rezultat z `useObvestilo`.

## 4. Testi in dokumentacija

- Logiko, ki jo je mogoče preveriti brez baze (pogoji, izračuni), izloči v funkcijo in jo testiraj – glej skill `pisanje-testov`.
- Dodaj vrstico v tabelo »Glavne končne točke API-ja« v `README.md`.
- Zaženi `npm run lint` in `npm test` v `backend/` (in v `frontend/`, če si ga spremenil).
