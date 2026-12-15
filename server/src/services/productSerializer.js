export function productResponse(product, role) {
  const result = typeof product.toObject === 'function' ? product.toObject() : product;
  const { _id, __v, stockMovements, ...fields } = result;
  const response = { id: String(_id), ...fields };
  if (role === 'admin') response.purchasePricePaisa = result.purchasePricePaisa;
  else delete response.purchasePricePaisa;
  return response;
}
