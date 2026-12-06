const Akcija = require('../models/Akcija');
const Prijava = require('../models/Prijava');

// US-14: ob preklicu akcije se prekličejo samo te prijave;
// ZAVRNJENA, PREKLICANA in UDELEZEN ostanejo nespremenjene
const AKTIVNI_STATUSI_PRIJAV = ['ODDANA', 'POTRJENA', 'KONFLIKT', 'CAKALNA_VRSTA'];

// vrne null, če je preklic dovoljen, sicer { koda, napaka }
function preveriPreklic(akcija, zdaj = new Date()) {
  if (akcija.status === 'PREKLICANA') {
    return { koda: 409, napaka: 'Akcija je že preklicana' };
  }
  if (akcija.status !== 'OBJAVLJENA' || akcija.zacetek <= zdaj) {
    return { koda: 409, napaka: 'Akcija se je že začela' };
  }
  return null;
}

// najprej akcija (zapre nove prijave), nato aktivne prijave;
// vrne null, če se je stanje akcije vmes spremenilo
async function prekliciAkcijo(akcijaId, zdaj = new Date()) {
  const akcija = await Akcija.findOneAndUpdate(
    { _id: akcijaId, status: 'OBJAVLJENA', zacetek: { $gt: zdaj } },
    { status: 'PREKLICANA' },
    { returnDocument: 'after' }
  );
  if (!akcija) {
    return null;
  }

  const { modifiedCount } = await Prijava.updateMany(
    { akcijaId, status: { $in: AKTIVNI_STATUSI_PRIJAV } },
    { status: 'PREKLICANA' }
  );
  return { akcija, preklicanihPrijav: modifiedCount };
}

module.exports = { AKTIVNI_STATUSI_PRIJAV, preveriPreklic, prekliciAkcijo };
