const { describe, it, mock, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Akcija = require('../models/Akcija');
const { zahtevajVlogo } = require('../middleware/avtentikacija');
const { pripadaOrganizaciji } = require('../utils/lastnistvo');
const {
  preveriUrejanje,
  preveriSpremembe,
  preveriSteviloMest,
  urediAkcijo
} = require('../services/urejanjeAkcije');

const ZDAJ = new Date('2030-05-10T12:00:00');
const NAPAKA_POLJA = 'Spremeniti je mogoče le naziv, opis, lokacijo in število mest';

function akcija(zacetek, konec, status = 'OBJAVLJENA') {
  return new Akcija({
    organizacijaId: new mongoose.Types.ObjectId(),
    naziv: 'Čistilna akcija',
    opis: 'Opis',
    lokacija: 'Maribor',
    zacetek: new Date(`2030-05-10T${zacetek}:00`),
    konec: new Date(`2030-05-10T${konec}:00`),
    steviloMest: 5,
    status
  });
}

function odgovor() {
  return {
    koda: 200,
    telo: null,
    status(k) {
      this.koda = k;
      return this;
    },
    json(t) {
      this.telo = t;
      return this;
    }
  };
}

describe('Urejanje akcije – stanje akcije (PS 1)', () => {
  it('prihodnjo objavljeno akcijo je mogoče urejati', () => {
    assert.equal(preveriUrejanje(akcija('14:00', '16:00'), ZDAJ), null);
  });

  it('akcija, ki se je že začela, vrne 409', () => {
    assert.deepEqual(preveriUrejanje(akcija('11:00', '13:00'), ZDAJ), {
      koda: 409,
      napaka: 'Akcije ni več mogoče urejati'
    });
  });

  it('akcija, ki se začne točno zdaj, vrne 409', () => {
    assert.equal(preveriUrejanje(akcija('12:00', '13:00'), ZDAJ).koda, 409);
  });

  for (const status of ['PREKLICANA', 'ZAKLJUCENA']) {
    it(`akcija s statusom ${status} vrne 409, tudi če je v prihodnosti`, () => {
      assert.deepEqual(preveriUrejanje(akcija('14:00', '16:00', status), ZDAJ), {
        koda: 409,
        napaka: 'Akcije ni več mogoče urejati'
      });
    });
  }
});

describe('Urejanje akcije – vnos (PS 2)', () => {
  for (const [opis, telo] of [['prazen objekt', {}], ['brez telesa', undefined], ['null', null], ['seznam', []]]) {
    it(`${opis} vrne 400 »Ni podatkov za spremembo«`, () => {
      assert.deepEqual(preveriSpremembe(telo), { koda: 400, napaka: 'Ni podatkov za spremembo' });
    });
  }

  for (const telo of [{ zacetek: '2030-06-01T10:00' }, { status: 'PREKLICANA' }, { naziv: 'Nov naziv', status: 'PREKLICANA' }]) {
    it(`nedovoljeno polje ${JSON.stringify(Object.keys(telo))} vrne 400`, () => {
      assert.deepEqual(preveriSpremembe(telo), { koda: 400, napaka: NAPAKA_POLJA });
    });
  }

  const neveljavni = [
    ['naziv z 2 znakoma', { naziv: 'ab' }],
    ['naziv s 121 znaki', { naziv: 'a'.repeat(121) }],
    ['naziv iz samih presledkov', { naziv: '   ' }],
    ['naziv, ki ni niz', { naziv: 123 }],
    ['prazen opis', { opis: '' }],
    ['opis z 2001 znaki', { opis: 'a'.repeat(2001) }],
    ['lokacija z 2 znakoma', { lokacija: 'MB' }],
    ['lokacija z 201 znakom', { lokacija: 'a'.repeat(201) }],
    ['lokacija null', { lokacija: null }],
    ['steviloMest 0', { steviloMest: 0 }],
    ['steviloMest -1', { steviloMest: -1 }],
    ['steviloMest 2.5', { steviloMest: 2.5 }],
    ['steviloMest kot niz "5"', { steviloMest: '5' }]
  ];
  for (const [opis, telo] of neveljavni) {
    it(`${opis} vrne 400`, () => {
      assert.equal(preveriSpremembe(telo).koda, 400);
    });
  }

  it('mejne vrednosti so veljavne', () => {
    for (const telo of [{ naziv: 'abc' }, { naziv: 'a'.repeat(120) }, { opis: 'a'.repeat(2000) }, { lokacija: 'a'.repeat(200) }, { steviloMest: 1 }]) {
      assert.deepEqual(preveriSpremembe(telo), { spremembe: telo });
    }
  });

  it('delni vnos vrne samo poslana polja, obrezana', () => {
    assert.deepEqual(preveriSpremembe({ opis: '  Nov opis  ' }), { spremembe: { opis: 'Nov opis' } });
  });

  it('vsa štiri polja hkrati so veljavna', () => {
    const telo = { naziv: 'Nov naziv', opis: 'Nov opis', lokacija: 'FERI, Maribor', steviloMest: 10 };
    assert.deepEqual(preveriSpremembe(telo), { spremembe: telo });
  });
});

describe('Urejanje akcije – število mest (PS 3)', () => {
  it('manj mest od zasedenih vrne 409 s številom zasedenih', () => {
    assert.deepEqual(preveriSteviloMest(2, 3), {
      koda: 409,
      napaka: 'Število mest ne sme biti manjše od zasedenih (3)'
    });
  });

  it('enako ali več mest od zasedenih je dovoljeno', () => {
    assert.equal(preveriSteviloMest(3, 3), null);
    assert.equal(preveriSteviloMest(5, 3), null);
  });
});

describe('Urejanje akcije – shranjevanje (PS 1)', () => {
  afterEach(() => mock.restoreAll());

  it('posodobi samo objavljeno akcijo, ki se še ni začela, in samo poslana polja', async () => {
    const a = akcija('14:00', '16:00');
    const posodobitev = mock.method(Akcija, 'findOneAndUpdate', async () => a);

    assert.equal(await urediAkcijo(a._id, { naziv: 'Nov naziv' }, ZDAJ), a);

    const [filter, sprememba, moznosti] = posodobitev.mock.calls[0].arguments;
    assert.equal(filter._id, a._id);
    assert.equal(filter.status, 'OBJAVLJENA');
    assert.deepEqual(filter.zacetek, { $gt: ZDAJ });
    assert.deepEqual(sprememba, { $set: { naziv: 'Nov naziv' } });
    assert.equal(moznosti.runValidators, true);
  });

  it('če se je stanje vmes spremenilo, vrne null', async () => {
    mock.method(Akcija, 'findOneAndUpdate', async () => null);
    assert.equal(await urediAkcijo(new mongoose.Types.ObjectId(), { opis: 'Opis' }, ZDAJ), null);
  });
});

describe('Urejanje akcije – lastništvo in vloga (PS 5)', () => {
  const a = akcija('14:00', '16:00');

  it('organizator iste organizacije sme urejati akcijo', () => {
    assert.equal(pripadaOrganizaciji({ organizacijaId: a.organizacijaId }, a), true);
  });

  it('organizator druge organizacije ne sme urejati akcije (→ 404)', () => {
    assert.equal(pripadaOrganizaciji({ organizacijaId: new mongoose.Types.ObjectId() }, a), false);
  });

  for (const vloga of ['STUDENT', 'SKRBNIK']) {
    it(`vloga ${vloga} dobi 403`, () => {
      const res = odgovor();
      let naprej = false;
      zahtevajVlogo('ORGANIZATOR')({ uporabnik: { vloga } }, res, () => (naprej = true));
      assert.equal(res.koda, 403);
      assert.equal(naprej, false);
    });
  }
});
