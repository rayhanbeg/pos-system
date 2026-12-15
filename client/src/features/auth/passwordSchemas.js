import { z } from 'zod';

const password = z.string().min(6, 'Use at least 6 characters').max(128);

export const setupFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(80),
  email: z.email('Enter a valid email address'),
  password,
  confirmPassword: z.string().min(1, 'Confirm the password'),
}).refine((values) => values.password === values.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export const changePasswordFormSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  password,
  confirmPassword: z.string().min(1, 'Confirm the new password'),
}).refine((values) => values.password === values.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });
