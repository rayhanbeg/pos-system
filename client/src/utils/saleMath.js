export function lineTotalFromPaisa(pricePaisa, quantity) {
  const milliQuantity = BigInt(Math.round(quantity * 1000));
  return Number((BigInt(pricePaisa) * milliQuantity + 500n) / 1000n);
}

export function calculateVatPaisa(taxablePaisa, basisPoints) {
  return Number((BigInt(taxablePaisa) * BigInt(basisPoints) + 5000n) / 10_000n);
}

