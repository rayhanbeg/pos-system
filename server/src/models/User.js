import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'cashier'], required: true, default: 'cashier' },
  active: { type: Boolean, default: true },
  tokenVersion: { type: Number, default: 0, select: false },
  mustChangePassword: { type: Boolean, default: false },
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
