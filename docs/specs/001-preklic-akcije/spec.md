# 001 – Preklic akcije

- **Uporabniška zgodba:** US-14 (`docs/05-uporabniske-zgodbe.md`)
- **Funkcionalnost:** F10 (`docs/02-funkcionalnosti-in-obseg.md`)
- **Vloga:** Organizator

**Kot** organizator **želim** preklicati akcijo, **da** študenti vedo, da je termin spet prost.

## Ozadje

Model `Akcija` že ima status `PREKLICANA`, vendar ga noben del aplikacije ne nastavi. Organizator lahko akcijo le objavi, preklicati je ne more.

## Zahteve

1. Organizator lahko prekliče akcijo **svoje organizacije**, ki ima status `OBJAVLJENA` in se še ni začela.
2. Preklic se izvede prek nove končne točke `PATCH /api/akcije/:id/preklici` (vloga `ORGANIZATOR`).
3. Ob preklicu:
   - akcija dobi status `PREKLICANA`,
   - vse aktivne prijave na to akcijo (`ODDANA`, `POTRJENA`, `KONFLIKT`, `CAKALNA_VRSTA`) dobijo status `PREKLICANA`,
   - prijave s statusom `ZAVRNJENA`, `PREKLICANA` ali `UDELEZEN` ostanejo nespremenjene.
4. Na strani organizatorja (»Moje akcije«) ima vsaka akcija, ki jo je še mogoče preklicati, gumb **Prekliči akcijo**. Pred preklicem se prikaže potrditveno okno; po preklicu se prikaže sporočilo in seznam se osveži.
5. Študent v »Moj profil« vidi prijavo na preklicano akcijo s statusom »Preklicana«.

## Pogoji sprejemljivosti

1. Preklic je mogoč le za akcijo, ki se še ni začela; za začeto ali končano akcijo API vrne **409** in sporočilo »Akcija se je že začela«.
2. Preklic zahteva potrditev v vmesniku (potrditveno okno); brez potrditve se nič ne zgodi.
3. Akcija dobi status `PREKLICANA` in ni več vidna na javnem seznamu akcij (`GET /api/akcije`).
4. Vse aktivne prijave na akcijo dobijo status `PREKLICANA`; zavrnjene in udeležene prijave se ne spremenijo.
5. Že preklicane akcije ni mogoče preklicati znova (**409**, »Akcija je že preklicana«).
6. Organizator ne more preklicati akcije druge organizacije (**404**, »Akcija ne obstaja«, enako kot pri `GET /api/prijave/akcija/:akcijaId`). Študent ali skrbnik dobi **403**.
7. Vsaj en test za pogoje 1, 4, 5 in 6; lint in vsi testi v CI so zeleni.

## Izven obsega

- Obvestila študentom po e-pošti (kasnejša nadgradnja 1).
- Prestavitev akcije na nov termin (kasnejša nadgradnja 4).
- Samodejna razrešitev konfliktov na drugih akcijah – prijava v statusu `KONFLIKT` na drugi akciji ostane, študent jo razreši sam.
- Spremembe modelov (status `PREKLICANA` že obstaja).
