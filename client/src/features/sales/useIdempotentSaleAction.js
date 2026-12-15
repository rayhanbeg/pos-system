import { useRef, useState } from 'react';

function readAttempt(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); }
  catch { return null; }
}

export function useIdempotentSaleAction(trigger, saleId, actionName) {
  const storageKey = `counterpoint-${actionName}-${saleId}`;
  const attemptRef = useRef(readAttempt(storageKey));
  const [uncertain, setUncertain] = useState(Boolean(attemptRef.current));

  async function execute(body) {
    const attempt = attemptRef.current || { key: crypto.randomUUID(), body };
    attemptRef.current = attempt;
    try { localStorage.setItem(storageKey, JSON.stringify(attempt)); } catch { /* Keep the key for this page session. */ }
    try {
      const result = await trigger({ id: saleId, idempotencyKey: attempt.key, ...attempt.body }).unwrap();
      attemptRef.current = null;
      setUncertain(false);
      try { localStorage.removeItem(storageKey); } catch { /* Ignore unavailable browser storage. */ }
      return result;
    } catch (error) {
      if (typeof error?.status === 'number' && error.status < 500) {
        attemptRef.current = null;
        setUncertain(false);
        try { localStorage.removeItem(storageKey); } catch { /* Ignore unavailable browser storage. */ }
      } else {
        setUncertain(true);
      }
      throw error;
    }
  }

  function retry() {
    if (!attemptRef.current) return Promise.resolve();
    return execute(attemptRef.current.body);
  }

  return { execute, retry, uncertain: Boolean(uncertain), pending: Boolean(attemptRef.current) };
}
