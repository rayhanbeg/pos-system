const apiBaseUrl = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

export function apiUrl(path) {
  return `${apiBaseUrl}/${path.replace(/^\/+/, '')}`;
}

export function getCloudinaryCloudName(serverCloudName) {
  const clientCloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim();
  if (clientCloudName && clientCloudName !== serverCloudName) {
    throw new Error('Client and server Cloudinary cloud names do not match.');
  }
  return serverCloudName;
}

export { apiBaseUrl };

