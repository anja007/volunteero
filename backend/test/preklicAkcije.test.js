const { describe, it, mock, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Akcija = require('../models/Akcija');
const Prijava = require('../models/Prijava');
const { zahtevajVlogo } = require('../middleware/avtentikacija');
const { pripadaOrganizaciji } = require('../utils/lastnistvo');
const { preveriPreklic, prekliciAkcijo } = require('../services/preklicAkcije');

const ZDAJ = new Date('2030-05-10T12:00:00');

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

describe('Preklic akcije – lastništvo in vloga (PS 6)', () => {
  const a = akcija('14:00', '16:00');

  it('organizator iste organizacije sme preklicati akcijo', () => {
    assert.equal(pripadaOrganizaciji({ organizacijaId: a.organizacijaId }, a), true);
  });

  it('organizator druge organizacije ne sme preklicati akcije', () => {
    assert.equal(pripadaOrganizaciji({ organizacijaId: new mongoose.Types.ObjectId() }, a), false);
  });

  it('brez organizatorja preklic ni dovoljen', () => {
    assert.equal(pripadaOrganizaciji(null, a), false);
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

describe('Preklic akcije – pogoji (PS 1, PS 5)', () => {
  it('prihodnjo objavljeno akcijo je mogoče preklicati', () => {
    assert.equal(preveriPreklic(akcija('14:00', '16:00'), ZDAJ), null);
  });

  it('akcija, ki se je že začela, vrne 409', () => {
    assert.deepEqual(preveriPreklic(akcija('11:00', '13:00'), ZDAJ), {
      koda: 409,
      napaka: 'Akcija se je že začela'
    });
  });

  it('akcija, ki se začne točno zdaj, vrne 409', () => {
    assert.equal(preveriPreklic(akcija('12:00', '13:00'), ZDAJ).koda, 409);
  });

  it('zaključena akcija vrne 409 »Akcija se je že začela«', () => {
    assert.deepEqual(preveriPreklic(akcija('08:00', '10:00', 'ZAKLJUCENA'), ZDAJ), {
      koda: 409,
      napaka: 'Akcija se je že začela'
    });
  });

  it('že preklicane akcije ni mogoče preklicati znova', () => {
    assert.deepEqual(preveriPreklic(akcija('14:00', '16:00', 'PREKLICANA'), ZDAJ), {
      koda: 409,
      napaka: 'Akcija je že preklicana'
    });
  });
});

describe('Preklic akcije – prijave (PS 4)', () => {
  afterEach(() => mock.restoreAll());

  it('prekliče samo aktivne prijave', async () => {
    const a = akcija('14:00', '16:00');
    const posodobitevAkcije = mock.method(Akcija, 'findOneAndUpdate', async () => a);
    const posodobitevPrijav = mock.method(Prijava, 'updateMany', async () => ({ modifiedCount: 3 }));

    const rezultat = await prekliciAkcijo(a._id, ZDAJ);

    const [filterAkcije, spremembaAkcije] = posodobitevAkcije.mock.calls[0].arguments;
    assert.equal(filterAkcije.status, 'OBJAVLJENA');
    assert.deepEqual(filterAkcije.zacetek, { $gt: ZDAJ });
    assert.deepEqual(spremembaAkcije, { status: 'PREKLICANA' });

    const [filter, sprememba] = posodobitevPrijav.mock.calls[0].arguments;
    assert.equal(filter.akcijaId, a._id);
    assert.deepEqual([...filter.status.$in].sort(), ['CAKALNA_VRSTA', 'KONFLIKT', 'ODDANA', 'POTRJENA']);
    for (const status of ['ZAVRNJENA', 'PREKLICANA', 'UDELEZEN']) {
      assert.equal(filter.status.$in.includes(status), false, `${status} se ne sme spremeniti`);
    }
    assert.deepEqual(sprememba, { status: 'PREKLICANA' });
    assert.equal(rezultat.preklicanihPrijav, 3);
  });

  it('če akcije ni bilo mogoče posodobiti, prijave ostanejo nespremenjene', async () => {
    mock.method(Akcija, 'findOneAndUpdate', async () => null);
    const posodobitevPrijav = mock.method(Prijava, 'updateMany', async () => ({ modifiedCount: 0 }));

    assert.equal(await prekliciAkcijo(new mongoose.Types.ObjectId(), ZDAJ), null);
    assert.equal(posodobitevPrijav.mock.callCount(), 0);
  });
});
