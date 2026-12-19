export interface AllocationLine {
  id: string;
  weight: bigint;
}

/** Allocate minor units exactly; largest remainder, stable line ID tie-break. */
export function allocateMinorUnits(amount: bigint, lines: AllocationLine[]) {
  if (amount < 0n || lines.some((line) => line.weight < 0n) ||
      new Set(lines.map((line) => line.id)).size !== lines.length) throw new Error('Invalid allocation');
  const total = lines.reduce((sum, line) => sum + line.weight, 0n);
  if (!total) {
    if (amount) throw new Error('Positive allocation requires positive weight');
    return lines.map(({ id }) => ({ id, amount: 0n }));
  }
  const parts = lines.map(({ id, weight }) => ({
    id, amount: amount * weight / total, remainder: amount * weight % total
  }));
  let remaining = amount - parts.reduce((sum, part) => sum + part.amount, 0n);
  parts.sort((a, b) => a.remainder === b.remainder ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.remainder > b.remainder ? -1 : 1);
  for (const part of parts) {
    if (!remaining) break;
    part.amount++;
    remaining--;
  }
  return parts.map(({ id, amount }) => ({ id, amount }));
}
