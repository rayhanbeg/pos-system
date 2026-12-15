import { Router } from 'express';
import mongoose from 'mongoose';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  categoryBodySchema, categoryIdSchema, categoryListSchema, categoryUpdateSchema,
  movementListSchema, productCreateSchema, productIdSchema, productListSchema,
  productUpdateSchema, stockAdjustmentSchema, stockInSchema,
} from '../validation/inventorySchemas.js';
import { createProductImageSignature } from '../services/cloudinary.js';
import { productResponse } from '../services/productSerializer.js';

export const inventoryRoutes = Router();
inventoryRoutes.use(requireAuth);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function duplicateError(error) {
  if (error?.code === 11000) {
    const field = Object.keys(error.keyPattern || {})[0] || 'value';
    const conflict = new Error(`${field} is already in use`);
    conflict.status = 409;
    return conflict;
  }
  return error;
}

inventoryRoutes.get('/categories', validate(categoryListSchema), async (req, res) => {
  const { q, active, page, limit } = req.validated.query;
  const filter = {};
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
  if (active !== undefined) filter.active = active === 'true';
  const [items, total] = await Promise.all([
    Category.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Category.countDocuments(filter),
  ]);
  res.json({ items: items.map(({ _id, __v, ...item }) => ({ id: String(_id), ...item })), page, limit, total, pages: Math.ceil(total / limit) });
});

inventoryRoutes.post('/categories', requireRole('admin'), validate(categoryBodySchema), async (req, res, next) => {
  try {
    const category = await Category.create(req.validated.body);
    res.status(201).json({ category: { id: String(category._id), name: category.name, description: category.description, active: category.active, createdAt: category.createdAt, updatedAt: category.updatedAt } });
  } catch (error) { next(duplicateError(error)); }
});

inventoryRoutes.patch('/categories/:id', requireRole('admin'), validate(categoryUpdateSchema), async (req, res, next) => {
  try {
    const category = await Category.findByIdAndUpdate(req.validated.params.id, req.validated.body, { new: true, runValidators: true });
    if (!category) return res.status(404).json({ message: 'Category not found' });
    res.json({ category: { id: String(category._id), name: category.name, description: category.description, active: category.active, updatedAt: category.updatedAt } });
  } catch (error) { next(duplicateError(error)); }
});

inventoryRoutes.delete('/categories/:id', requireRole('admin'), validate(categoryIdSchema), async (req, res) => {
  const categoryId = req.validated.params.id;
  if (await Product.exists({ category: categoryId })) return res.status(409).json({ message: 'Move or remove products from this category before deleting it' });
  const category = await Category.findByIdAndDelete(categoryId);
  if (!category) return res.status(404).json({ message: 'Category not found' });
  res.status(204).end();
});

inventoryRoutes.post('/cloudinary/signature', requireRole('admin'), (_req, res, next) => {
  try { res.json(createProductImageSignature(Math.floor(Date.now() / 1000))); }
  catch (error) { next(error); }
});

inventoryRoutes.get('/products', validate(productListSchema), async (req, res) => {
  const { q, category, active, lowStock, page, limit, sort, order } = req.validated.query;
  const filter = {};
  if (q) {
    const regex = { $regex: escapeRegex(q), $options: 'i' };
    filter.$or = [{ name: regex }, { sku: regex }, { barcode: regex }, { brand: regex }];
  }
  if (category) filter.category = category;
  if (active !== undefined) filter.active = active === 'true';
  if (lowStock === 'true') filter.$expr = { $lte: ['$stock', '$lowStockLimit'] };
  const sortBy = { [sort]: order === 'desc' ? -1 : 1, _id: 1 };
  const [items, total] = await Promise.all([
    Product.find(filter).populate('category', 'name active').sort(sortBy).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ items: items.map((item) => productResponse(item, req.user.role)), page, limit, total, pages: Math.ceil(total / limit) });
});

inventoryRoutes.get('/products/:id', validate(productIdSchema), async (req, res) => {
  const product = await Product.findById(req.validated.params.id).populate('category', 'name active');
  if (!product) return res.status(404).json({ message: 'Product not found' });
  res.json({ product: productResponse(product, req.user.role) });
});

inventoryRoutes.post('/products', requireRole('admin'), validate(productCreateSchema), async (req, res, next) => {
  try {
    const { quantity, ...body } = req.validated.body;
    if (!body.barcode) delete body.barcode;
    const category = await Category.findOne({ _id: body.category, active: true });
    if (!category) return res.status(400).json({ message: 'Choose an active category' });
    const stockMovements = quantity > 0 ? [{
      type: 'initial_stock', quantityChange: quantity, balanceAfter: quantity,
      reason: 'Opening stock at product creation', performedBy: req.user._id,
    }] : [];
    const product = await Product.create({ ...body, stock: quantity, stockMovements });
    await product.populate('category', 'name active');
    res.status(201).json({ product: productResponse(product, req.user.role) });
  } catch (error) { next(duplicateError(error)); }
});

inventoryRoutes.patch('/products/:id', requireRole('admin'), validate(productUpdateSchema), async (req, res, next) => {
  const session = await mongoose.startSession();
  let product;
  try {
    const body = { ...req.validated.body };
    const { quantity, quantityReason, ...fields } = body;
    const clearBarcode = body.barcode === '';
    delete fields.quantity;
    delete fields.quantityReason;
    if (clearBarcode) delete fields.barcode;
    await session.withTransaction(async () => {
      product = await Product.findById(req.validated.params.id).session(session);
      if (!product) {
        const error = new Error('Product not found'); error.status = 404; throw error;
      }
      if (fields.category && !await Category.exists({ _id: fields.category, active: true }).session(session)) {
        const error = new Error('Choose an active category'); error.status = 400; throw error;
      }
      Object.assign(product, fields);
      if (clearBarcode) product.barcode = undefined;
      if (quantity !== undefined && quantity !== product.stock) {
        if (!quantityReason) {
          const error = new Error('Enter a reason when changing stock quantity'); error.status = 400; throw error;
        }
        const movementTime = new Date();
        product.stockMovements.push({
          type: 'manual_adjustment', quantityChange: quantity - product.stock, balanceAfter: quantity,
          reason: quantityReason, performedBy: req.user._id, createdAt: movementTime, updatedAt: movementTime,
        });
        product.stock = quantity;
      }
      await product.save({ session });
    });
    await product.populate('category', 'name active');
    res.json({ product: productResponse(product, req.user.role) });
  } catch (error) { next(duplicateError(error)); }
  finally { await session.endSession(); }
});

async function applyStockMovement(productId, movement) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const product = await Product.findById(productId).select('_id stock');
    if (!product) return { status: 404, message: 'Product not found' };
    const current = product.stock;
    const next = Number((current + movement.quantityChange).toFixed(6));
    if (next < 0) return { status: 409, message: 'Adjustment would make stock negative' };
    const result = await Product.updateOne(
      { _id: productId, stock: current },
      { $set: { stock: next }, $push: { stockMovements: { ...movement, balanceAfter: next, performedBy: movement.performedBy, createdAt: new Date(), updatedAt: new Date() } } },
    );
    if (result.modifiedCount === 1) return { stock: next };
  }
  return { status: 409, message: 'Stock changed repeatedly; retry this movement' };
}

inventoryRoutes.post('/products/:id/stock-in', requireRole('admin'), validate(stockInSchema), async (req, res) => {
  const { quantity, reason } = req.validated.body;
  const result = await applyStockMovement(req.validated.params.id, { type: 'stock_in', quantityChange: quantity, reason, performedBy: req.user._id });
  if (result.status) return res.status(result.status).json({ message: result.message });
  res.status(201).json({ stock: result.stock });
});

inventoryRoutes.post('/products/:id/adjustments', requireRole('admin'), validate(stockAdjustmentSchema), async (req, res) => {
  const { quantity, direction, reason } = req.validated.body;
  const quantityChange = direction === 'increase' ? quantity : -quantity;
  const result = await applyStockMovement(req.validated.params.id, { type: 'manual_adjustment', quantityChange, reason, performedBy: req.user._id });
  if (result.status) return res.status(result.status).json({ message: result.message });
  res.status(201).json({ stock: result.stock });
});

inventoryRoutes.get('/stock-movements', requireRole('admin'), validate(movementListSchema), async (req, res) => {
  const { productId, page, limit } = req.validated.query;
  const match = {};
  if (productId) match._id = new mongoose.Types.ObjectId(productId);
  const base = [
    { $match: match },
    { $unwind: '$stockMovements' },
    { $sort: { 'stockMovements.createdAt': -1, 'stockMovements._id': -1 } },
  ];
  const [items, count] = await Promise.all([
    Product.aggregate([...base,
      { $skip: (page - 1) * limit }, { $limit: limit },
      { $lookup: { from: 'users', localField: 'stockMovements.performedBy', foreignField: '_id', as: 'performer' } },
      { $project: {
        _id: '$stockMovements._id', productId: '$_id', productName: '$name', sku: '$sku',
        type: '$stockMovements.type', quantityChange: '$stockMovements.quantityChange',
        balanceAfter: '$stockMovements.balanceAfter', reason: '$stockMovements.reason',
        createdAt: '$stockMovements.createdAt', performedBy: { $ifNull: [{ $arrayElemAt: ['$performer.name', 0] }, 'Unknown user'] },
      } },
    ]),
    Product.aggregate([...base, { $count: 'total' }]),
  ]);
  const total = count[0]?.total || 0;
  res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
});
