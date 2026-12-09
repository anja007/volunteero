import * as z from 'zod/v4';
import { filtrirajAkcije, povzetekAkcije, preveriTermin } from './pretvorbe.js';

const besedilo = (podatki) => ({
  content: [{ type: 'text', text: typeof podatki === 'string' ? podatki : JSON.stringify(podatki, null, 2) }]
});

const napaka = (e) => ({
  content: [{ type: 'text', text: `Napaka${e.status ? ` ${e.status}` : ''}: ${e.message}` }],
  isError: true
});

const isoDatum = (opis) =>
  z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), { message: 'Pričakovan datum in čas v obliki ISO 8601' })
    .describe(opis);

export function registrirajOrodja(server, api) {
  server.registerTool(
    'seznam_akcij',
    {
      title: 'Javni seznam akcij',
      description:
        'Vrne objavljene prostovoljske akcije, ki se še niso začele (enako kot javni seznam za študente), od najbližje naprej. ' +
        'Neobvezno filtrira po kraju (vsebuje niz, brez razlikovanja velikih in malih črk) in po datumu začetka.',
      inputSchema: z.object({
        kraj: z.string().trim().min(3).max(100).optional().describe('Del imena kraja, vsaj 3 znaki, npr. "Maribor"'),
        datum: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum mora biti v obliki YYYY-MM-DD')
          .optional()
          .describe('Dan začetka akcije, npr. "2027-01-20"')
      }),
      annotations: { readOnlyHint: true }
    },
    async ({ kraj, datum }) => {
      try {
        const akcije = filtrirajAkcije(await api.javneAkcije(), { kraj, datum });
        if (akcije.length === 0) return besedilo('Ni akcij za izbrane filtre.');
        return besedilo(akcije.map(povzetekAkcije));
      } catch (e) {
        return napaka(e);
      }
    }
  );

  server.registerTool(
    'moje_akcije',
    {
      title: 'Akcije organizacije agenta',
      description:
        'Vrne vse akcije organizacije, v katero je prijavljen račun agenta (vloga ORGANIZATOR), z zasedenostjo, prostimi mesti in številom novih prijav. ' +
        'Uporabi ga, da dobiš id akcije za preklici_akcijo.',
      inputSchema: z.object({
        status: z.enum(['OBJAVLJENA', 'PREKLICANA', 'ZAKLJUCENA']).optional().describe('Vrni samo akcije s tem statusom')
      }),
      annotations: { readOnlyHint: true }
    },
    async ({ status }) => {
      try {
        const akcije = (await api.mojeAkcije()).filter((a) => !status || a.status === status);
        if (akcije.length === 0) return besedilo('Organizacija nima akcij s tem pogojem.');
        return besedilo(akcije.map(povzetekAkcije));
      } catch (e) {
        return napaka(e);
      }
    }
  );

  server.registerTool(
    'ustvari_akcijo',
    {
      title: 'Objavi novo akcijo',
      description:
        'Objavi novo prostovoljsko akcijo v imenu organizacije agenta (POST /api/akcije). Organizacija mora biti odobrena. ' +
        'Začetek mora biti v prihodnosti, konec po začetku. Vrne ustvarjeno akcijo z id-jem.',
      inputSchema: z.object({
        naziv: z.string().trim().min(3).max(120).describe('Naslov akcije'),
        opis: z.string().trim().min(10).max(2000).describe('Kaj bodo prostovoljci delali'),
        lokacija: z.string().trim().min(3).max(200).describe('Kraj in naslov, npr. "Lent, Maribor"'),
        zacetek: isoDatum('Začetek, ISO 8601 s časovnim pasom, npr. "2027-01-20T10:00:00+01:00"'),
        konec: isoDatum('Konec, ISO 8601, po začetku'),
        steviloMest: z.number().int().min(1).max(500).describe('Število prostovoljcev, 1–500')
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false }
    },
    async (podatki) => {
      const tezava = preveriTermin(podatki.zacetek, podatki.konec);
      if (tezava) return napaka({ status: 400, message: tezava });
      try {
        return besedilo(povzetekAkcije(await api.ustvariAkcijo(podatki)));
      } catch (e) {
        return napaka(e);
      }
    }
  );

  server.registerTool(
    'preklici_akcijo',
    {
      title: 'Prekliči akcijo',
      description:
        'Prekliče objavljeno akcijo organizacije agenta, ki se še ni začela (PATCH /api/akcije/:id/preklici). ' +
        'NEPOVRATNO: akcija dobi status PREKLICANA, vse aktivne prijave študentov pa prav tako. Pred klicem preveri id z moje_akcije.',
      inputSchema: z.object({
        id: z
          .string()
          .regex(/^[a-f0-9]{24}$/i, 'id mora biti 24-mestni MongoDB ObjectId')
          .describe('id akcije iz moje_akcije')
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true }
    },
    async ({ id }) => {
      try {
        const akcija = await api.prekliciAkcijo(id);
        return besedilo({ sporocilo: 'Akcija preklicana.', akcija: povzetekAkcije(akcija) });
      } catch (e) {
        return napaka(e);
      }
    }
  );
}
