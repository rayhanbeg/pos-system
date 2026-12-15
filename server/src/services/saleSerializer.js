export function serializeSale(sale, role) {
  const result = typeof sale.toObject === 'function' ? sale.toObject() : sale;
  const { _id, __v, requestHash, idempotencyKey, items, returns, dueCollections, voidRecord, ...fields } = result;
  return {
    id: String(_id),
    ...fields,
    status: fields.status || 'completed',
    returnedValuePaisa: fields.returnedValuePaisa || 0,
    refundedPaisa: fields.refundedPaisa || 0,
    items: items.map((item) => {
      const { purchasePricePaisa, ...publicItem } = item;
      return role === 'admin' ? { ...publicItem, purchasePricePaisa } : publicItem;
    }),
    returns: (returns || []).map(({ requestKey, requestHash: actionHash, ...record }) => record),
    dueCollections: (dueCollections || []).map(({ requestKey, requestHash: actionHash, ...record }) => record),
    voidRecord: voidRecord ? (({ requestKey, requestHash: actionHash, ...record }) => record)(voidRecord) : null,
  };
}
