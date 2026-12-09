const Akcija = require('../models/Akcija');

// US-16: organizator sme spremeniti samo ta polja; termina ne (prekrivanja prijav)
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

// vrne { spremembe } z obrezanimi vrednostmi ali { koda: 400, napaka }
function preveriSpremembe(telo) {
  const jeObjekt = telo !== null && typeof telo === 'object' && !Array.isArray(telo);
  const kljuci = jeObjekt ? Object.keys(telo) : [];

  // neznana polja imajo prednost pred praznim zahtevkom; mešano telo se zavrne v celoti
  if (kljuci.some((k) => !DOVOLJENA_POLJA.includes(k))) {
    return { koda: 400, napaka: 'Spremeniti je mogoče le naziv, opis, lokacijo in število mest' };
  }
  if (kljuci.length === 0) {
    return { koda: 400, napaka: 'Ni podatkov za spremembo' };
  }

  const spremembe = {};
  for (const [polje, { min, max }] of Object.entries(OMEJITVE)) {
    if (!(polje in telo)) {
      continue;
    }
    const vrednost = typeof telo[polje] === 'string' ? telo[polje].trim() : '';
    if (vrednost.length < min || vrednost.length > max) {
      return { koda: 400, napaka: `Polje ${polje} mora imeti od ${min} do ${max} znakov` };
    }
    spremembe[polje] = vrednost;
  }

  if ('steviloMest' in telo) {
    // zahtevamo JSON število; niz "5" je neveljaven (frontend pretvori z Number())
    if (!Number.isInteger(telo.steviloMest) || telo.steviloMest < 1) {
      return { koda: 400, napaka: 'Število mest mora biti celo število, vsaj 1' };
    }
    spremembe.steviloMest = telo.steviloMest;
  }

  return { spremembe };
}

// vrne null ali { koda: 409, napaka }; zasedena = prijave POTRJENA + KONFLIKT
function preveriSteviloMest(steviloMest, zasedena) {
  if (steviloMest < zasedena) {
    return { koda: 409, napaka: `Število mest ne sme biti manjše od zasedenih (${zasedena})` };
  }
  return null;
}

// pogojna posodobitev (varno pred hkratnim preklicem);
// vrne null, če se je stanje akcije vmes spremenilo
async function urediAkcijo(akcijaId, spremembe, zdaj = new Date()) {
  return Akcija.findOneAndUpdate(
    { _id: akcijaId, status: 'OBJAVLJENA', zacetek: { $gt: zdaj } },
    { $set: spremembe },
    { returnDocument: 'after', runValidators: true }
  );
}

module.exports = { DOVOLJENA_POLJA, OMEJITVE, preveriUrejanje, preveriSpremembe, preveriSteviloMest, urediAkcijo };
