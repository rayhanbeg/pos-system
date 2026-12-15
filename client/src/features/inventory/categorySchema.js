import { z } from 'zod';

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Enter a category name').max(80),
  description: z.string().trim().max(240),
});
