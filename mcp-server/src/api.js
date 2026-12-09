// Odjemalec za obstoječi Volunteero REST API (backend/).
// Poverilnice agenta pridejo iz okoljskih spremenljivk, nikoli iz datotek v repozitoriju.

const PRIVZETI_URL = 'http://localhost:5050/api';
const CASOVNA_OMEJITEV_MS = 90_000; // brezplačni Render se zbuja do ~1 minute

export class NapakaApi extends Error {
  constructor(status, sporocilo) {
    super(sporocilo);
    this.status = status;
  }
}

export function preberiNastavitve(env = process.env) {
  return {
    url: (env.VOLUNTEERO_API_URL || PRIVZETI_URL).replace(/\/+$/, ''),
    eposta: env.VOLUNTEERO_EPOSTA || '',
    geslo: env.VOLUNTEERO_GESLO || ''
  };
}

export function ustvariOdjemalca(nastavitve, fetchFn = globalThis.fetch) {
  let zeton = null;

  async function zahtevaj(pot, { metoda = 'GET', telo, sZetonom = false } = {}) {
    const glave = { 'Content-Type': 'application/json' };
    if (sZetonom) glave.Authorization = `Bearer ${zeton}`;

    let odgovor;
    try {
      odgovor = await fetchFn(nastavitve.url + pot, {
        method: metoda,
        headers: glave,
        body: telo === undefined ? undefined : JSON.stringify(telo),
        signal: AbortSignal.timeout(CASOVNA_OMEJITEV_MS)
      });
    } catch (napaka) {
      throw new NapakaApi(0, `Backend ni dosegljiv (${nastavitve.url}): ${napaka.message}`);
    }

    const podatki = await odgovor.json().catch(() => ({}));
    if (!odgovor.ok) {
      throw new NapakaApi(odgovor.status, podatki.napaka || `HTTP ${odgovor.status}`);
    }
    return podatki;
  }

  // Agent se prijavi prek obstoječe prijave (POST /api/vpis) z ločenim računom organizatorja.
  async function prijava() {
    if (!nastavitve.eposta || !nastavitve.geslo) {
      throw new NapakaApi(401, 'Manjkata okoljski spremenljivki VOLUNTEERO_EPOSTA in VOLUNTEERO_GESLO (račun agenta).');
    }
    const odgovor = await zahtevaj('/vpis', {
      metoda: 'POST',
      telo: { eposta: nastavitve.eposta, geslo: nastavitve.geslo }
    });
    if (odgovor.vloga !== 'ORGANIZATOR') {
      throw new NapakaApi(403, `Račun agenta mora imeti vlogo ORGANIZATOR (ima ${odgovor.vloga}).`);
    }
    zeton = odgovor.zeton;
  }

  async function zahtevajPrijavljen(pot, moznosti = {}) {
    if (!zeton) await prijava();
    try {
      return await zahtevaj(pot, { ...moznosti, sZetonom: true });
    } catch (napaka) {
      if (napaka.status !== 401) throw napaka;
      // žeton je potekel (velja 1 dan) – prijavi se znova in poskusi še enkrat
      zeton = null;
      await prijava();
      return zahtevaj(pot, { ...moznosti, sZetonom: true });
    }
  }

  return {
    javneAkcije: () => zahtevaj('/akcije'),
    mojeAkcije: () => zahtevajPrijavljen('/akcije/moje'),
    ustvariAkcijo: (podatki) => zahtevajPrijavljen('/akcije', { metoda: 'POST', telo: podatki }),
    prekliciAkcijo: (id) => zahtevajPrijavljen(`/akcije/${encodeURIComponent(id)}/preklici`, { metoda: 'PATCH' })
  };
}
