import { z } from 'zod';

const moneyInTaka = z.string().trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter a price with up to two decimal places')
  .transform((value) => Math.round(Number(value) * 100));

export const productSchema = z.object({
  name: z.string().trim().min(1, 'Enter a product name').max(120),
  sku: z.string().trim().min(1, 'Enter an SKU').max(64),
  barcode: z.string().trim().max(64),
  category: z.string().min(1, 'Choose a category'),
  brand: z.string().trim().max(80),
  unit: z.string().trim().min(1, 'Enter a unit').max(24),
  purchasePrice: moneyInTaka,
  sellingPrice: moneyInTaka,
  quantity: z.coerce.number().min(0, 'Enter zero or more').max(1_000_000).finite(),
  quantityReason: z.string().trim().max(240),
  lowStockLimit: z.coerce.number().min(0, 'Enter zero or more').finite(),
  imageUrl: z.union([z.url(), z.literal('')]),
  active: z.boolean(),
}).transform(({ purchasePrice, sellingPrice, ...fields }) => ({
  ...fields,
  purchasePricePaisa: purchasePrice,
  sellingPricePaisa: sellingPrice,
}));

export function paisaToTakaInput(paisa = 0) {
  return (paisa / 100).toFixed(2);
}
