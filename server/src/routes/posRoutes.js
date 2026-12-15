import { Router } from 'express';
import { Customer } from '../models/Customer.js';
import { Product } from '../models/Product.js';
import { Sale } from '../models/Sale.js';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  cashierIdSchema, customerCreateSchema, customerDetailSchema, customerListSchema, createSaleSchema,
  dueCollectionSchema, lookupProductSchema, saleIdSchema, saleListSchema, saleReturnSchema, saleVoidSchema,
} from '../validation/saleSchemas.js';
import { createSale } from '../services/sales.js';
import { serializeSale } from '../services/saleSerializer.js';
import { productResponse } from '../services/productSerializer.js';
import { collectSaleDue, returnSale, voidSale } from '../services/saleActions.js';

export const posRoutes = Router();

posRoutes.get('/products/lookup', requireAuth, validate(lookupProductSchema), async (req, res) => {
  const barcode = req.validated.query.barcode;
  const product = await Product.findOne({ barcode, active: true }).populate('category', 'name active');
  if (!product) return res.status(404).json({ message: 'No active product matches that barcode' });
  res.json({ product: productResponse(product, req.user.role) });
});

posRoutes.get('/customers', requireAuth, validate(customerListSchema), async (req, res) => {
  const { q, page, limit } = req.validated.query;
  const filter = { active: true };
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ name: { $regex: escaped, $options: 'i' } }, { phone: { $regex: escaped, $options: 'i' } }];
  }
  const [customers, total] = await Promise.all([
    Customer.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Customer.countDocuments(filter),
  ]);
  const ids = customers.map(({ _id }) => _id);
  const dueFilter = { customer: { $in: ids }, duePaisa: { $gt: 0 }, status: { $ne: 'voided' } };
  if (req.user.role === 'cashier') dueFilter.cashier = req.user._id;
  const dueRows = ids.length ? await Sale.aggregate([
    { $match: dueFilter }, { $group: { _id: '$customer', duePaisa: { $sum: '$duePaisa' } } },
  ]) : [];
  const dues = new Map(dueRows.map((row) => [String(row._id), row.duePaisa]));
  res.json({ items: customers.map(({ _id, name, phone }) => ({ id: String(_id), name, phone, duePaisa: dues.get(String(_id)) || 0 })), page, limit, total, pages: Math.ceil(total / limit) });
});

posRoutes.post('/customers', requireAuth, validate(customerCreateSchema), async (req, res) => {
  const customer = await Customer.create(req.validated.body);
  res.status(201).json({ customer: { id: String(customer._id), name: customer.name, phone: customer.phone } });
});

posRoutes.get('/customers/:id', requireAuth, validate(customerDetailSchema), async (req, res) => {
  const customer = await Customer.findOne({ _id: req.validated.params.id, active: true }).lean();
  if (!customer) return res.status(404).json({ message: 'Customer not found' });
  const { page, limit } = req.validated.query;
  const filter = { customer: customer._id };
  if (req.user.role === 'cashier') filter.cashier = req.user._id;
  const [sales, total, dueRows] = await Promise.all([
    Sale.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Sale.countDocuments(filter),
    Sale.aggregate([{ $match: { ...filter, duePaisa: { $gt: 0 }, status: { $ne: 'voided' } } }, { $group: { _id: null, duePaisa: { $sum: '$duePaisa' } } }]),
  ]);
  res.json({
    customer: { id: String(customer._id), name: customer.name, phone: customer.phone },
    duePaisa: dueRows[0]?.duePaisa || 0,
    sales: sales.map((sale) => serializeSale(sale, req.user.role)),
    page, limit, total, pages: Math.ceil(total / limit),
  });
});

posRoutes.get('/cashiers', requireAuth, requireRole('admin'), validate(cashierIdSchema), async (_req, res) => {
  const users = await User.find({ active: true }).select('_id name role').sort({ name: 1 }).lean();
  res.json({ items: users.map(({ _id, name, role }) => ({ id: String(_id), name, role })) });
});

function dateBoundary(value, endOfDay = false) {
  if (!value) return undefined;
  const calendarDate = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== value) return null;
  const date = new Date(`${value}T00:00:00+06:00`);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

posRoutes.get('/sales', requireAuth, validate(saleListSchema), async (req, res) => {
  const { from, to, cashierId, payment, status, q, page, limit } = req.validated.query;
  const filter = {};
  if (req.user.role === 'cashier') filter.cashier = req.user._id;
  else if (cashierId) filter.cashier = cashierId;
  const paymentClause = payment ? { $or: [{ 'payments.method': payment }, { 'dueCollections.method': payment }, { 'returns.refundMethod': payment }, { 'voidRecord.refundMethod': payment }] } : null;
  if (status) filter.status = status === 'completed' ? { $in: ['completed', null] } : status;
  if (q) {
    const search = { $or: [{ invoiceNumber: { $regex: escapeRegex(q), $options: 'i' } }, { customerName: { $regex: escapeRegex(q), $options: 'i' } }] };
    filter.$and = [...(paymentClause ? [paymentClause] : []), search];
  } else if (paymentClause) {
    Object.assign(filter, paymentClause);
  }
  const fromDate = dateBoundary(from);
  const toDate = dateBoundary(to, true);
  if (from && !fromDate || to && !toDate) return res.status(400).json({ message: 'Enter valid date filters' });
  if (fromDate || toDate) filter.createdAt = { ...(fromDate && { $gte: fromDate }), ...(toDate && { $lt: toDate }) };
  if (fromDate && toDate && fromDate >= toDate) return res.status(400).json({ message: 'Start date must not be after end date' });
  const [sales, total] = await Promise.all([
    Sale.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Sale.countDocuments(filter),
  ]);
  res.json({ items: sales.map((sale) => serializeSale(sale, req.user.role)), page, limit, total, pages: Math.ceil(total / limit) });
});

function getIdempotencyKey(req, res) {
  const key = req.get('Idempotency-Key');
  if (!key || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) {
    res.status(400).json({ message: 'A valid Idempotency-Key UUID is required' });
    return null;
  }
  return key;
}

posRoutes.post('/sales', requireAuth, requireRole('admin', 'cashier'), validate(createSaleSchema), async (req, res) => {
  const idempotencyKey = getIdempotencyKey(req, res);
  if (!idempotencyKey) return;
  const result = await createSale({ body: req.validated.body, idempotencyKey, cashierId: req.user._id, cashierName: req.user.name });
  res.status(result.replayed ? 200 : 201).json({ sale: serializeSale(result.sale, req.user.role), replayed: result.replayed });
});

posRoutes.get('/sales/:id', requireAuth, validate(saleIdSchema), async (req, res) => {
  const sale = await Sale.findById(req.validated.params.id).lean();
  if (!sale) return res.status(404).json({ message: 'Invoice not found' });
  if (req.user.role === 'cashier' && String(sale.cashier) !== String(req.user._id)) return res.status(404).json({ message: 'Invoice not found' });
  res.json({ sale: serializeSale(sale, req.user.role) });
});

posRoutes.post('/sales/:id/returns', requireAuth, requireRole('admin', 'cashier'), validate(saleReturnSchema), async (req, res) => {
  const requestKey = getIdempotencyKey(req, res);
  if (!requestKey) return;
  const result = await returnSale({ saleId: req.validated.params.id, body: req.validated.body, requestKey, user: req.user });
  res.status(result.replayed ? 200 : 201).json({ sale: serializeSale(result.sale, req.user.role), replayed: result.replayed });
});

posRoutes.post('/sales/:id/due-collections', requireAuth, requireRole('admin', 'cashier'), validate(dueCollectionSchema), async (req, res) => {
  const requestKey = getIdempotencyKey(req, res);
  if (!requestKey) return;
  const result = await collectSaleDue({ saleId: req.validated.params.id, body: req.validated.body, requestKey, user: req.user });
  res.status(result.replayed ? 200 : 201).json({ sale: serializeSale(result.sale, req.user.role), replayed: result.replayed });
});

posRoutes.post('/sales/:id/void', requireAuth, requireRole('admin'), validate(saleVoidSchema), async (req, res) => {
  const requestKey = getIdempotencyKey(req, res);
  if (!requestKey) return;
  const result = await voidSale({ saleId: req.validated.params.id, body: req.validated.body, requestKey, user: req.user });
  res.status(result.replayed ? 200 : 201).json({ sale: serializeSale(result.sale, req.user.role), replayed: result.replayed });
});
