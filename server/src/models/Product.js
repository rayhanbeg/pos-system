import mongoose from 'mongoose';

const stockMovementSchema = new mongoose.Schema({
  type: { type: String, enum: ['initial_stock', 'stock_in', 'manual_adjustment', 'sale', 'sale_return', 'sale_void'], required: true },
  quantityChange: { type: Number, required: true },
  balanceAfter: { type: Number, required: true },
  reason: { type: String, required: true, trim: true, maxlength: 240 },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, _id: true });

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 64 },
  barcode: { type: String, trim: true, sparse: true, unique: true, maxlength: 64 },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
  brand: { type: String, trim: true, maxlength: 80, default: '' },
  unit: { type: String, trim: true, maxlength: 24, default: 'pcs' },
  purchasePricePaisa: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  sellingPricePaisa: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  stock: { type: Number, min: 0, default: 0 },
  lowStockLimit: { type: Number, min: 0, default: 0 },
  imageUrl: { type: String, trim: true, default: '' },
  active: { type: Boolean, default: true },
  stockMovements: { type: [stockMovementSchema], default: [] },
}, { timestamps: true });

productSchema.index({ sku: 1 }, { unique: true });
productSchema.index({ name: 1, brand: 1 });
productSchema.index({ active: 1, stock: 1, lowStockLimit: 1 });

export const Product = mongoose.model('Product', productSchema);
