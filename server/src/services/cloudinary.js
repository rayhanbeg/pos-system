import { createHash, randomUUID } from 'node:crypto';
import { env } from '../config/env.js';

export function createImageUploadSignature(timestamp, folder) {
  const credentials = [env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET];
  if (credentials.some((value) => !value || /^(replace_with_|your_)/i.test(value))) {
    const error = new Error('Product image uploads are not configured');
    error.status = 503;
    throw error;
  }
  const publicIdForFolder = `${folder.split('/').at(-1)}-${randomUUID()}`;
  const params = { folder, overwrite: 'false', public_id: publicIdForFolder, timestamp };
  const toSign = Object.entries(params).sort(([left], [right]) => left.localeCompare(right)).map(([key, value]) => `${key}=${value}`).join('&');
  const signature = createHash('sha1')
    .update(`${toSign}${env.CLOUDINARY_API_SECRET}`)
    .digest('hex');
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp,
    folder,
    publicId: publicIdForFolder,
    overwrite: false,
    signature,
  };
}

export function createProductImageSignature(timestamp) {
  return createImageUploadSignature(timestamp, 'pos/products');
}

export function createShopImageSignature(timestamp) {
  return createImageUploadSignature(timestamp, 'pos/shop');
}
