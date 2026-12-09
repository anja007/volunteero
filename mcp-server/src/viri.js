// Viri (resources): stalen kontekst za agenta – podatkovni model in poslovna pravila.

export const PODATKOVNI_MODEL = `# Volunteero – podatkovni model in pravila

## Entitete (MongoDB, Mongoose)

| Entiteta | Ključna polja |
|---|---|
| Uporabnik | ime, priimek, eposta, vloga (STUDENT, ORGANIZATOR, SKRBNIK), vpisnaStevilka (študent), potrjen, organizacijaId (organizator) |
| Organizacija | naziv, maticnaStevilka (unikatna), kontaktnaEposta, odobrena, aktivna |
| Akcija | organizacijaId, naziv, opis, lokacija, zacetek, konec, steviloMest (≥ 1), status |
| Prijava | studentId, akcijaId (par je unikaten), status, ure, oddanaDne, nastopVVrsto |

## Statusi

- **Akcija:** OBJAVLJENA → PREKLICANA (organizator) ali ZAKLJUCENA.
- **Prijava:** ODDANA → POTRJENA | KONFLIKT | CAKALNA_VRSTA | ZAVRNJENA; POTRJENA → UDELEZEN; aktivne → PREKLICANA.
- Zasedena mesta = prijave POTRJENA + KONFLIKT. prostaMesta = steviloMest − zasedena.

## Pravila

- Javni seznam vsebuje samo akcije OBJAVLJENA, ki se še niso začele.
- Organizator vidi in spreminja samo akcije svoje organizacije; tuja akcija vrne 404.
- Akcijo lahko objavi samo organizator odobrene organizacije; začetek v prihodnosti, konec po začetku.
- Preklic je mogoč samo za OBJAVLJENO akcijo, ki se še ni začela; aktivne prijave (ODDANA, POTRJENA, KONFLIKT, CAKALNA_VRSTA) dobijo status PREKLICANA.
- Prijava študenta se ne sme časovno prekrivati z njegovo potrjeno akcijo; ko se mesto sprosti, napreduje čakalna vrsta.

## Napake API-ja

Odgovor \`{ "napaka": "Sporočilo" }\`: 400 neveljaven vnos, 401 brez žetona, 403 napačna vloga ali neodobrena organizacija, 404 ne obstaja ali tuj vir, 409 konflikt stanja.
`;

export function registrirajVire(server) {
  server.registerResource(
    'podatkovni-model',
    'volunteero://podatkovni-model',
    {
      title: 'Podatkovni model in poslovna pravila',
      description: 'Entitete, statusi, prehodi stanj in pravila aplikacije Volunteero – preberi pred uporabo orodij za pisanje.',
      mimeType: 'text/markdown'
    },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: PODATKOVNI_MODEL }] })
  );
}
