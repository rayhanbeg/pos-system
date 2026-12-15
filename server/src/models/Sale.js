import mongoose from 'mongoose';

const saleItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  name: { type: String, required: true },
  sku: { type: String, required: true },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
  categoryName: { type: String, default: '' },
  unit: { type: String, default: 'pcs' },
  sellingPricePaisa: { type: Number, required: true, min: 0 },
  purchasePricePaisa: { type: Number, required: true, min: 0 },
  quantity: { type: Number, required: true, min: 0 },
  lineTotalPaisa: { type: Number, required: true, min: 0 },
  netLineTotalPaisa: { type: Number, min: 0 },
  netRevenuePaisa: { type: Number, min: 0 },
  returnedQuantity: { type: Number, min: 0, default: 0 },
}, { _id: false });

const paymentSchema = new mongoose.Schema({
  method: { type: String, enum: ['cash', 'bkash', 'nagad', 'card'], required: true },
  amountPaisa: { type: Number, required: true, min: 0 },
  appliedPaisa: { type: Number, required: true, min: 0 },
  reference: { type: String, trim: true, maxlength: 100, default: '' },
}, { _id: false });

const returnItemSchema = new mongoose.Schema({
  saleItemIndex: { type: Number, required: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  name: { type: String, required: true },
  sku: { type: String, required: true },
  quantity: { type: Number, required: true, min: 0 },
  valuePaisa: { type: Number, required: true, min: 0 },
}, { _id: false });

const returnSchema = new mongoose.Schema({
  requestKey: { type: String, required: true },
  requestHash: { type: String, required: true },
  items: { type: [returnItemSchema], required: true },
  valuePaisa: { type: Number, required: true, min: 0 },
  dueReductionPaisa: { type: Number, required: true, min: 0 },
  refundPaisa: { type: Number, required: true, min: 0 },
  refundMethod: { type: String, enum: ['cash', 'bkash', 'nagad', 'card'], default: 'cash' },
  reason: { type: String, required: true, trim: true, maxlength: 240 },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

const dueCollectionSchema = new mongoose.Schema({
  requestKey: { type: String, required: true },
  requestHash: { type: String, required: true },
  amountPaisa: { type: Number, required: true, min: 1 },
  method: { type: String, enum: ['cash', 'bkash', 'nagad', 'card'], required: true },
  reference: { type: String, trim: true, maxlength: 100, default: '' },
  collectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

const voidSchema = new mongoose.Schema({
  requestKey: { type: String, required: true },
  requestHash: { type: String, required: true },
  reason: { type: String, required: true, trim: true, maxlength: 240 },
  refundMethod: { type: String, enum: ['cash', 'bkash', 'nagad', 'card'], required: true },
  valuePaisa: { type: Number, required: true, min: 0 },
  dueReductionPaisa: { type: Number, required: true, min: 0 },
  refundPaisa: { type: Number, required: true, min: 0 },
  items: { type: [returnItemSchema], required: true },
  voidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  voidedAt: { type: Date, required: true },
}, { _id: false });

const saleSchema = new mongoose.Schema({
  invoiceNumber: { type: String, required: true, unique: true },
  idempotencyKey: { type: String, required: true },
  requestHash: { type: String, required: true },
  cashier: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', default: null },
  customerName: { type: String, default: '' },
  customerPhone: { type: String, default: '' },
  cashierName: { type: String, required: true, default: '' },
  shopSnapshot: {
    name: { type: String, default: '' },
    logoUrl: { type: String, default: '' },
    address: { type: String, default: '' },
    phone: { type: String, default: '' },
    footer: { type: String, default: '' },
  },
  items: { type: [saleItemSchema], required: true },
  subtotalPaisa: { type: Number, required: true, min: 0 },
  discountPaisa: { type: Number, required: true, min: 0 },
  vatBasisPoints: { type: Number, required: true, min: 0 },
  vatPaisa: { type: Number, required: true, min: 0 },
  totalPaisa: { type: Number, required: true, min: 0 },
  payments: { type: [paymentSchema], default: [] },
  paidPaisa: { type: Number, required: true, min: 0 },
  duePaisa: { type: Number, required: true, min: 0 },
  changePaisa: { type: Number, required: true, min: 0, default: 0 },
  invoicePaidPaisa: { type: Number, min: 0 },
  invoiceDuePaisa: { type: Number, min: 0 },
  invoiceChangePaisa: { type: Number, min: 0 },
  returnedValuePaisa: { type: Number, min: 0, default: 0 },
  refundedPaisa: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ['completed', 'partially_returned', 'returned', 'voided'], default: 'completed', index: true },
  returns: { type: [returnSchema], default: [] },
  dueCollections: { type: [dueCollectionSchema], default: [] },
  voidRecord: { type: voidSchema, default: null },
}, { timestamps: true });

saleSchema.index({ createdAt: -1 });
saleSchema.index({ cashier: 1, createdAt: -1 });
saleSchema.index({ customer: 1, createdAt: -1 });
saleSchema.index({ idempotencyKey: 1 }, { unique: true });

export const Sale = mongoose.model('Sale', saleSchema);
