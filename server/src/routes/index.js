import { Router } from 'express';
import { authRoutes } from './authRoutes.js';
import { inventoryRoutes } from './inventoryRoutes.js';
import { posRoutes } from './posRoutes.js';
import { reportRoutes } from './reportRoutes.js';
import { settingsRoutes } from './settingsRoutes.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const apiRoutes = Router();
apiRoutes.get('/health', (_req, res) => res.json({ status: 'ok' }));
apiRoutes.use('/auth', authRoutes);
apiRoutes.use('/settings', settingsRoutes);
apiRoutes.use('/reports', reportRoutes);
apiRoutes.use('/', posRoutes);
apiRoutes.use('/', inventoryRoutes);

// Example protected endpoints establish the role policy for later API stages.
apiRoutes.get('/admin/access', requireAuth, requireRole('admin'), (_req, res) => res.json({ access: 'admin' }));
apiRoutes.get('/cashier/access', requireAuth, requireRole('admin', 'cashier'), (_req, res) => res.json({ access: 'cashier' }));
