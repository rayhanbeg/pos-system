import { Router } from 'express';
import { ShopSettings } from '../models/ShopSettings.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { shopSettingsSchema } from '../validation/settingsSchemas.js';
import { createShopImageSignature } from '../services/cloudinary.js';

export const settingsRoutes = Router();
settingsRoutes.use(requireAuth);

const defaults = {
  id: 'shop', name: '', logoUrl: '', address: '', phone: '', vatBasisPoints: 0,
  invoicePrefix: 'INV', footer: '', defaultPaperSize: 'a4',
};

function serializeSettings(settings) {
  if (!settings) return defaults;
  const result = typeof settings.toObject === 'function' ? settings.toObject() : settings;
  const { _id, __v, ...fields } = result;
  return { id: String(_id), ...fields };
}

settingsRoutes.get('/shop', async (_req, res) => {
  const settings = await ShopSettings.findById('shop').lean();
  res.json({ settings: serializeSettings(settings) });
});

settingsRoutes.put('/shop', requireRole('admin'), validate(shopSettingsSchema), async (req, res) => {
  const settings = await ShopSettings.findByIdAndUpdate('shop', { $set: req.validated.body }, {
    new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true,
  });
  res.json({ settings: serializeSettings(settings) });
});

settingsRoutes.post('/shop-logo-signature', requireRole('admin'), (_req, res, next) => {
  try { res.json(createShopImageSignature(Math.floor(Date.now() / 1000))); }
  catch (error) { next(error); }
});
