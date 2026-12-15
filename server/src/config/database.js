import mongoose from 'mongoose';
import { env } from './env.js';
import { Counter } from '../models/Counter.js';
import { Product } from '../models/Product.js';
import { Sale } from '../models/Sale.js';
import { ShopSettings } from '../models/ShopSettings.js';
import { User } from '../models/User.js';

async function prepareTransactionCollections() {
  const models = [Product, Sale, Counter, ShopSettings, User];
  for (const model of models) {
    const exists = await mongoose.connection.db.listCollections({ name: model.collection.name }, { nameOnly: true }).hasNext();
    if (!exists) await model.createCollection();
    await model.createIndexes();
  }
  await Counter.updateOne({ _id: 'user-admin-lock' }, { $setOnInsert: { sequence: 0 } }, { upsert: true });
  await User.updateMany({ tokenVersion: { $exists: false } }, { $set: { tokenVersion: 0 } });
  await User.updateMany({ mustChangePassword: { $exists: false } }, { $set: { mustChangePassword: false } });
}

export async function connectDatabase() {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGO_URI);
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') {
    await mongoose.disconnect();
    throw new Error('MongoDB transactions require Atlas or a replica set. Configure MONGO_URI for a replica-set deployment.');
  }
  await prepareTransactionCollections();
  console.info('Connected to MongoDB');
}
