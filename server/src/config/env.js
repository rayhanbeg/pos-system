import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const runtimeMode = process.env.NODE_ENV || 'development';
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.url().refine((value) => {
    try { return new URL(value).origin === value; } catch { return false; }
  }, 'Must be an origin URL without a path').default('http://localhost:5173'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  API_RATE_LIMIT: z.coerce.number().int().min(100).max(100_000).default(1200),
  LOGIN_RATE_LIMIT: z.coerce.number().int().min(3).max(50).default(10),
  MONGO_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().max(16).regex(/^\d+[smhd]$/, 'Use a number followed by s, m, h or d').refine((value) => {
    const [, amount, unit = ''] = /^(\d+)([smhd])$/.exec(value) || [];
    const seconds = Number(amount) * ({ s: 1, m: 60, h: 3600, d: 86400 }[unit] || 0);
    return Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 31_536_000;
  }, 'Must be between one second and one year').default('8h'),
  COOKIE_SECURE: z.enum(['true', 'false']).optional().transform((value) => value === undefined ? runtimeMode === 'production' : value === 'true'),
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
});

const productionSchema = schema.superRefine((values, context) => {
  if (values.NODE_ENV === 'production') {
    if (!values.COOKIE_SECURE) context.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'Must be true in production' });
    let protocol = '';
    try { protocol = new URL(values.CLIENT_URL).protocol; } catch { /* The URL field reports its own validation error. */ }
    if (protocol !== 'https:') context.addIssue({ code: 'custom', path: ['CLIENT_URL'], message: 'Must use HTTPS in production' });
  }
});

const result = productionSchema.safeParse(process.env);
if (!result.success) {
  console.error('Invalid server environment:', result.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`).join('; '));
  process.exit(1);
}

export const env = result.data;
