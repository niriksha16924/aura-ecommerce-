import { Router } from 'express';
import { z } from 'zod';
import { AppError, asyncHandler, NotFoundError, ValidationError } from '../lib/errors.js';
import { sendSuccess } from '../lib/response.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const createRefundSchema = z.object({
  order_id: z.string().uuid(),
  payment_id: z.string().uuid().nullable().optional(),
  amount_paise: z.number().int().positive(),
  reason: z.string().trim().min(3).max(500),
});

const updateRefundSchema = z.object({
  status: z.enum(['pending', 'approved', 'processed', 'rejected', 'failed']),
  provider_refund_id: z.string().trim().max(120).nullable().optional(),
});

const TERMINAL_REFUND_STATES = new Set(['processed', 'rejected']);

export function createAdminPaymentsRouter({ authMiddleware = createAuthMiddleware() } = {}) {
  const router = Router();

  router.get(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requireAdminPermission('payments.read'),
    asyncHandler(async (req, res) => {
      const { supabase } = req.auth;
      const [payRes, refRes] = await Promise.all([
        supabase
          .from('payments')
          .select(
            '*, order:orders(id, order_number, customer_name_snapshot, payment_status, grand_total_paise)'
          )
          .order('recorded_at', { ascending: false })
          .limit(250),
        supabase
          .from('refunds')
          .select(
            '*, order:orders(id, order_number, customer_name_snapshot), payment:payments(id, provider, provider_payment_id)'
          )
          .order('created_at', { ascending: false })
          .limit(250),
      ]);

      if (payRes.error) throw payRes.error;
      if (refRes.error) throw refRes.error;

      return sendSuccess(res, {
        payments: payRes.data || [],
        refunds: refRes.data || [],
      });
    })
  );

  router.post(
    '/refunds',
    authMiddleware.requireAuth,
    authMiddleware.requireAdminPermission('payments.write'),
    validateBody(createRefundSchema),
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const { order_id, payment_id, amount_paise, reason } = req.body;

      const { data: order, error: ordErr } = await supabase
        .from('orders')
        .select('id, order_number, grand_total_paise')
        .eq('id', order_id)
        .maybeSingle();

      if (ordErr) throw ordErr;
      if (!order) throw new NotFoundError('Target order not found.');

      if (amount_paise > Number(order.grand_total_paise)) {
        throw new ValidationError('Refund amount cannot exceed the order grand total.');
      }

      const { data: created, error: insErr } = await supabase
        .from('refunds')
        .insert({
          order_id,
          payment_id: payment_id || null,
          amount_paise,
          reason,
          status: 'pending',
          processed_by: user.id,
        })
        .select('*')
        .single();

      if (insErr) throw insErr;

      await supabase.rpc('record_activity_log', {
        p_action: 'refund.create_foundation',
        p_entity_type: 'refunds',
        p_entity_id: String(created.id),
        p_metadata: { order_id, order_number: order.order_number, amount_paise },
      });

      return sendSuccess(res, created, 201);
    })
  );

  router.patch(
    '/refunds/:id',
    authMiddleware.requireAuth,
    authMiddleware.requireAdminPermission('payments.write'),
    validateBody(updateRefundSchema),
    asyncHandler(async (req, res) => {
      const { supabase, user } = req.auth;
      const { id } = req.params;
      const { status, provider_refund_id } = req.body;

      const { data: existing, error: findErr } = await supabase
        .from('refunds')
        .select('id, status, order_id')
        .eq('id', id)
        .maybeSingle();

      if (findErr) throw findErr;
      if (!existing) throw new NotFoundError('Refund record not found.');

      if (TERMINAL_REFUND_STATES.has(existing.status) && existing.status !== status) {
        throw new AppError(`Refund in "${existing.status}" state cannot transition to "${status}".`, {
          statusCode: 409,
          code: 'INVALID_STATUS_TRANSITION',
        });
      }

      const { data: updated, error: upErr } = await supabase
        .from('refunds')
        .update({
          status,
          provider_refund_id: provider_refund_id ?? undefined,
          processed_by: user.id,
        })
        .eq('id', id)
        .select('*')
        .single();

      if (upErr) throw upErr;

      await supabase.rpc('record_activity_log', {
        p_action: 'refund.status_update',
        p_entity_type: 'refunds',
        p_entity_id: String(id),
        p_metadata: { from: existing.status, to: status },
      });

      return sendSuccess(res, updated);
    })
  );

  return router;
}
