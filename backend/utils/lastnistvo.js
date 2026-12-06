const Uporabnik = require('../models/Uporabnik');

// organizator sme upravljati samo akcije svoje organizacije
function pripadaOrganizaciji(organizator, akcija) {
  return Boolean(organizator) && String(organizator.organizacijaId) === String(akcija.organizacijaId);
}

async function jeOrganizatorAkcije(uporabnikId, akcija) {
  return pripadaOrganizaciji(await Uporabnik.findById(uporabnikId), akcija);
}

module.exports = { pripadaOrganizaciji, jeOrganizatorAkcije };
