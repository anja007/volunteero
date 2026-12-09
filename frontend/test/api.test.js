import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { STATUSI, klic, oblikujUro, lahkoPreklicem, lahkoUredim, podatkiUrejanja } from '../src/api.js';

const shramba = new Map();
globalThis.localStorage = { getItem: (k) => shramba.get(k) ?? null };

let zadnjiKlic;
function nastaviFetch(ok, telo) {
  globalThis.fetch = async (url, moznosti) => {
    zadnjiKlic = { url, moznosti };
    return { ok, json: async () => telo };
  };
}

describe('api.js', () => {
  beforeEach(() => shramba.clear());

  it('klic vrne podatke ob uspešnem odgovoru', async () => {
    nastaviFetch(true, [{ naziv: 'Akcija' }]);
    assert.deepEqual(await klic('/akcije'), [{ naziv: 'Akcija' }]);
  });

  it('klic pošlje žeton prijavljenega uporabnika', async () => {
    shramba.set('zeton', 'abc');
    nastaviFetch(true, {});
    await klic('/prijave/moje');
    assert.equal(zadnjiKlic.moznosti.headers.Authorization, 'Bearer abc');
  });

  it('klic ob napaki vrže sporočilo strežnika', async () => {
    nastaviFetch(false, { napaka: 'Napačen e-naslov ali geslo' });
    await assert.rejects(() => klic('/vpis', 'POST', {}), { message: 'Napačen e-naslov ali geslo' });
  });

  it('oblikujUro vrne uro in minute', () => {
    assert.match(oblikujUro('2030-05-10T09:05:00'), /09[:.]05/);
  });

  it('vsi statusi imajo oznako', () => {
    for (const s of ['ODDANA', 'POTRJENA', 'KONFLIKT', 'CAKALNA_VRSTA', 'ZAVRNJENA', 'PREKLICANA', 'UDELEZEN']) {
      assert.ok(STATUSI[s]);
    }
  });
});

describe('lahkoPreklicem (US-14)', () => {
  const zdaj = new Date('2030-05-10T12:00:00');

  it('prihodnjo objavljeno akcijo je mogoče preklicati', () => {
    assert.equal(lahkoPreklicem({ status: 'OBJAVLJENA', zacetek: '2030-05-10T14:00:00' }, zdaj), true);
  });

  it('akcije, ki se je že začela, ni mogoče preklicati', () => {
    assert.equal(lahkoPreklicem({ status: 'OBJAVLJENA', zacetek: '2030-05-10T09:00:00' }, zdaj), false);
  });

  it('preklicane in zaključene akcije ni mogoče preklicati', () => {
    for (const status of ['PREKLICANA', 'ZAKLJUCENA']) {
      assert.equal(lahkoPreklicem({ status, zacetek: '2030-05-10T14:00:00' }, zdaj), false);
    }
  });
});

describe('lahkoUredim (US-16)', () => {
  const zdaj = new Date('2030-05-10T12:00:00');

  it('prihodnjo objavljeno akcijo je mogoče urejati', () => {
    assert.equal(lahkoUredim({ status: 'OBJAVLJENA', zacetek: '2030-05-10T14:00:00' }, zdaj), true);
  });

  it('akcije, ki se je že začela, ni mogoče urejati', () => {
    assert.equal(lahkoUredim({ status: 'OBJAVLJENA', zacetek: '2030-05-10T09:00:00' }, zdaj), false);
  });

  it('preklicane in zaključene akcije ni mogoče urejati', () => {
    for (const status of ['PREKLICANA', 'ZAKLJUCENA']) {
      assert.equal(lahkoUredim({ status, zacetek: '2030-05-10T14:00:00' }, zdaj), false);
    }
  });
});

describe('podatkiUrejanja (US-16)', () => {
  it('število mest iz obrazca (niz) pretvori v število', () => {
    const telo = podatkiUrejanja({ naziv: 'Akcija', opis: 'Opis', lokacija: 'Maribor', steviloMest: '4' });
    assert.deepEqual(telo, { naziv: 'Akcija', opis: 'Opis', lokacija: 'Maribor', steviloMest: 4 });
    assert.equal(typeof telo.steviloMest, 'number');
  });

  it('pošlje samo štiri dovoljena polja', () => {
    const telo = podatkiUrejanja({ _id: 'x', naziv: 'A', opis: 'O', lokacija: 'MB', steviloMest: 2, status: 'OBJAVLJENA' });
    assert.deepEqual(Object.keys(telo).sort(), ['lokacija', 'naziv', 'opis', 'steviloMest']);
  });
});
