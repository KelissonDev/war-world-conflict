import { z } from 'zod';

const EXPECTED_CONTINENTS = 6;
const EXPECTED_TERRITORIES = 42;

const id = z.string().regex(/^[a-z]+(_[a-z]+)*$/);
const worldMapSchema = z.object({
  edition: z.string().min(1),
  continents: z.array(z.object({ id, name: z.string().min(1), reinforcementBonus: z.int().positive() })),
  territories: z.array(z.object({ id, name: z.string().min(1), continentId: id })),
  connections: z.array(z.object({ from: id, to: id, type: z.enum(['terrestre', 'maritima']) })),
});

function duplicates(values: string[]): string[] {
  return [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];
}

/** Devolve todos os problemas encontrados nos dados do mapa; lista vazia se estiver válido. */
export function validateWorldMap(data: unknown): string[] {
  const parsed = worldMapSchema.safeParse(data);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);

  const { continents, territories, connections } = parsed.data;
  const problems: string[] = [];
  if (continents.length !== EXPECTED_CONTINENTS) problems.push(`Há ${continents.length} continentes em vez de ${EXPECTED_CONTINENTS}.`);
  if (territories.length !== EXPECTED_TERRITORIES) problems.push(`Há ${territories.length} territórios em vez de ${EXPECTED_TERRITORIES}.`);

  const allIds = [...continents, ...territories].map((x) => x.id);
  for (const d of duplicates(allIds)) problems.push(`ID repetido: ${d}.`);
  for (const d of duplicates(territories.map((t) => t.name))) problems.push(`Nome repetido: ${d}.`);

  const continentIds = new Set(continents.map((c) => c.id));
  for (const t of territories) {
    if (!continentIds.has(t.continentId)) problems.push(`${t.id} refere o continente inexistente ${t.continentId}.`);
  }
  for (const c of continents) {
    if (!territories.some((t) => t.continentId === c.id)) problems.push(`O continente ${c.id} não tem territórios.`);
  }

  const neighbours = new Map(territories.map((t) => [t.id, new Set<string>()]));
  for (const { from, to } of connections) {
    const a = neighbours.get(from);
    const b = neighbours.get(to);
    if (!a || !b) {
      problems.push(`A ligação ${from}–${to} refere um território inexistente.`);
    } else if (from === to) {
      problems.push(`${from} está ligado a si próprio.`);
    } else if (a.has(to)) {
      problems.push(`Ligação repetida: ${from}–${to}.`);
    } else {
      a.add(to);
      b.add(from);
    }
  }

  const reached = new Set(territories.slice(0, 1).map((t) => t.id));
  for (const t of reached) for (const n of neighbours.get(t)!) reached.add(n);
  for (const t of territories) if (!reached.has(t.id)) problems.push(`${t.id} é inalcançável a partir de ${territories[0]!.id}.`);
  return problems;
}
