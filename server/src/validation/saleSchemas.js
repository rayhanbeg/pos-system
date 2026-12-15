import { z } from 'zod';

const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
const quantity = z.number().finite().positive().max(1_000_000)
  .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-8, 'Use no more than three decimal places');

export const lookupProductSchema = z.object({
  body: z.object({}), params: z.object({}),
  query: z.object({ barcode: z.string().trim().min(1).max(64) }),
});

export const customerListSchema = z.object({
  body: z.object({}), params: z.object({}),
  query: z.object({ q: z.string().trim().max(100).optional().default(''), page: z.coerce.number().int().min(1).optional().default(1), limit: z.coerce.number().int().min(1).max(100).optional().default(50) }),
});

export const customerCreateSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(100), phone: z.string().trim().max(32).optional().default('') }),
  params: z.object({}), query: z.object({}),
});

export const saleIdSchema = z.object({ body: z.object({}), params: z.object({ id }), query: z.object({}) });

export const cashierIdSchema = z.object({ body: z.object({}), params: z.object({}), query: z.object({}) });
export const customerIdSchema = z.object({ body: z.object({}), params: z.object({ id }), query: z.object({}) });
export const customerDetailSchema = z.object({
  body: z.object({}), params: z.object({ id }),
  query: z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) }),
});

export const saleListSchema = z.object({
  body: z.object({}), params: z.object({}),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    cashierId: id.optional(),
    payment: z.enum(['cash', 'bkash', 'nagad', 'card']).optional(),
    status: z.enum(['completed', 'partially_returned', 'returned', 'voided']).optional(),
    q: z.string().trim().max(100).optional().default(''),
  }),
});

const paymentMethod = z.enum(['cash', 'bkash', 'nagad', 'card']);

export const saleReturnSchema = z.object({
  body: z.object({
    items: z.array(z.object({ saleItemIndex: z.number().int().min(0), quantity })).min(1).max(100)
      .refine((items) => new Set(items.map(({ saleItemIndex }) => saleItemIndex)).size === items.length, 'A sale item can only appear once'),
    reason: z.string().trim().min(1).max(240),
    refundMethod: paymentMethod.default('cash'),
  }), params: z.object({ id }), query: z.object({}),
});

export const dueCollectionSchema = z.object({
  body: z.object({
    amountPaisa: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    method: paymentMethod,
    reference: z.string().trim().max(100).optional().default(''),
  }), params: z.object({ id }), query: z.object({}),
});

export const saleVoidSchema = z.object({
  body: z.object({ reason: z.string().trim().min(1).max(240), refundMethod: paymentMethod.default('cash') }),
  params: z.object({ id }), query: z.object({}),
});

export const createSaleSchema = z.object({
  body: z.object({
    items: z.array(z.object({ productId: id, quantity })).min(1).max(100)
      .refine((items) => new Set(items.map(({ productId }) => productId.toLowerCase())).size === items.length, 'A product can only appear once'),
    discountPaisa: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
    vatBasisPoints: z.number().int().min(0).max(10_000).default(0),
    customerId: id.optional().nullable(),
    customerName: z.string().trim().max(100).optional().default(''),
    customerPhone: z.string().trim().max(32).optional().default(''),
    payments: z.array(z.object({
      method: z.enum(['cash', 'bkash', 'nagad', 'card']),
      amountPaisa: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
      reference: z.string().trim().max(100).optional().default(''),
    })).max(10).default([]),
  }).refine(({ customerId, customerName, customerPhone }) => !customerPhone || customerId || customerName, {
    path: ['customerName'], message: 'Enter a customer name when providing a mobile number',
  }), params: z.object({}), query: z.object({}),
});
