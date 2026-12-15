import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { Counter } from '../models/Counter.js';
import { Customer } from '../models/Customer.js';
import { Product } from '../models/Product.js';
import { Sale } from '../models/Sale.js';
import { ShopSettings } from '../models/ShopSettings.js';
import { allocatePaisa, calculateVatPaisa, lineTotalFromPaisa } from './saleMath.js';
export { serializeSale } from './saleSerializer.js';

function errorWithStatus(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function dhakaYear(date) {
  return new Intl.DateTimeFormat('en', { timeZone: 'Asia/Dhaka', year: 'numeric' }).format(date);
}

export function hashSaleRequest(body) {
  return createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

export async function createSale({ body, idempotencyKey, cashierId, cashierName = '' }) {
  const requestHash = hashSaleRequest(body);
  const invoiceYear = dhakaYear(new Date());
  try {
    await Counter.updateOne({ _id: `invoice-${invoiceYear}` }, { $setOnInsert: { sequence: 0 } }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const existing = await Sale.findOne({ idempotencyKey }).session(session);
      if (existing) {
        if (existing.requestHash !== requestHash) throw errorWithStatus(409, 'Idempotency key was already used for a different sale');
        result = { sale: existing, replayed: true };
        return;
      }

      const productIds = body.items.map(({ productId }) => new mongoose.Types.ObjectId(productId));
      const products = await Product.find({ _id: { $in: productIds } }).populate('category', 'name').session(session);
      const productsById = new Map(products.map((product) => [String(product._id), product]));
      if (products.length !== body.items.length) throw errorWithStatus(400, 'One or more products no longer exist');

      const itemSnapshots = body.items.map(({ productId, quantity }) => {
        const product = productsById.get(productId.toLowerCase());
        if (!product || !product.active) throw errorWithStatus(409, 'One or more products are inactive');
        const lineTotalPaisa = lineTotalFromPaisa(product.sellingPricePaisa, quantity);
        if (!Number.isSafeInteger(lineTotalPaisa)) throw errorWithStatus(400, 'Sale total is too large');
        return { product, quantity, lineTotalPaisa };
      });
      const subtotalPaisa = itemSnapshots.reduce((sum, item) => sum + item.lineTotalPaisa, 0);
      if (!Number.isSafeInteger(subtotalPaisa)) throw errorWithStatus(400, 'Sale total is too large');
      if (body.discountPaisa > subtotalPaisa) throw errorWithStatus(400, 'Discount cannot exceed the subtotal');
      const taxablePaisa = subtotalPaisa - body.discountPaisa;
      const vatPaisa = calculateVatPaisa(taxablePaisa, body.vatBasisPoints);
      const totalPaisa = taxablePaisa + vatPaisa;
      if (!Number.isSafeInteger(totalPaisa)) throw errorWithStatus(400, 'Sale total is too large');

      if (body.payments.some(({ amountPaisa }) => amountPaisa === null) && body.payments.length !== 1) {
        throw errorWithStatus(400, 'An automatic full payment must be the only payment line');
      }
      const payments = body.payments.map((payment) => ({ ...payment, amountPaisa: payment.amountPaisa === null ? totalPaisa : payment.amountPaisa }));
      const receivedPaisa = payments.reduce((sum, payment) => sum + payment.amountPaisa, 0);
      if (!Number.isSafeInteger(receivedPaisa)) throw errorWithStatus(400, 'Payment amount is too large');
      const nonCashPaisa = payments.filter(({ method }) => method !== 'cash').reduce((sum, payment) => sum + payment.amountPaisa, 0);
      if (nonCashPaisa > totalPaisa) throw errorWithStatus(400, 'Non-cash payments cannot exceed the sale total');
      const paidPaisa = Math.min(totalPaisa, receivedPaisa);
      const duePaisa = totalPaisa - paidPaisa;
      let customer = null;
      let saleCustomerName = body.customerName || '';
      let saleCustomerPhone = body.customerPhone || '';
      if (body.customerId) {
        customer = await Customer.findOne({ _id: body.customerId, active: true }).session(session);
        if (!customer) throw errorWithStatus(400, 'Choose an active customer');
        saleCustomerName = saleCustomerName || customer.name;
        saleCustomerPhone = saleCustomerPhone || customer.phone;
        if (customer.name !== saleCustomerName || customer.phone !== saleCustomerPhone) {
          customer.name = saleCustomerName;
          customer.phone = saleCustomerPhone;
          await customer.save({ session });
        }
      } else if (saleCustomerName || saleCustomerPhone) {
        customer = saleCustomerPhone
          ? await Customer.findOne({ phone: saleCustomerPhone, active: true }).session(session)
          : null;
        if (customer) {
          saleCustomerName = saleCustomerName || customer.name;
          customer.name = saleCustomerName;
          customer.phone = saleCustomerPhone;
          await customer.save({ session });
        } else if (saleCustomerName) {
          [customer] = await Customer.create([{ name: saleCustomerName, phone: saleCustomerPhone }], { session });
        } else {
          throw errorWithStatus(400, 'Enter a customer name when providing a mobile number');
        }
      }
      if (duePaisa > 0 && !customer) throw errorWithStatus(400, 'A customer name is required when a balance is due');

      const settings = await ShopSettings.findById('shop').session(session).lean();
      const invoicePrefix = settings?.invoicePrefix || 'INV';
      let cashToApplyPaisa = Math.max(0, totalPaisa - nonCashPaisa);
      const recordedPayments = payments.map((payment) => {
        const appliedPaisa = payment.method === 'cash' ? Math.min(payment.amountPaisa, cashToApplyPaisa) : payment.amountPaisa;
        if (payment.method === 'cash') cashToApplyPaisa -= appliedPaisa;
        return { ...payment, appliedPaisa };
      });
      const changePaisa = receivedPaisa - paidPaisa;

      const year = invoiceYear;
      const counter = await Counter.findOneAndUpdate(
        { _id: `invoice-${year}` },
        { $inc: { sequence: 1 } },
        { new: true, upsert: true, setDefaultsOnInsert: true, session },
      );
      const invoiceNumber = `${invoicePrefix}-${year}-${String(counter.sequence).padStart(6, '0')}`;

      const discountShares = allocatePaisa(body.discountPaisa, itemSnapshots.map(({ lineTotalPaisa }) => lineTotalPaisa));
      const taxableShares = itemSnapshots.map(({ lineTotalPaisa }, index) => lineTotalPaisa - discountShares[index]);
      const vatShares = allocatePaisa(vatPaisa, taxableShares);

      for (const { product, quantity } of itemSnapshots) {
        const balanceAfter = Number((product.stock - quantity).toFixed(6));
        const movementTime = new Date();
        const update = await Product.updateOne(
          { _id: product._id, active: true, stock: { $gte: quantity } },
          { $inc: { stock: -quantity }, $push: { stockMovements: {
            type: 'sale', quantityChange: -quantity, balanceAfter,
            reason: `Sale ${invoiceNumber}`, performedBy: cashierId, createdAt: movementTime, updatedAt: movementTime,
          } } },
          { session },
        );
        if (update.modifiedCount !== 1) throw errorWithStatus(409, `Insufficient stock for ${product.name}`);
      }

      const [sale] = await Sale.create([{
        invoiceNumber,
        idempotencyKey,
        requestHash,
        cashier: cashierId,
        cashierName,
        customer: customer?._id || null,
        customerName: customer?.name || saleCustomerName,
        customerPhone: customer?.phone || saleCustomerPhone,
        shopSnapshot: {
          name: settings?.name || '', logoUrl: settings?.logoUrl || '', address: settings?.address || '',
          phone: settings?.phone || '', footer: settings?.footer || '',
        },
        items: itemSnapshots.map(({ product, quantity, lineTotalPaisa }, index) => ({
          product: product._id,
          name: product.name,
          sku: product.sku,
          categoryId: product.category?._id || null,
          categoryName: product.category?.name || '',
          unit: product.unit,
          sellingPricePaisa: product.sellingPricePaisa,
          purchasePricePaisa: product.purchasePricePaisa,
          quantity,
          lineTotalPaisa,
          netLineTotalPaisa: lineTotalPaisa - discountShares[index] + vatShares[index],
          netRevenuePaisa: taxableShares[index],
        })),
        subtotalPaisa,
        discountPaisa: body.discountPaisa,
        vatBasisPoints: body.vatBasisPoints,
        vatPaisa,
        totalPaisa,
        payments: recordedPayments,
        paidPaisa,
        duePaisa,
        changePaisa,
        invoicePaidPaisa: paidPaisa,
        invoiceDuePaisa: duePaisa,
        invoiceChangePaisa: changePaisa,
      }], { session });
      result = { sale, replayed: false };
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' });
  } catch (error) {
    if (error.code === 11000) {
      const existing = await Sale.findOne({ idempotencyKey });
      if (existing?.requestHash === requestHash) result = { sale: existing, replayed: true };
      else if (existing) throw errorWithStatus(409, 'Idempotency key was already used for a different sale');
      else throw error;
    } else {
      throw error;
    }
  } finally {
    await session.endSession();
  }
  return result;
}
