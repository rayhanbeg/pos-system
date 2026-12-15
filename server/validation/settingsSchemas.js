import { z } from 'zod';

const safeUrl = z.url().refine((value) => {
  try { return ['http:', 'https:'].includes(new URL(value).protocol); }
  catch { return false; }
}, 'Use an HTTP or HTTPS URL');

export const shopSettingsSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(120),
    logoUrl: z.union([safeUrl, z.literal('')]).optional().default(''),
    address: z.string().trim().max(300).optional().default(''),
    phone: z.string().trim().max(32).optional().default(''),
    vatBasisPoints: z.number().int().min(0).max(10_000),
    invoicePrefix: z.string().trim().regex(/^[A-Za-z0-9]{1,12}$/).transform((value) => value.toUpperCase()),
    footer: z.string().trim().max(300).optional().default(''),
    defaultPaperSize: z.enum(['thermal', 'a4']),
  }), params: z.object({}), query: z.object({}),
});
