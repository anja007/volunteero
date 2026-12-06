// Vnese demo podatke: organizacije, organizatorje, študente, 32 akcij in prijave.
// Zagon: npm run demo (baza iz MONGODB_URI). Ponoven zagon najprej pobriše prejšnje demo podatke.
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Uporabnik = require('../models/Uporabnik');
const Organizacija = require('../models/Organizacija');
const Akcija = require('../models/Akcija');
const Prijava = require('../models/Prijava');

const GESLO = 'demo1234';
const STARA_DOMENA = '@demo.volunteero.si'; // prejšnja različica skripte

// Organizacije in njihovi organizatorji (izmišljeni)
const ORGANIZACIJE = [
  { naziv: 'Študentski klub Drava', maticna: '8412093', kontakt: 'info@klub-drava.si', ime: 'Petra', priimek: 'Kranjc', eposta: 'petra.kranjc@klub-drava.si' },
  { naziv: 'Društvo Zeleni Maribor', maticna: '6625031', kontakt: 'info@zeleni-maribor.si', ime: 'Marko', priimek: 'Vidic', eposta: 'marko.vidic@zeleni-maribor.si' },
  { naziv: 'Društvo Pomoč v skupnosti', maticna: '7310458', kontakt: 'info@pomoc-skupnost.si', ime: 'Tina', priimek: 'Rozman', eposta: 'tina.rozman@pomoc-skupnost.si' }
];
const CAKAJOCA = { naziv: 'Društvo Mladi za Maribor', maticna: '9048216', kontakt: 'info@mladi-mb.si', ime: 'Gregor', priimek: 'Hribar', eposta: 'gregor.hribar@mladi-mb.si' };

const STUDENTI = [
  ['Ana', 'Novak'], ['Luka', 'Horvat'], ['Maja', 'Kovač'], ['Nik', 'Krajnc'], ['Eva', 'Zupan'],
  ['Jan', 'Potočnik'], ['Sara', 'Mlakar'], ['Tim', 'Kos'], ['Lara', 'Vidmar'], ['Žan', 'Golob']
];
const NEPOTRJEN = ['Nejc', 'Bizjak'];

/** ime.priimek@student.um.si brez šumnikov */
const studentskaEposta = (ime, priimek) =>
  `${ime}.${priimek}@student.um.si`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const VRSTE_AKCIJ = [
  ['Čistilna akcija ob Dravi', 'Čiščenje obrežja Drave in zbiranje odpadkov.', 'Lent, Maribor'],
  ['Pomoč v razdeljevalnici hrane', 'Sortiranje in razdeljevanje paketov hrane.', 'Razlagova ulica 6, Maribor'],
  ['Družabništvo v domu starejših', 'Pogovor, družabne igre in sprehod s stanovalci.', 'Dom Danice Vogrinec, Maribor'],
  ['Inštrukcije za osnovnošolce', 'Pomoč pri matematiki in slovenščini.', 'OŠ Tabor I, Maribor'],
  ['Sajenje dreves na Pohorju', 'Sajenje sadik in urejanje gozdne poti.', 'Bellevue, Pohorje'],
  ['Zbiranje oblačil', 'Prevzem in sortiranje doniranih oblačil.', 'Glavni trg, Maribor'],
  ['Pomoč v zavetišču za živali', 'Sprehajanje psov in čiščenje boksov.', 'Zavetišče Maribor, Avtomobilska ulica'],
  ['Organizacija dobrodelnega teka', 'Pomoč pri registraciji tekačev in okrepčevalnicah.', 'Mestni park, Maribor']
];

/** Datum čez `dni` dni ob uri `ura`. */
function cez(dni, ura, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dni);
  d.setHours(ura, minute, 0, 0);
  return d;
}

async function pobrisiStare() {
  const eposte = [
    ...ORGANIZACIJE.map((o) => o.eposta),
    CAKAJOCA.eposta,
    ...[...STUDENTI, NEPOTRJEN].map(([ime, priimek]) => studentskaEposta(ime, priimek))
  ];
  const uporabniki = await Uporabnik.find({
    $or: [{ eposta: { $in: eposte } }, { eposta: new RegExp(`${STARA_DOMENA.replace(/\./g, '\\.')}$`) }]
  });
  const organizacije = await Organizacija.find({
    $or: [{ maticnaStevilka: { $in: [...ORGANIZACIJE, CAKAJOCA].map((o) => o.maticna) } }, { maticnaStevilka: /^DEMO-/ }]
  });
  const akcije = await Akcija.find({ organizacijaId: { $in: organizacije.map((o) => o._id) } });

  await Prijava.deleteMany({
    $or: [{ studentId: { $in: uporabniki.map((u) => u._id) } }, { akcijaId: { $in: akcije.map((a) => a._id) } }]
  });
  await Akcija.deleteMany({ _id: { $in: akcije.map((a) => a._id) } });
  await Organizacija.deleteMany({ _id: { $in: organizacije.map((o) => o._id) } });
  await Uporabnik.deleteMany({ _id: { $in: uporabniki.map((u) => u._id) } });
}

async function vnesi() {
  await mongoose.connect(process.env.MONGODB_URI);
  await pobrisiStare();
  const gesloHash = await bcrypt.hash(GESLO, 10);

  // Organizacije z organizatorji (odobrene)
  const organizacije = [];
  for (const o of ORGANIZACIJE) {
    const organizacija = await Organizacija.create({
      naziv: o.naziv,
      maticnaStevilka: o.maticna,
      kontaktnaEposta: o.kontakt,
      odobrena: true
    });
    await Uporabnik.create({
      ime: o.ime,
      priimek: o.priimek,
      eposta: o.eposta,
      gesloHash,
      vloga: 'ORGANIZATOR',
      potrjen: true,
      organizacijaId: organizacija._id
    });
    organizacije.push(organizacija);
  }

  // Organizacija, ki čaka na odobritev (za razdelek Potrditve)
  const cakajoca = await Organizacija.create({
    naziv: CAKAJOCA.naziv,
    maticnaStevilka: CAKAJOCA.maticna,
    kontaktnaEposta: CAKAJOCA.kontakt
  });
  await Uporabnik.create({
    ime: CAKAJOCA.ime,
    priimek: CAKAJOCA.priimek,
    eposta: CAKAJOCA.eposta,
    gesloHash,
    vloga: 'ORGANIZATOR',
    organizacijaId: cakajoca._id
  });

  // Študenti (potrjeni) in en nepotrjen
  const studenti = [];
  for (const [i, [ime, priimek]] of STUDENTI.entries()) {
    studenti.push(
      await Uporabnik.create({
        ime,
        priimek,
        eposta: studentskaEposta(ime, priimek),
        gesloHash,
        vloga: 'STUDENT',
        vpisnaStevilka: `9302${String(1240 + i * 37).padStart(4, '0')}`,
        potrjen: true
      })
    );
  }
  await Uporabnik.create({
    ime: NEPOTRJEN[0],
    priimek: NEPOTRJEN[1],
    eposta: studentskaEposta(...NEPOTRJEN),
    gesloHash,
    vloga: 'STUDENT',
    vpisnaStevilka: '93021998'
  });

  // 32 akcij: 4 pretekle (zaključene), 28 prihodnjih v naslednjih 4 tednih
  const akcije = [];
  for (let i = 0; i < 32; i++) {
    const [naziv, opis, lokacija] = VRSTE_AKCIJ[i % VRSTE_AKCIJ.length];
    const dan = i < 4 ? -14 + i * 3 : 1 + (i - 4);
    const ura = 8 + (i % 4) * 2;
    akcije.push(
      await Akcija.create({
        organizacijaId: organizacije[i % organizacije.length]._id,
        naziv,
        opis,
        lokacija,
        zacetek: cez(dan, ura),
        konec: cez(dan, ura + 3),
        steviloMest: 3 + (i % 5) * 2,
        status: i < 4 ? 'ZAKLJUCENA' : 'OBJAVLJENA'
      })
    );
  }

  // Posebne akcije za prikaz pravil
  const polna = await Akcija.create({
    organizacijaId: organizacije[0]._id,
    naziv: 'Vodenje delavnice (1 mesto)',
    opis: 'Akcija z enim mestom za prikaz čakalne vrste.',
    lokacija: 'FERI, Koroška cesta 46, Maribor',
    zacetek: cez(5, 16),
    konec: cez(5, 18),
    steviloMest: 1
  });
  const prekrivajoca = await Akcija.create({
    organizacijaId: organizacije[1]._id,
    naziv: 'Urejanje parka (prekriva se)',
    opis: 'Akcija, ki se časovno prekriva z dobrodelnim tekom.',
    lokacija: 'Mestni park, Maribor',
    zacetek: cez(6, 9),
    konec: cez(6, 12),
    steviloMest: 5
  });
  const tek = await Akcija.create({
    organizacijaId: organizacije[2]._id,
    naziv: 'Dobrodelni tek (prekriva se)',
    opis: 'Pomoč na okrepčevalnici.',
    lokacija: 'Mestni park, Maribor',
    zacetek: cez(6, 10),
    konec: cez(6, 14),
    steviloMest: 5
  });

  const [ana, luka, maja, nik, eva] = studenti;
  const prijave = [];
  const prijava = (student, akcija, status, dodatno = {}) =>
    prijave.push({ studentId: student._id, akcijaId: akcija._id, status, ...dodatno });

  // Pretekle akcije: udeležba in ure
  for (const akcija of akcije.slice(0, 4)) {
    for (const student of [ana, luka, maja]) {
      prijava(student, akcija, 'UDELEZEN', { ure: akcija.trajanjeUr() });
    }
  }

  // Prihodnje akcije: potrjene in oddane prijave
  for (const [i, akcija] of akcije.slice(4, 16).entries()) {
    prijava(studenti[i % studenti.length], akcija, 'POTRJENA');
    prijava(studenti[(i + 3) % studenti.length], akcija, 'ODDANA');
  }

  // Čakalna vrsta: 1 mesto, ena potrjena, dve v vrsti
  prijava(nik, polna, 'POTRJENA');
  prijava(eva, polna, 'CAKALNA_VRSTA', { nastopVVrsto: cez(-1, 10) });
  prijava(luka, polna, 'CAKALNA_VRSTA', { nastopVVrsto: cez(-1, 11) });

  // Konflikt: Maja je potrjena na teku, prijava na urejanje parka je v konfliktu
  prijava(maja, tek, 'POTRJENA');
  prijava(maja, prekrivajoca, 'KONFLIKT');

  await Prijava.insertMany(prijave);

  console.log(`Vneseno: ${organizacije.length + 1} organizacij, ${studenti.length + 1} študentov, ${akcije.length + 3} akcij, ${prijave.length} prijav.`);
  console.log(`Geslo za vse demo račune: ${GESLO}`);
  console.log(`Organizator: ${ORGANIZACIJE[0].eposta} | Študent: ${studentskaEposta('Ana', 'Novak')}`);
  await mongoose.disconnect();
}

vnesi().catch(async (napaka) => {
  console.error('Napaka pri vnosu demo podatkov:', napaka.message);
  await mongoose.disconnect();
  process.exit(1);
});
