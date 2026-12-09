---
name: nova-stran
description: Dodajanje nove strani ali dela strani (gumb, tabela, zavihek) v frontendu (React, Vite) v obstoječem slogu. Uporabi, ko naloga spreminja uporabniški vmesnik v frontend/src/pages ali frontend/src/components.
---

# Nova stran ali komponenta

## Gradniki, ki jih uporabi

- `Naslovnica` (`src/components/Naslovnica.jsx`): glava strani z ikono, naslovom in podnaslovom.
- Vsebina strani v `<div className="vsebina">`; naslovi razdelkov `<h2 className="sekcija">`.
- `Statistika` za številke (ikona, vrednost, opis) v `<div className="statistike">`.
- Tabele: `<div className="tabela-ovoj"><table className="tabela">`, ime v celici `ime-celica`, gumbi desno v `<td className="desno">`.
- Statusi: `<span className={'znacka ' + status}>{STATUSI[status]}</span>` (`STATUSI` iz `src/api.js`).
- Gumbi: `gumb` (glavni), `gumb-mali` (v tabeli). Prazen seznam: `<p className="prazno"><Inbox size={18} />…</p>`.
- Sporočila: `const [toast, prikazi] = useObvestilo();` → `prikazi('Besedilo')`, napaka `prikazi(err.message, true)`; `{toast}` na koncu strani.
- Ikone iz `lucide-react`.

Uporabljaj samo razrede, ki obstajajo v `src/index.css` – pred uporabo preveri z `grep -n "ime-razreda" src/index.css` (npr. `modal-gumbi` ne obstaja). Novega CSS ne dodajaj brez potrebe.

## Podatki

- Vsi klici prek `klic(pot, metoda, telo)` iz `src/api.js`; žeton doda sam.
- Vrednosti iz `<input type="number">` pred klicem API pretvori z `Number()` – input vedno vrne niz (npr. `steviloMest: Number(obrazec.steviloMest)`).
- Napake ujemi v `try/catch` in jih pokaži z `prikazi(err.message, true)`.
- Nepovratno dejanje (preklic, brisanje): pred klicem `window.confirm('…')`, po uspehu ponovno naloži podatke.

## Nova stran

1. Datoteka `src/pages/ImeStrani.jsx`, privzeti izvoz funkcijske komponente.
2. Pot v `src/App.jsx`: `<Route path="/pot" element={zaVlogo('VLOGA', <ImeStrani />)} />` in povezava v `<nav>` za ustrezno vlogo.
3. Postavitev preveri v `docs/06-wireframes.md` in `docs/wireframes/`.

## Pred oddajo

```
cd frontend && npm run lint && npm test && npm run build
```
