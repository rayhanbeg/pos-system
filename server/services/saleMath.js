export function lineTotalFromPaisa(pricePaisa, quantity) {
  const quantityMilli = BigInt(Math.round(quantity * 1000));
  return Number((BigInt(pricePaisa) * quantityMilli + 500n) / 1000n);
}

export function calculateVatPaisa(taxablePaisa, basisPoints) {
  return Number((BigInt(taxablePaisa) * BigInt(basisPoints) + 5000n) / 10_000n);
}

export function allocatePaisa(totalPaisa, weights) {
  const totalWeight = weights.reduce((sum, weight) => sum + BigInt(Math.max(0, Math.trunc(weight))), 0n);
  if (totalPaisa === 0 || totalWeight === 0n) return weights.map(() => 0);
  const total = BigInt(totalPaisa);
  const parts = weights.map((weight, index) => {
    const numerator = total * BigInt(Math.max(0, Math.trunc(weight)));
    return { index, amount: numerator / totalWeight, remainder: numerator % totalWeight };
  });
  let remaining = total - parts.reduce((sum, part) => sum + part.amount, 0n);
  parts.sort((left, right) => left.remainder === right.remainder ? left.index - right.index : left.remainder > right.remainder ? -1 : 1);
  for (let index = 0; remaining > 0n; index += 1, remaining -= 1n) parts[index].amount += 1n;
  parts.sort((left, right) => left.index - right.index);
  return parts.map(({ amount }) => Number(amount));
}

export function proportionalAmount(totalPaisa, cumulativeQuantity, originalQuantity) {
  const originalMilli = BigInt(Math.round(originalQuantity * 1000));
  const cumulativeMilli = BigInt(Math.round(cumulativeQuantity * 1000));
  const numerator = BigInt(totalPaisa) * cumulativeMilli;
  return Number((numerator + originalMilli / 2n) / originalMilli);
}
