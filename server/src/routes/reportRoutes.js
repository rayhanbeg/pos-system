import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { buildDashboard, getTodayAndWeek, loadReport, reportCsv } from '../services/reporting.js';
import { reportExportSchema, reportRangeSchema } from '../validation/reportSchemas.js';

export const reportRoutes = Router();
reportRoutes.use(requireAuth, requireRole('admin'));

function dhakaBoundary(value, nextDay = false) {
  const utc = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(utc.getTime()) || utc.toISOString().slice(0, 10) !== value) return null;
  const result = new Date(`${value}T00:00:00+06:00`);
  if (nextDay) result.setUTCDate(result.getUTCDate() + 1);
  return result;
}

function rangeFromQuery(query, res) {
  const from = dhakaBoundary(query.from);
  const to = dhakaBoundary(query.to, true);
  if (!from || !to) {
    res.status(400).json({ message: 'Enter valid report dates' });
    return null;
  }
  if (from >= to) {
    res.status(400).json({ message: 'Start date must not be after end date' });
    return null;
  }
  return { from, to };
}

reportRoutes.get('/dashboard', async (_req, res) => {
  const { today, tomorrow, weekStart } = getTodayAndWeek();
  const report = await loadReport({ from: weekStart, to: tomorrow });
  res.json({ dashboard: buildDashboard(report, today, weekStart) });
});

reportRoutes.get('/export', validate(reportExportSchema), async (req, res) => {
  const range = rangeFromQuery(req.validated.query, res);
  if (!range) return;
  const report = await loadReport(range);
  const csv = reportCsv(report, req.validated.query.dataset);
  const filename = `pos-${req.validated.query.dataset}-${req.validated.query.from}-to-${req.validated.query.to}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(`\uFEFF${csv}`);
});

reportRoutes.get('/', validate(reportRangeSchema), async (req, res) => {
  const range = rangeFromQuery(req.validated.query, res);
  if (!range) return;
  const report = await loadReport(range);
  res.json({ report, from: req.validated.query.from, to: req.validated.query.to });
});

