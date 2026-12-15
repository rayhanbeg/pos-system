import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Counter } from '../models/Counter.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

export const authRoutes = Router();

const empty = z.object({});
const email = z.email().trim().max(254).transform((value) => value.toLowerCase());
const passwordRules = z.string().min(6, 'Use at least 6 characters').max(128);
const matchingPasswords = (value) => value.password === value.confirmPassword;
const setupSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(80), email, password: passwordRules, confirmPassword: z.string().min(1) }).refine(matchingPasswords, { path: ['confirmPassword'], message: 'Passwords do not match' }),
  params: empty, query: empty,
});
const loginSchema = z.object({ body: z.object({ email, password: z.string().min(1).max(128) }), params: empty, query: empty });
const passwordSchema = z.object({
  body: z.object({ currentPassword: z.string().min(1).max(128), password: passwordRules, confirmPassword: z.string().min(1) }).refine(matchingPasswords, { path: ['confirmPassword'], message: 'Passwords do not match' }),
  params: empty, query: empty,
});
const userCreateSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(80), email, role: z.enum(['admin', 'cashier']) }),
  params: empty, query: empty,
});
const userIdSchema = z.object({ body: z.object({}), params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }), query: empty });
const userUpdateSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(80).optional(), role: z.enum(['admin', 'cashier']).optional(), active: z.boolean().optional() }).refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update'),
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }), query: empty,
});
const publicUser = (user) => ({ id: String(user._id), name: user.name, email: user.email, role: user.role, active: user.active, mustChangePassword: Boolean(user.mustChangePassword) });
const tokenLifetime = /^(\d+)([smhd])$/.exec(env.JWT_EXPIRES_IN);
const lifetimeMultiplier = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[tokenLifetime[2]];
const cookieOptions = { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'lax', path: '/', maxAge: Number(tokenLifetime[1]) * lifetimeMultiplier };

async function withAdminLock(work) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const lock = await Counter.findOneAndUpdate({ _id: 'user-admin-lock' }, { $inc: { sequence: 1 } }, { new: true, session });
      if (!lock) throw new Error('Admin account lock is not initialized');
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

function isActiveAdmin(user) { return user.role === 'admin' && user.active; }
async function ensureActiveAdminRemains(session, target) {
  if (isActiveAdmin(target)) {
    const count = await User.countDocuments({ role: 'admin', active: true }).session(session);
    if (count <= 1) {
      const error = new Error('The last active admin cannot be deactivated or changed to cashier');
      error.status = 409;
      throw error;
    }
  }
}
function temporaryPassword() { return `Aa1!${randomBytes(24).toString('base64url')}`; }
function duplicateEmail(error, res) {
  if (error?.code !== 11000) return false;
  res.status(409).json({ message: 'An account with this email already exists' });
  return true;
}

authRoutes.get('/setup-status', async (_req, res, next) => {
  try { res.json({ setupRequired: !(await User.exists({})) }); } catch (error) { next(error); }
});

authRoutes.post('/setup', validate(setupSchema), async (req, res, next) => {
  try {
    const { name, email: accountEmail, password } = req.validated.body;
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await withAdminLock(async (session) => {
      if (await User.exists({}).session(session)) {
        const error = new Error('Initial setup has already been completed');
        error.status = 409;
        throw error;
      }
      const [created] = await User.create([{ name, email: accountEmail, passwordHash, role: 'admin' }], { session });
      return created;
    });
    res.status(201).json({ user: publicUser(user) });
  } catch (error) { if (!duplicateEmail(error, res)) next(error); }
});

authRoutes.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { email: accountEmail, password } = req.validated.body;
    const user = await User.findOne({ email: accountEmail, active: true }).select('+passwordHash +tokenVersion');
    const valid = user && await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ message: 'Invalid email or password' });
    const token = jwt.sign({ sub: user.id, tokenVersion: user.tokenVersion }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
    res.cookie('pos_session', token, cookieOptions);
    res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
});

authRoutes.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

authRoutes.post('/password', requireAuth, validate(passwordSchema), async (req, res, next) => {
  try {
    const { currentPassword, password } = req.validated.body;
    const user = await User.findById(req.user._id).select('+passwordHash +tokenVersion');
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) return res.status(400).json({ message: 'Current password is incorrect' });
    const passwordHash = await bcrypt.hash(password, 12);
    const changed = await User.findOneAndUpdate(
      { _id: user._id, passwordHash: user.passwordHash, tokenVersion: user.tokenVersion },
      { $set: { passwordHash, mustChangePassword: false }, $inc: { tokenVersion: 1 } },
      { new: true },
    );
    if (!changed) return res.status(409).json({ message: 'Password changed in another session. Sign in again.' });
    res.clearCookie('pos_session', { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'lax', path: '/' });
    res.status(204).end();
  } catch (error) { next(error); }
});

authRoutes.get('/users', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const users = await User.find({}).select('_id name email role active mustChangePassword createdAt').sort({ name: 1 }).lean();
    res.json({ items: users.map(publicUser) });
  } catch (error) { next(error); }
});

authRoutes.post('/users', requireAuth, requireRole('admin'), validate(userCreateSchema), async (req, res, next) => {
  try {
    const { name, email: accountEmail, role } = req.validated.body;
    const temporary = temporaryPassword();
    const passwordHash = await bcrypt.hash(temporary, 12);
    const user = await withAdminLock(async (session) => {
      const [created] = await User.create([{ name, email: accountEmail, passwordHash, role, active: true, mustChangePassword: true }], { session });
      return created;
    });
    res.status(201).json({ user: publicUser(user), temporaryPassword: temporary });
  } catch (error) { if (!duplicateEmail(error, res)) next(error); }
});

authRoutes.patch('/users/:id', requireAuth, requireRole('admin'), validate(userUpdateSchema), async (req, res, next) => {
  try {
    const { id } = req.validated.params;
    const changes = req.validated.body;
    const user = await withAdminLock(async (session) => {
      const target = await User.findById(id).session(session);
      if (!target) {
        const error = new Error('User not found'); error.status = 404; throw error;
      }
      if (isActiveAdmin(target) && (changes.role === 'cashier' || changes.active === false)) await ensureActiveAdminRemains(session, target);
      if (changes.name !== undefined) target.name = changes.name;
      if (changes.role !== undefined) target.role = changes.role;
      if (changes.active !== undefined) target.active = changes.active;
      await target.save({ session });
      return target;
    });
    res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
});

authRoutes.post('/users/:id/reset-password', requireAuth, requireRole('admin'), validate(userIdSchema), async (req, res, next) => {
  try {
    const temporary = temporaryPassword();
    const passwordHash = await bcrypt.hash(temporary, 12);
    const user = await User.findByIdAndUpdate(req.validated.params.id, { $set: { passwordHash, mustChangePassword: true }, $inc: { tokenVersion: 1 } }, { new: true }).select('_id name email role active mustChangePassword');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user: publicUser(user), temporaryPassword: temporary });
  } catch (error) { next(error); }
});

authRoutes.post('/logout', (_req, res) => {
  res.clearCookie('pos_session', { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'lax', path: '/' });
  res.status(204).end();
});
