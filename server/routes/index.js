import { Router } from 'express';
import { createHealthRouter } from './health.routes.js';
import { createAuthRouter } from './auth.routes.js';
import { createAdminRouter } from './admin.routes.js';
import { createStorefrontRouter } from './storefront.routes.js';
import { createCartRouter } from './cart.routes.js';
import { createCheckoutRouter } from './checkout.routes.js';
import { createCustomerRouter } from './customer.routes.js';

export function createApiV1Router(deps = {}) {
  const router = Router();

  router.use('/health', createHealthRouter(deps.health));
  router.use('/auth', createAuthRouter(deps.auth));
  router.use('/admin', createAdminRouter(deps.admin));
  router.use('/storefront', createStorefrontRouter(deps.storefront));
  router.use('/cart', createCartRouter(deps.cart));
  router.use('/checkout', createCheckoutRouter(deps.checkout));
  router.use('/customer', createCustomerRouter(deps.customer));

  return router;
}
