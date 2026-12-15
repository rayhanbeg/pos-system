import { z } from 'zod';

export const settingsSchema = z.object({
  name: z.string().trim().min(1, 'Enter the shop name').max(120),
  logoUrl: z.union([z.url(), z.literal('')]),
  address: z.string().trim().max(300),
  phone: z.string().trim().max(32),
  vatRate: z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, 'Enter a VAT rate from 0 to 100 percent')
    .refine((value) => Number(value) <= 100, 'VAT rate cannot exceed 100 percent')
    .transform((value) => Math.round(Number(value) * 100)),
  invoicePrefix: z.string().trim().min(1).max(12).regex(/^[A-Za-z0-9]+$/, 'Use letters and numbers only'),
  footer: z.string().trim().max(300),
  defaultPaperSize: z.enum(['thermal', 'a4']),
}).transform(({ vatRate, ...settings }) => ({ ...settings, vatBasisPoints: vatRate }));
