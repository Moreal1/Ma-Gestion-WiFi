-- ============================================================================
-- Migration 002 : Table des frais, abonnements Starlink et investissements matériel
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('starlink', 'materiel', 'maintenance', 'autre')),
  billing_month TEXT CHECK (billing_month IS NULL OR billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  expense_date DATE NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price_xof INTEGER NOT NULL CHECK (unit_price_xof >= 0),
  total_amount_xof INTEGER NOT NULL CHECK (total_amount_xof >= 0),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_category ON public.expenses(category);
CREATE INDEX IF NOT EXISTS idx_expenses_month ON public.expenses(billing_month);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(expense_date DESC);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_full_access ON public.expenses;
CREATE POLICY admin_full_access ON public.expenses
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
