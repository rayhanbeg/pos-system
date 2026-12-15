function sanitize(value) {
  if (typeof value === 'string') return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitize(item)]));
  return value;
}

export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse({ body: req.body ?? {}, params: req.params ?? {}, query: req.query ?? {} });
    if (!result.success) {
      return res.status(400).json({ message: 'Invalid request', errors: result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })) });
    }
    req.validated = sanitize(result.data);
    next();
  };
}
