export function formatMoney(paisa) {
  if (!Number.isSafeInteger(paisa)) throw new TypeError('Money must be a safe integer number of paisa');
  return new Intl.NumberFormat('en-BD', { style: 'currency', currency: 'BDT', currencyDisplay: 'narrowSymbol' }).format(paisa / 100);
}

export function formatDhakaDate(value, options = {}) {
  return new Intl.DateTimeFormat('en-BD', { dateStyle: 'medium', ...options, timeZone: 'Asia/Dhaka' }).format(new Date(value));
}
