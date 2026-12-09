# 002 – Urejanje akcije

- **Uporabniška zgodba:** US-16 (nova; dodaj jo v `docs/05-uporabniske-zgodbe.md`)
- **Funkcionalnost:** F3 – objava in upravljanje akcij (`docs/02-funkcionalnosti-in-obseg.md`)
- **Vloga:** Organizator

**Kot** organizator **želim** popraviti podatke objavljene akcije, **da** lahko popravim napako v opisu ali prilagodim število mest, ne da bi akcijo preklical in objavil znova.

## Ozadje

Organizator lahko akcijo zdaj samo objavi (`POST /api/akcije`) ali prekliče (`PATCH /api/akcije/:id/preklici`). Če se zmoti v opisu ali kraju ali se spremeni število razpoložljivih mest, mora akcijo preklicati – s tem pa se prekličejo tudi vse prijave študentov.

## Zahteve

1. Organizator lahko ureja akcijo **svoje organizacije**, ki ima status `OBJAVLJENA` in se še ni začela.
2. Urejanje se izvede prek nove končne točke `PATCH /api/akcije/:id` (vloga `ORGANIZATOR`).
3. Spremeniti je mogoče samo polja `naziv`, `opis`, `lokacija` in `steviloMest`. Poslati je mogoče eno ali več polj; neposlana polja ostanejo nespremenjena.
4. Ob povečanju števila mest se sproži obstoječe napredovanje čakalne vrste (`napredujCakalnoVrsto` v `backend/services/cakalnaVrsta.js`), tako da študenti s čakalne vrste zasedejo nova mesta.
5. Na strani organizatorja (»Moje akcije«) ima vsaka akcija, ki jo je še mogoče urejati, gumb **Uredi**. Odpre se obrazec z vnaprej izpolnjenimi polji (naziv, opis, kraj, število mest). Ob shranjevanju se prikaže sporočilo »Akcija posodobljena.« in seznam se osveži; ob napaki se prikaže sporočilo napake iz API-ja.
6. Uporabniško zgodbo US-16 dodaj v `docs/05-uporabniske-zgodbe.md` (tabela in poglavje), končno točko pa v tabelo API v `README.md`.

## Pogoji sprejemljivosti

1. Urejanje je mogoče le za objavljeno akcijo, ki se še ni začela; sicer API vrne **409** »Akcije ni več mogoče urejati«.
2. Prazen ali predolg vnos vrne **400** (`naziv` 3–120 znakov, `opis` do 2000 znakov, `lokacija` 3–200 znakov, `steviloMest` celo število ≥ 1). Če zahtevek ne vsebuje nobenega dovoljenega polja, API vrne **400** »Ni podatkov za spremembo«. Druga polja (npr. `zacetek`, `status`) vrnejo **400** »Spremeniti je mogoče le naziv, opis, lokacijo in število mest«.
3. Števila mest ni mogoče zmanjšati pod število zasedenih mest (prijave `POTRJENA` in `KONFLIKT`); API vrne **409** »Število mest ne sme biti manjše od zasedenih (N)«.
4. Ob povečanju števila mest študenti s čakalne vrste po vrstnem redu dobijo status `POTRJENA` (do zapolnitve novih mest, upoštevajoč obstoječe pravilo prekrivanja).
5. Tuja ali neobstoječa akcija vrne **404** »Akcija ne obstaja«; študent ali skrbnik dobi **403**.
6. Gumb **Uredi** je prikazan samo pri akcijah, ki jih je mogoče urejati; obrazec ima gumb za preklic, ki ne spremeni ničesar.
7. Testi pokrivajo pogoje 1, 2, 3 in 5; CI ostane zelen.

## Izven obsega

- spreminjanje termina (`zacetek`, `konec`) – zahtevalo bi ponovno preverjanje prekrivanj vseh prijav,
- obveščanje študentov o spremembi,
- urejanje preklicanih ali zaključenih akcij,
- spremembe shem v `backend/models/`.
