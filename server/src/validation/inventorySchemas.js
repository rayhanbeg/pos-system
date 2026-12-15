import { z } from 'zod';

const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
const quantity = z.number().finite().positive().max(1_000_000)
  .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-8, 'Use no more than three decimal places');
const stockQuantity = z.number().finite().min(0).max(1_000_000)
  .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-8, 'Use no more than three decimal places');
const safeUrl = z.url().refine((value) => {
  try { return ['http:', 'https:'].includes(new URL(value).protocol); }
  catch { return false; }
}, 'Use an HTTP or HTTPS URL');
const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const categoryListSchema = z.object({ body: z.object({}), params: z.object({}), query: pageQuery.extend({
  q: z.string().trim().max(100).optional().default(''),
  active: z.enum(['true', 'false']).optional(),
}) });

export const categoryBodySchema = z.object({ body: z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240).optional().default(''),
  active: z.boolean().optional().default(true),
}), params: z.object({}), query: z.object({}) });

export const categoryUpdateSchema = z.object({ body: categoryBodySchema.shape.body.partial().refine((value) => Object.keys(value).length > 0, 'At least one field is required'), params: z.object({ id }), query: z.object({}) });
export const categoryIdSchema = z.object({ body: z.object({}), params: z.object({ id }), query: z.object({}) });

const productFields = {
  name: z.string().trim().min(1).max(120),
  sku: z.string().trim().min(1).max(64),
  barcode: z.string().trim().max(64).optional().default(''),
  category: id,
  brand: z.string().trim().max(80).optional().default(''),
  unit: z.string().trim().min(1).max(24).optional().default('pcs'),
  purchasePricePaisa: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  sellingPricePaisa: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  lowStockLimit: z.number().finite().min(0).refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-8, 'Use no more than three decimal places'),
  imageUrl: z.union([safeUrl, z.literal('')]).optional().default(''),
  active: z.boolean().optional().default(true),
};

export const productListSchema = z.object({ body: z.object({}), params: z.object({}), query: pageQuery.extend({
  q: z.string().trim().max(100).optional().default(''),
  category: id.optional(),
  active: z.enum(['true', 'false']).optional(),
  lowStock: z.enum(['true', 'false']).optional(),
  sort: z.enum(['name', 'stock', 'createdAt', 'sku']).optional().default('name'),
  order: z.enum(['asc', 'desc']).optional().default('asc'),
}) });

export const productCreateSchema = z.object({ body: z.object({
  ...productFields,
  quantity: stockQuantity.optional().default(0),
}), params: z.object({}), query: z.object({}) });
export const productUpdateSchema = z.object({ body: z.object({
  ...productFields,
  quantity: stockQuantity.optional(),
  quantityReason: z.string().trim().max(240).optional(),
}).partial().refine((value) => Object.keys(value).length > 0, 'At least one field is required'), params: z.object({ id }), query: z.object({}) });
export const productIdSchema = z.object({ body: z.object({}), params: z.object({ id }), query: z.object({}) });

export const stockInSchema = z.object({ body: z.object({
  quantity,
  reason: z.string().trim().min(1).max(240),
}), params: z.object({ id }), query: z.object({}) });

export const stockAdjustmentSchema = z.object({ body: z.object({
  quantity,
  direction: z.enum(['increase', 'decrease']),
  reason: z.string().trim().min(1).max(240),
}), params: z.object({ id }), query: z.object({}) });

export const movementListSchema = z.object({ body: z.object({}), params: z.object({}), query: pageQuery.extend({ productId: id.optional() }) });
