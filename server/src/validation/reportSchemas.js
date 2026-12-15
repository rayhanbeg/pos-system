import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const object = { body: z.object({}), params: z.object({}) };

export const reportRangeSchema = z.object({ ...object, query: z.object({ from: date, to: date }) });
export const reportExportSchema = z.object({
  ...object,
  query: z.object({ from: date, to: date, dataset: z.enum(['products', 'categories', 'payments', 'stock', 'dues']) }),
});

