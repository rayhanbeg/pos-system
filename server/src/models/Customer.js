import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  phone: { type: String, trim: true, maxlength: 32, default: '' },
  active: { type: Boolean, default: true },
}, { timestamps: true });

customerSchema.index({ name: 1, phone: 1 });

export const Customer = mongoose.model('Customer', customerSchema);
