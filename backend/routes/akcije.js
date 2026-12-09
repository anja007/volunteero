const express = require('express');
const mongoose = require('mongoose');
const Akcija = require('../models/Akcija');
const Uporabnik = require('../models/Uporabnik');
const Organizacija = require('../models/Organizacija');
const Prijava = require('../models/Prijava');
const { preveriZeton, zahtevajVlogo } = require('../middleware/avtentikacija');
const { jeOrganizatorAkcije } = require('../utils/lastnistvo');
const { preveriPreklic, prekliciAkcijo } = require('../services/preklicAkcije');
const {
  preveriUrejanje,
  preveriSpremembe,
  preveriSteviloMest,
  urediAkcijo
} = require('../services/urejanjeAkcije');
const { napredujCakalnoVrsto } = require('../services/cakalnaVrsta');

const router = express.Router();

async function dodajStevilke(akcije) {
  const skupine = await Prijava.aggregate([
    { $match: { akcijaId: { $in: akcije.map((a) => a._id) } } },
    { $group: { _id: { akcija: '$akcijaId', status: '$status' }, stevilo: { $sum: 1 } } }
  ]);
  const prestej = (akcijaId, statusi) =>
    skupine
      .filter((s) => String(s._id.akcija) === String(akcijaId) && statusi.includes(s._id.status))
      .reduce((vsota, s) => vsota + s.stevilo, 0);

  for (const akcija of akcije) {
    akcija.zasedena = prestej(akcija._id, ['POTRJENA', 'KONFLIKT']);
    akcija.prostaMesta = Math.max(akcija.steviloMest - akcija.zasedena, 0);
    akcija.novihPrijav = prestej(akcija._id, ['ODDANA']);
  }
  return akcije;
}

router.get('/', async (req, res) => {
  const akcije = await Akcija.find({ status: 'OBJAVLJENA', zacetek: { $gt: new Date() } })
    .populate('organizacijaId', 'naziv')
    .sort({ zacetek: 1 })
    .lean();
  res.json(await dodajStevilke(akcije));
});

router.get('/moje', preveriZeton, zahtevajVlogo('ORGANIZATOR'), async (req, res) => {
  const organizator = await Uporabnik.findById(req.uporabnik.id);
  const akcije = await Akcija.find({ organizacijaId: organizator.organizacijaId }).sort({ zacetek: 1 }).lean();
  res.json(await dodajStevilke(akcije));
});

router.post('/', preveriZeton, zahtevajVlogo('ORGANIZATOR'), async (req, res) => {
  const organizator = await Uporabnik.findById(req.uporabnik.id);
  const organizacija = organizator ? await Organizacija.findById(organizator.organizacijaId) : null;

  if (!organizacija || !organizacija.odobrena) {
    return res.status(403).json({ napaka: 'Organizacija še ni odobrena' });
  }

  const { naziv, opis, lokacija, zacetek, konec, steviloMest } = req.body;

  if (!naziv || !opis || !lokacija || !zacetek || !konec || !steviloMest) {
    return res.status(400).json({ napaka: 'Manjkajo obvezni podatki' });
  }

  const zacetekDatum = new Date(zacetek);
  const konecDatum = new Date(konec);

  if (isNaN(zacetekDatum) || isNaN(konecDatum)) {
    return res.status(400).json({ napaka: 'Neveljaven datum' });
  }
  if (zacetekDatum <= new Date()) {
    return res.status(400).json({ napaka: 'Začetek mora biti v prihodnosti' });
  }
  if (konecDatum <= zacetekDatum) {
    return res.status(400).json({ napaka: 'Konec mora biti po začetku' });
  }
  if (Number(steviloMest) < 1) {
    return res.status(400).json({ napaka: 'Število mest mora biti vsaj 1' });
  }

  const akcija = await Akcija.create({
    organizacijaId: organizacija._id,
    naziv,
    opis,
    lokacija,
    zacetek: zacetekDatum,
    konec: konecDatum,
    steviloMest: Number(steviloMest)
  });

  res.status(201).json(akcija);
});

router.post('/:id/prijave', preveriZeton, zahtevajVlogo('STUDENT'), async (req, res) => {
  const student = await Uporabnik.findById(req.uporabnik.id);
  if (!student || !student.potrjen) {
    return res.status(403).json({ napaka: 'Študent še ni potrjen' });
  }

  const akcija = await Akcija.findById(req.params.id);
  if (!akcija || akcija.status !== 'OBJAVLJENA' || akcija.zacetek <= new Date()) {
    return res.status(400).json({ napaka: 'Prijava na to akcijo ni mogoča' });
  }

  const obstaja = await Prijava.findOne({ studentId: student._id, akcijaId: akcija._id });
  if (obstaja) {
    return res.status(409).json({ napaka: 'Na to akcijo ste že prijavljeni' });
  }

  const potrjene = await Prijava.find({ studentId: student._id, status: 'POTRJENA' }).populate('akcijaId');
  const prekrivanje = potrjene.find((p) => p.akcijaId && akcija.sePrekriva(p.akcijaId));
  if (prekrivanje) {
    return res.status(400).json({ napaka: `Akcija se prekriva s potrjeno akcijo »${prekrivanje.akcijaId.naziv}«` });
  }

  const prijava = await Prijava.create({ studentId: student._id, akcijaId: akcija._id });
  res.status(201).json(prijava);
});

// US-14: preklic akcije
router.patch('/:id/preklici', preveriZeton, zahtevajVlogo('ORGANIZATOR'), async (req, res) => {
  const akcija = mongoose.isValidObjectId(req.params.id) ? await Akcija.findById(req.params.id) : null;
  // tuja akcija vrne 404 kot neobstoječa
  if (!akcija || !(await jeOrganizatorAkcije(req.uporabnik.id, akcija))) {
    return res.status(404).json({ napaka: 'Akcija ne obstaja' });
  }

  const zavrnitev = preveriPreklic(akcija);
  if (zavrnitev) {
    return res.status(zavrnitev.koda).json({ napaka: zavrnitev.napaka });
  }

  const rezultat = await prekliciAkcijo(akcija._id);
  if (!rezultat) {
    return res.status(409).json({ napaka: 'Akcije ni več mogoče preklicati' });
  }
  res.json(rezultat.akcija);
});

// US-16: urejanje akcije (naziv, opis, lokacija, steviloMest)
router.patch('/:id', preveriZeton, zahtevajVlogo('ORGANIZATOR'), async (req, res) => {
  const akcija = mongoose.isValidObjectId(req.params.id) ? await Akcija.findById(req.params.id) : null;
  // tuja akcija vrne 404 kot neobstoječa
  if (!akcija || !(await jeOrganizatorAkcije(req.uporabnik.id, akcija))) {
    return res.status(404).json({ napaka: 'Akcija ne obstaja' });
  }

  const zavrnitev = preveriUrejanje(akcija);
  if (zavrnitev) {
    return res.status(zavrnitev.koda).json({ napaka: zavrnitev.napaka });
  }

  const { spremembe, koda, napaka } = preveriSpremembe(req.body);
  if (napaka) {
    return res.status(koda).json({ napaka });
  }

  // meja zasedenih mest velja samo ob zmanjšanju
  if ('steviloMest' in spremembe && spremembe.steviloMest < akcija.steviloMest) {
    const zasedena = await Prijava.countDocuments({
      akcijaId: akcija._id,
      status: { $in: ['POTRJENA', 'KONFLIKT'] }
    });
    const premalo = preveriSteviloMest(spremembe.steviloMest, zasedena);
    if (premalo) {
      return res.status(premalo.koda).json({ napaka: premalo.napaka });
    }
  }

  const posodobljena = await urediAkcijo(akcija._id, spremembe);
  if (!posodobljena) {
    return res.status(409).json({ napaka: 'Akcije ni več mogoče urejati' });
  }

  // nova mesta zasedejo študenti s čakalne vrste (P9, P10); akcija mora biti že shranjena
  if (posodobljena.steviloMest > akcija.steviloMest) {
    await napredujCakalnoVrsto(posodobljena._id);
  }
  res.json(posodobljena);
});

module.exports = router;