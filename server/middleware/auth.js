import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
export { requireRole } from './roles.js';

export async function requireAuth(req, res, next) {
  const token = req.cookies?.pos_session;
  if (!token) return res.status(401).json({ message: 'Authentication required' });
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('_id name email role active tokenVersion mustChangePassword');
    if (!user?.active) return res.status(401).json({ message: 'Authentication required' });
    if ((payload.tokenVersion || 0) !== user.tokenVersion) return res.status(401).json({ message: 'Authentication required' });
    if (user.mustChangePassword && !['/password', '/me', '/logout'].includes(req.path)) {
      return res.status(403).json({ code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change your temporary password to continue' });
    }
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') return res.status(401).json({ message: 'Authentication required' });
    next(error);
  }
}

