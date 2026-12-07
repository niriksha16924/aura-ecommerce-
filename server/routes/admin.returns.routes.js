import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, NotFoundError } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const updateReturnSchema = z.object({
  status: z.enum([
    'requested',
    'under_review',
    'approved',
    'rejected',
    'pickup_scheduled',
    'received',
    'refund_initiated',
    'completed',
    'cancelled',
  ]),
  requested_refund_paise: z.number().int().nonnegative().nullable().optional(),
  admin_notes: z.string().trim().max(1000).nullable().optional(),
});

const updateCancellationSchema = z.object({
  status: z.enum(['requested', 'approved', 'rejected', 'completed']),
  admin_notes: z.string().trim().max(1000).nullable().optional(),
});

export function createAdminReturnsRouter({ authMiddleware = createAuthMiddleware() } = {}) {
  const router = Router();

  router.get(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requireAdminPermission('returns.read'),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const [retRes, canRes] = await Promise.all([
        supabase
          .from('return_requests')
          .select(
            '*, order:orders(id, order_number, customer_name_snapshot, grand_total_paise), order_item:order_items(id, product_name_snapshot, sku_snapshot, quantity), customer:customers(id, full_name, email)'
          )
          .order('created_at', { ascending: false })
          .limit(250),
        supabase
          .from('cancellation_requests')
          .select(
            '*, order:orders(id, order_number, customer_name_snapshot, order_status, grand_total_paise), customer:customers(id, full_name, email)'
          )
          .order('created_at', { ascending: false })
          .limit(250),
      ]);

      if (retRes.error) throw retRes.error;
      if (canRes.error) throw canRes.error;

      return sendSuccess(res, {
        returnRequests: retRes.data || [],
        cancellationRequests: canRes.data || [],
      });
    })
  );

  router.patch(
    '/requests/:id',
    authMiddleware.requireAuth,
    authMiddleware.requireAdminPermission('returns.write'),
    validateBody(updateReturnSchema),
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const { id } = req.params;
      const { status, requested_refund_paise, admin_notes } = req.body;

      const { data: existing, error: findErr } = await supabase
        .from('return_requests')
        .select('id, status, order_id')
        .eq('id', id)
        .maybeSingle();

      if (findErr) throw findErr;
      if (!existing) throw new NotFoundError('Return request not found.');

      const { data: updated, error: upErr } = await supabase
        .from('return_requests')
        .update({
          status,
          ...(requested_refund_paise !== undefined ? { requested_refund_paise } : {}),
          ...(admin_notes !== undefined ? { admin_notes: admin_notes || null } : {}),
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .single();

      if (upErr) throw upErr;

      await supabase.rpc('record_activity_log', {
        p_action: 'return_request.review',
        p_entity_type: 'return_requests',
        p_entity_id: String(id),
        p_metadata: { from: existing.status, to: status, order_id: existing.order_id },
      });

      return sendSuccess(res, updated);
    })
  );

  router.patch(
    '/cancellations/:id',
    authMiddleware.requireAuth,
    authMiddleware.requireAdminPermission('returns.write'),
    validateBody(updateCancellationSchema),
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const { id } = req.params;
      const { status, admin_notes } = req.body;

      const { data: existing, error: findErr } = await supabase
        .from('cancellation_requests')
        .select('id, status, order_id')
        .eq('id', id)
        .maybeSingle();

      if (findErr) throw findErr;
      if (!existing) throw new NotFoundError('Cancellation request not found.');

      const { data: updated, error: upErr } = await supabase
        .from('cancellation_requests')
        .update({
          status,
          ...(admin_notes !== undefined ? { admin_notes: admin_notes || null } : {}),
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .single();

      if (upErr) throw upErr;

      await supabase.rpc('record_activity_log', {
        p_action: 'cancellation_request.review',
        p_entity_type: 'cancellation_requests',
        p_entity_id: String(id),
        p_metadata: { from: existing.status, to: status, order_id: existing.order_id },
      });

      return sendSuccess(res, updated);
    })
  );

  return router;
}
