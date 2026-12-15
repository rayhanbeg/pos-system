import mongoose from 'mongoose';

const shopSettingsSchema = new mongoose.Schema({
  _id: { type: String, default: 'shop' },
  name: { type: String, trim: true, maxlength: 120, default: '' },
  logoUrl: { type: String, trim: true, default: '' },
  address: { type: String, trim: true, maxlength: 300, default: '' },
  phone: { type: String, trim: true, maxlength: 32, default: '' },
  vatBasisPoints: { type: Number, min: 0, max: 10_000, default: 0 },
  invoicePrefix: { type: String, trim: true, uppercase: true, maxlength: 12, default: 'INV' },
  footer: { type: String, trim: true, maxlength: 300, default: '' },
  defaultPaperSize: { type: String, enum: ['thermal', 'a4'], default: 'a4' },
}, { timestamps: true, versionKey: false });

export const ShopSettings = mongoose.model('ShopSettings', shopSettingsSchema);
