-- ============================================================================
-- 29B. PHASE 2 ADMIN WORKFLOWS (RETURN / CANCELLATION / PAYMENT / REPORT PERMS)
-- ============================================================================

-- Return & exchange requests (foundation + admin processing)
CREATE TABLE IF NOT EXISTS public.return_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  order_item_id uuid REFERENCES public.order_items(id) ON DELETE RESTRICT,
  customer_id uuid REFERENCES public.customers(id) ON DELETE RESTRICT,
  request_type text NOT NULL DEFAULT 'return'
    CHECK (request_type IN ('return', 'exchange', 'refund_only')),
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  customer_notes text,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN (
      'requested', 'under_review', 'approved', 'rejected',
      'pickup_scheduled', 'received', 'refund_initiated', 'completed', 'cancelled'
    )),
  requested_refund_paise bigint CHECK (requested_refund_paise IS NULL OR requested_refund_paise >= 0),
  admin_notes text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Order cancellation requests (foundation + admin review)
CREATE TABLE IF NOT EXISTS public.cancellation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id uuid REFERENCES public.customers(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'rejected', 'completed')),
  admin_notes text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_return_requests_order ON public.return_requests(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_return_requests_status ON public.return_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cancellation_requests_order ON public.cancellation_requests(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cancellation_requests_status ON public.cancellation_requests(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_return_requests_updated_at ON public.return_requests;
CREATE TRIGGER trg_return_requests_updated_at
  BEFORE UPDATE ON public.return_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_cancellation_requests_updated_at ON public.cancellation_requests;
CREATE TRIGGER trg_cancellation_requests_updated_at
  BEFORE UPDATE ON public.cancellation_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.return_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cancellation_requests ENABLE ROW LEVEL SECURITY;

-- Additional Phase 2 permissions
INSERT INTO public.admin_permissions (code, module, description)
VALUES
  ('payments.read',  'payments', 'View payment records and refund foundations'),
  ('payments.write', 'payments', 'Record manual/foundation refund status updates'),
  ('returns.read',   'returns',  'View customer return and cancellation requests'),
  ('returns.write',  'returns',  'Review, approve, reject, and note return/cancellation requests'),
  ('reports.read',   'reports',  'View sales reports and operational analytics')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.admin_role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.admin_roles r
CROSS JOIN public.admin_permissions p
WHERE r.code = 'owner'
  AND p.code IN ('payments.read', 'payments.write', 'returns.read', 'returns.write', 'reports.read')
ON CONFLICT DO NOTHING;

-- RLS Policies for Phase 2 tables and expanded payment/refund administration
DROP POLICY IF EXISTS return_requests_select ON public.return_requests;
CREATE POLICY return_requests_select ON public.return_requests
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('returns.read') OR public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS return_requests_write ON public.return_requests;
CREATE POLICY return_requests_write ON public.return_requests
  FOR ALL TO authenticated
  USING (public.has_admin_permission('returns.write'))
  WITH CHECK (public.has_admin_permission('returns.write'));

DROP POLICY IF EXISTS cancellation_requests_select ON public.cancellation_requests;
CREATE POLICY cancellation_requests_select ON public.cancellation_requests
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('returns.read') OR public.has_admin_permission('orders.read'));

DROP POLICY IF EXISTS cancellation_requests_write ON public.cancellation_requests;
CREATE POLICY cancellation_requests_write ON public.cancellation_requests
  FOR ALL TO authenticated
  USING (public.has_admin_permission('returns.write'))
  WITH CHECK (public.has_admin_permission('returns.write'));

DROP POLICY IF EXISTS payments_read_perm ON public.payments;
CREATE POLICY payments_read_perm ON public.payments
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('payments.read'));

DROP POLICY IF EXISTS payments_write_perm ON public.payments;
CREATE POLICY payments_write_perm ON public.payments
  FOR ALL TO authenticated
  USING (public.has_admin_permission('payments.write'))
  WITH CHECK (public.has_admin_permission('payments.write'));

DROP POLICY IF EXISTS refunds_read_perm ON public.refunds;
CREATE POLICY refunds_read_perm ON public.refunds
  FOR SELECT TO authenticated
  USING (public.has_admin_permission('payments.read') OR public.has_admin_permission('returns.read'));

DROP POLICY IF EXISTS refunds_write_perm ON public.refunds;
CREATE POLICY refunds_write_perm ON public.refunds
  FOR ALL TO authenticated
  USING (public.has_admin_permission('payments.write'))
  WITH CHECK (public.has_admin_permission('payments.write'));
