// Čiste funkcije za filtriranje in skrajšanje odgovorov API-ja (brez odvisnosti, testirane).

const CASOVNI_PAS = 'Europe/Ljubljana';

export function datumAkcije(iso) {
  // YYYY-MM-DD v slovenskem času
  return new Date(iso).toLocaleDateString('sv-SE', { timeZone: CASOVNI_PAS });
}

export function filtrirajAkcije(akcije, { kraj, datum } = {}) {
  const iskaniKraj = kraj ? kraj.trim().toLowerCase() : '';
  return akcije.filter(
    (a) =>
      (!iskaniKraj || String(a.lokacija || '').toLowerCase().includes(iskaniKraj)) &&
      (!datum || datumAkcije(a.zacetek) === datum)
  );
}

export function povzetekAkcije(a) {
  const povzetek = {
    id: a._id,
    naziv: a.naziv,
    lokacija: a.lokacija,
    zacetek: a.zacetek,
    konec: a.konec,
    status: a.status,
    steviloMest: a.steviloMest,
    zasedena: a.zasedena,
    prostaMesta: a.prostaMesta
  };
  if (a.organizacijaId && typeof a.organizacijaId === 'object') povzetek.organizacija = a.organizacijaId.naziv;
  if (a.novihPrijav !== undefined) povzetek.novihPrijav = a.novihPrijav;
  return povzetek;
}

export function preveriTermin(zacetek, konec, zdaj = new Date()) {
  const z = new Date(zacetek);
  const k = new Date(konec);
  if (Number.isNaN(z.getTime()) || Number.isNaN(k.getTime())) return 'Neveljaven datum (uporabi ISO 8601, npr. 2027-01-20T10:00:00+01:00).';
  if (z <= zdaj) return 'Začetek mora biti v prihodnosti.';
  if (k <= z) return 'Konec mora biti po začetku.';
  return null;
}
