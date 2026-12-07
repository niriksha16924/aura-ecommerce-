import { Router } from 'express';
import { asyncHandler } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  getAuraUserContext,
  updateMyAuraProfile,
  updateMyProfileSchema,
} from '../models/user.model.js';

/**
 * Protected identity routes verifying Supabase Auth JWT on the Express backend
 * and returning/updating the unified AURA User Model via RLS.
 */
export function createAuthRouter({ authMiddleware = createAuthMiddleware() } = {}) {
  const router = Router();

  router.get(
    '/me',
    authMiddleware.requireAuth,
    asyncHandler(async (req, res) => {
      const { user, supabase } = req.auth;
      const userModel = await getAuraUserContext(supabase, user);

      return sendSuccess(res, {
        user: userModel,
        profile: userModel.profile,
        roles: userModel.roles,
      });
    })
  );

  router.patch(
    '/me',
    authMiddleware.requireAuth,
    validateBody(updateMyProfileSchema),
    asyncHandler(async (req, res) => {
      const { user, supabase } = req.auth;
      const userModel = await updateMyAuraProfile(supabase, user, req.body);

      return sendSuccess(res, {
        user: userModel,
        profile: userModel.profile,
        roles: userModel.roles,
      });
    })
  );

  return router;
}
