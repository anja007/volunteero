import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { preberiNastavitve, ustvariOdjemalca } from '../src/api.js';
import { filtrirajAkcije, preveriTermin } from '../src/pretvorbe.js';

const odgovor = (status, telo) => ({ ok: status < 400, status, json: async () => telo });

function lazniFetch(odgovori) {
  const klici = [];
  const fetchFn = async (url, moznosti) => {
    klici.push({ url, ...moznosti });
    return odgovori.shift();
  };
  return { fetchFn, klici };
}

const nastavitve = { url: 'http://api.test/api', eposta: 'agent@test.si', geslo: 'skrivno123' };

describe('preberiNastavitve', () => {
  it('uporabi privzeti lokalni API in odstrani zadnjo poševnico', () => {
    assert.equal(preberiNastavitve({}).url, 'http://localhost:5050/api');
    assert.equal(preberiNastavitve({ VOLUNTEERO_API_URL: 'https://x.onrender.com/api/' }).url, 'https://x.onrender.com/api');
  });
});

describe('odjemalec API', () => {
  it('se pred zaščitenim klicem prijavi in pošlje žeton Bearer', async () => {
    const { fetchFn, klici } = lazniFetch([
      odgovor(200, { zeton: 'Z1', vloga: 'ORGANIZATOR' }),
      odgovor(200, [{ _id: 'a1' }])
    ]);
    const akcije = await ustvariOdjemalca(nastavitve, fetchFn).mojeAkcije();
    assert.deepEqual(akcije, [{ _id: 'a1' }]);
    assert.equal(klici[0].url, 'http://api.test/api/vpis');
    assert.equal(klici[1].headers.Authorization, 'Bearer Z1');
  });

  it('brez poverilnic vrne razumljivo napako in ne kliče API-ja', async () => {
    const { fetchFn, klici } = lazniFetch([]);
    await assert.rejects(ustvariOdjemalca({ ...nastavitve, geslo: '' }, fetchFn).mojeAkcije(), /VOLUNTEERO_EPOSTA/);
    assert.equal(klici.length, 0);
  });

  it('zavrne račun, ki ni organizator', async () => {
    const { fetchFn } = lazniFetch([odgovor(200, { zeton: 'Z', vloga: 'STUDENT' })]);
    await assert.rejects(ustvariOdjemalca(nastavitve, fetchFn).mojeAkcije(), { status: 403 });
  });

  it('ob poteklem žetonu (401) se prijavi znova in ponovi klic', async () => {
    const { fetchFn, klici } = lazniFetch([
      odgovor(200, { zeton: 'STAR', vloga: 'ORGANIZATOR' }),
      odgovor(401, { napaka: 'Neveljaven žeton' }),
      odgovor(200, { zeton: 'NOV', vloga: 'ORGANIZATOR' }),
      odgovor(200, [])
    ]);
    await ustvariOdjemalca(nastavitve, fetchFn).mojeAkcije();
    assert.equal(klici[3].headers.Authorization, 'Bearer NOV');
  });

  it('posreduje sporočilo napake iz API-ja s statusom', async () => {
    const { fetchFn } = lazniFetch([
      odgovor(200, { zeton: 'Z', vloga: 'ORGANIZATOR' }),
      odgovor(409, { napaka: 'Akcija je že preklicana' })
    ]);
    await assert.rejects(ustvariOdjemalca(nastavitve, fetchFn).prekliciAkcijo('a'.repeat(24)), {
      status: 409,
      message: 'Akcija je že preklicana'
    });
  });
});

describe('pretvorbe', () => {
  const akcije = [
    { lokacija: 'Lent, Maribor', zacetek: '2027-01-20T09:00:00Z' },
    { lokacija: 'Ljubljana', zacetek: '2027-01-21T09:00:00Z' }
  ];

  it('filtrira po kraju brez razlikovanja črk in po datumu', () => {
    assert.equal(filtrirajAkcije(akcije, { kraj: 'MARIBOR' }).length, 1);
    assert.equal(filtrirajAkcije(akcije, { datum: '2027-01-21' })[0].lokacija, 'Ljubljana');
    assert.equal(filtrirajAkcije(akcije, {}).length, 2);
  });

  it('preveri termin nove akcije', () => {
    const zdaj = new Date('2027-01-01T00:00:00Z');
    assert.equal(preveriTermin('2027-01-20T10:00:00Z', '2027-01-20T12:00:00Z', zdaj), null);
    assert.match(preveriTermin('2026-12-01T10:00:00Z', '2026-12-01T12:00:00Z', zdaj), /prihodnosti/);
    assert.match(preveriTermin('2027-01-20T10:00:00Z', '2027-01-20T09:00:00Z', zdaj), /po začetku/);
    assert.match(preveriTermin('jutri', '2027-01-20T09:00:00Z', zdaj), /Neveljaven/);
  });
});
