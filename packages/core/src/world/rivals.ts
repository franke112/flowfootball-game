import { hashSeed } from "../rng";

const RIVAL_NAMES: readonly string[] = (
  "Aldwark Amblecote Arkendale Askerton Aysgill Balkholme Bardsea Barkisland Beckermet Beeford " +
  "Bilbrough Blaxton Bolsterstone Brackenbury Bradnop Brandesby Brearton Brimham Broxholme Buckden " +
  "Burnsall Cadeby Caldbeck Cantley Carperby Cawthorne Clapdale Claxby Cleasby Coldcotes Conistone " +
  "Copgrove Cowesby Cracoe Crambeck Crosland Cundall Danthorpe Darnbrook Denaby Dowthwaite Drewton " +
  "Eavestone Eldroth Ellerker Elslack Embsay Everthorpe Faceby Farnley Felliscliffe Fewston Firbeck " +
  "Flasby Foggathorpe Garsdale Gilberdyke Girsby Greasbrough Grewelthorpe Gribthorpe Halsham " +
  "Harlthorpe Hartoft Hebden Hesketh Hollym Hornby Hovingham Hunsingore Ingerthorpe Kelbrook Kettlewell " +
  "Kexbrough Kilnsea Kirkbymoor Langcliffe Laskill Laverton Leavening Linthwaite Lockton Malham " +
  "Marishes Mewith Mickleby Nafferton Nesfield Newsholme Osgodby Oughtershaw Pockley Preesall " +
  "Rathmell Rawcliffe Redmire Rillington Roecliffe Rosedale Ruswarp Sawdon Scackleton Seathwaite " +
  "Skelding Skirethorne Sleightholme Snilesworth Staintondale Starbotton Swinithwaite Thirlby " +
  "Thixendale Thoralby Threshfield Ulleskelf Wadworth Wensley Whixley Wigginton Winksley Yearsley"
).split(" ");

export type RivalLead = "striker" | "winger" | "midfielder";

const LEADS: readonly RivalLead[] = ["striker", "winger", "midfielder"];

export interface RivalMen {
  readonly leads: Readonly<Record<RivalLead, string>>;

  readonly rest: readonly string[];
}

export function rivalMen(club: string): RivalMen {
  const out: string[] = [];
  for (let i = 0; out.length < 10; i++) {
    const name = RIVAL_NAMES[hashSeed(`${club}|man|${i}`) % RIVAL_NAMES.length];
    if (name && !out.includes(name)) out.push(name);
  }
  return {
    leads: Object.fromEntries(LEADS.map((lead, i) => [lead, out[i]])) as Record<RivalLead, string>,
    rest: out.slice(LEADS.length),
  };
}

export function rivalLead(scorer: string): RivalLead | null {
  const last = scorer.trim().split(/\s+/).pop() ?? "";
  return /^the /.test(scorer) ? (LEADS.find((lead) => lead === last) ?? null) : null;
}

export function theirMan(club: string, scorer: string): string {
  const lead = rivalLead(scorer);
  return lead ? rivalMen(club).leads[lead] : scorer;
}

export const RIVAL_SURNAMES = RIVAL_NAMES;
