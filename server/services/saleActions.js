import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { Product } from '../models/Product.js';
import { Sale } from '../models/Sale.js';
import { allocatePaisa, proportionalAmount } from './saleMath.js';

function actionError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function hashRequest(body) {
  return createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

function requireOwner(sale, user) {
  if (user.role === 'cashier' && String(sale.cashier) !== String(user._id)) throw actionError(404, 'Sale not found');
}

function ensureNetLineTotals(sale) {
  const missing = sale.items.some((item) => !Number.isSafeInteger(item.netLineTotalPaisa));
  if (!missing) return;
  const allocations = allocatePaisa(sale.totalPaisa, sale.items.map((item) => item.lineTotalPaisa));
  sale.items.forEach((item, index) => {
    if (!Number.isSafeInteger(item.netLineTotalPaisa)) item.netLineTotalPaisa = allocations[index];
  });
}

async function restoreStock(sale, saleItem, quantity, type, performedBy) {
  const product = await Product.findById(saleItem.product).session(sale.$session());
  if (!product) throw actionError(409, `Cannot restore stock for ${saleItem.name}: product record is missing`);
  const now = new Date();
  const balanceAfter = Number((product.stock + quantity).toFixed(6));
  const update = await Product.updateOne(
    { _id: product._id },
    { $inc: { stock: quantity }, $push: { stockMovements: {
      type, quantityChange: quantity, balanceAfter,
      reason: type === 'sale_void' ? `Void ${sale.invoiceNumber}` : `Return ${sale.invoiceNumber}`,
      performedBy, createdAt: now, updatedAt: now,
    } } },
    { session: sale.$session() },
  );
  if (update.modifiedCount !== 1) throw actionError(409, `Could not restore stock for ${saleItem.name}`);
}

async function beginSaleTransaction(operation) {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => { result = await operation(session); }, {
      readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary',
    });
  } finally { await session.endSession(); }
  return result;
}

export async function returnSale({ saleId, body, requestKey, user }) {
  const requestHash = hashRequest(body);
  return beginSaleTransaction(async (session) => {
    const sale = await Sale.findById(saleId).session(session);
    if (!sale) throw actionError(404, 'Sale not found');
    requireOwner(sale, user);
    const replay = sale.returns.find((record) => record.requestKey === requestKey);
    if (replay) {
      if (replay.requestHash !== requestHash) throw actionError(409, 'Idempotency key was already used for a different return');
      return { sale, replayed: true };
    }
    if (sale.status === 'voided') throw actionError(409, 'A voided sale cannot be returned');
    ensureNetLineTotals(sale);

    let valuePaisa = 0;
    const returnedItems = [];
    for (const requestItem of body.items) {
      const saleItem = sale.items[requestItem.saleItemIndex];
      if (!saleItem) throw actionError(400, 'Sale item was not found');
      const previouslyReturned = saleItem.returnedQuantity || 0;
      const remaining = saleItem.quantity - previouslyReturned;
      if (requestItem.quantity > remaining + 1e-8) throw actionError(409, `Return quantity exceeds the remaining quantity for ${saleItem.name}`);
      const beforeValue = proportionalAmount(saleItem.netLineTotalPaisa, previouslyReturned, saleItem.quantity);
      const afterQuantity = Number((previouslyReturned + requestItem.quantity).toFixed(3));
      const afterValue = proportionalAmount(saleItem.netLineTotalPaisa, afterQuantity, saleItem.quantity);
      const itemValuePaisa = afterValue - beforeValue;
      if (itemValuePaisa < 0) throw actionError(409, 'Could not calculate the return value');
      saleItem.returnedQuantity = afterQuantity;
      valuePaisa += itemValuePaisa;
      await restoreStock(sale, saleItem, requestItem.quantity, 'sale_return', user._id);
      returnedItems.push({ saleItemIndex: requestItem.saleItemIndex, product: saleItem.product, name: saleItem.name, sku: saleItem.sku, quantity: requestItem.quantity, valuePaisa: itemValuePaisa });
    }
    if (!Number.isSafeInteger(valuePaisa) || valuePaisa < 0) throw actionError(400, 'Could not calculate the return value');
    const dueReductionPaisa = Math.min(valuePaisa, sale.duePaisa);
    const refundPaisa = valuePaisa - dueReductionPaisa;
    if (refundPaisa > sale.paidPaisa) throw actionError(409, 'Refund exceeds the amount paid on this sale');
    sale.duePaisa -= dueReductionPaisa;
    sale.paidPaisa -= refundPaisa;
    sale.returnedValuePaisa = (sale.returnedValuePaisa || 0) + valuePaisa;
    sale.refundedPaisa = (sale.refundedPaisa || 0) + refundPaisa;
    const fullyReturned = sale.items.every((item) => item.returnedQuantity >= item.quantity - 1e-8);
    sale.status = fullyReturned ? 'returned' : 'partially_returned';
    sale.returns.push({
      requestKey, requestHash, items: returnedItems, valuePaisa, dueReductionPaisa, refundPaisa,
      refundMethod: body.refundMethod, reason: body.reason, performedBy: user._id,
    });
    await sale.save({ session });
    return { sale, replayed: false };
  });
}

export async function collectSaleDue({ saleId, body, requestKey, user }) {
  const requestHash = hashRequest(body);
  return beginSaleTransaction(async (session) => {
    const sale = await Sale.findById(saleId).session(session);
    if (!sale) throw actionError(404, 'Sale not found');
    requireOwner(sale, user);
    const replay = sale.dueCollections.find((record) => record.requestKey === requestKey);
    if (replay) {
      if (replay.requestHash !== requestHash) throw actionError(409, 'Idempotency key was already used for a different collection');
      return { sale, replayed: true };
    }
    if (sale.status === 'voided') throw actionError(409, 'A voided sale cannot accept a due collection');
    if (body.amountPaisa > sale.duePaisa) throw actionError(409, 'Collection amount exceeds the outstanding due');
    sale.duePaisa -= body.amountPaisa;
    sale.paidPaisa += body.amountPaisa;
    sale.dueCollections.push({ requestKey, requestHash, amountPaisa: body.amountPaisa, method: body.method, reference: body.reference, collectedBy: user._id });
    await sale.save({ session });
    return { sale, replayed: false };
  });
}

export async function voidSale({ saleId, body, requestKey, user }) {
  const requestHash = hashRequest(body);
  return beginSaleTransaction(async (session) => {
    const sale = await Sale.findById(saleId).session(session);
    if (!sale) throw actionError(404, 'Sale not found');
    requireOwner(sale, user);
    if (sale.voidRecord?.requestKey === requestKey) {
      if (sale.voidRecord.requestHash !== requestHash) throw actionError(409, 'Idempotency key was already used for a different void');
      return { sale, replayed: true };
    }
    if (sale.status === 'voided') throw actionError(409, 'Sale is already voided');
    ensureNetLineTotals(sale);

    const valuePaisa = sale.totalPaisa - (sale.returnedValuePaisa || 0);
    if (valuePaisa < 0) throw actionError(409, 'Could not calculate the remaining sale value');
    const voidItems = [];
    for (let index = 0; index < sale.items.length; index += 1) {
      const item = sale.items[index];
      const quantity = Number((item.quantity - (item.returnedQuantity || 0)).toFixed(3));
      if (quantity <= 0) continue;
      const priorQuantity = item.returnedQuantity || 0;
      const priorValue = proportionalAmount(item.netLineTotalPaisa, priorQuantity, item.quantity);
      const value = item.netLineTotalPaisa - priorValue;
      await restoreStock(sale, item, quantity, 'sale_void', user._id);
      item.returnedQuantity = item.quantity;
      voidItems.push({ saleItemIndex: index, product: item.product, name: item.name, sku: item.sku, quantity, valuePaisa: value });
    }
    const dueReductionPaisa = Math.min(valuePaisa, sale.duePaisa);
    const refundPaisa = valuePaisa - dueReductionPaisa;
    if (refundPaisa > sale.paidPaisa) throw actionError(409, 'Void refund exceeds the amount paid on this sale');
    sale.duePaisa = 0;
    sale.paidPaisa -= refundPaisa;
    sale.returnedValuePaisa = sale.totalPaisa;
    sale.refundedPaisa = (sale.refundedPaisa || 0) + refundPaisa;
    sale.status = 'voided';
    sale.voidRecord = { requestKey, requestHash, reason: body.reason, refundMethod: body.refundMethod, valuePaisa, dueReductionPaisa, refundPaisa, items: voidItems, voidedBy: user._id, voidedAt: new Date() };
    await sale.save({ session });
    return { sale, replayed: false };
  });
}
