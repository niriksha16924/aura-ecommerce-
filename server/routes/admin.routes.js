import { Router } from 'express';
import { createAdminPaymentsRouter } from './admin.payments.routes.js';
import { createAdminReturnsRouter } from './admin.returns.routes.js';
import { createAdminReportsRouter } from './admin.reports.routes.js';

export function createAdminRouter(deps = {}) {
  const router = Router();

  router.use('/payments', createAdminPaymentsRouter(deps.payments));
  router.use('/returns', createAdminReturnsRouter(deps.returns));
  router.use('/reports', createAdminReportsRouter(deps.reports));

  return router;
}
