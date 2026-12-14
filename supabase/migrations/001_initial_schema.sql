-- ============================================================================
-- Ma Gestion WiFi — Schéma PostgreSQL / Supabase complet
-- Fuseau horaire métier : Africa/Dakar | Devise : FCFA (XOF, entiers)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. admin_users : Un seul administrateur autorisé
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT 'Administrateur Ma Gestion WiFi',
  singleton_guard BOOLEAN NOT NULL DEFAULT TRUE UNIQUE CHECK (singleton_guard = TRUE),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.admin_users IS 'Compte administrateur unique de Ma Gestion WiFi (singleton_guard empêche un 2e compte).';

-- ----------------------------------------------------------------------------
-- 2. subscription_plans : Offres et tarifs paramétrables
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('maison', 'routeur_partage', 'autre')),
  monthly_price_xof INTEGER NOT NULL CHECK (monthly_price_xof >= 0),
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. subscribers : Fiche individuelle des abonnés
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_number INTEGER NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  plan_id UUID REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  subscription_type TEXT NOT NULL CHECK (subscription_type IN ('Maison', 'Routeur partagé', 'Autre')),
  monthly_rate_xof INTEGER NOT NULL CHECK (monthly_rate_xof >= 0),
  start_date DATE NOT NULL,
  billing_day SMALLINT NOT NULL CHECK (billing_day BETWEEN 1 AND 31),
  address TEXT DEFAULT '',
  wan_ip TEXT DEFAULT '',
  router_equipment TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'cancelled', 'archived')),
  network_note TEXT DEFAULT 'État physique Starlink géré manuellement sur l''installation réseau.',
  notes TEXT DEFAULT '',
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscribers_status ON public.subscribers(status);
CREATE INDEX IF NOT EXISTS idx_subscribers_billing_day ON public.subscribers(billing_day);
CREATE INDEX IF NOT EXISTS idx_subscribers_full_name ON public.subscribers(full_name);

-- ----------------------------------------------------------------------------
-- 4. subscriptions : Historique des abonnements et changements de tarifs
--    Garantit qu'un changement de tarif ne modifie jamais les anciennes mensualités.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id UUID NOT NULL REFERENCES public.subscribers(id) ON DELETE RESTRICT,
  plan_id UUID REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  monthly_rate_xof INTEGER NOT NULL CHECK (monthly_rate_xof >= 0),
  effective_from DATE NOT NULL,
  effective_to DATE,
  billing_day SMALLINT NOT NULL CHECK (billing_day BETWEEN 1 AND 31),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'ended')),
  change_reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_subscriber ON public.subscriptions(subscriber_id, effective_from DESC);

-- ----------------------------------------------------------------------------
-- 5. monthly_invoices : Mensualités uniques par client et par période (YYYY-MM)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monthly_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id UUID NOT NULL REFERENCES public.subscribers(id) ON DELETE RESTRICT,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  billing_month TEXT NOT NULL CHECK (billing_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  due_date DATE NOT NULL,
  expected_amount_xof INTEGER NOT NULL CHECK (expected_amount_xof >= 0),
  paid_amount_xof INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount_xof >= 0),
  balance_xof INTEGER GENERATED ALWAYS AS (GREATEST(expected_amount_xof - paid_amount_xof, 0)) STORED,
  status TEXT NOT NULL CHECK (status IN ('paid', 'unpaid', 'partial', 'overdue', 'not_applicable')),
  source TEXT NOT NULL DEFAULT 'system' CHECK (source IN ('system', 'excel_import')),
  excel_original_status TEXT,
  is_historical_import BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_monthly_invoice_subscriber_month UNIQUE (subscriber_id, billing_month)
);

CREATE INDEX IF NOT EXISTS idx_invoices_month ON public.monthly_invoices(billing_month);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON public.monthly_invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON public.monthly_invoices(due_date);
CREATE INDEX IF NOT EXISTS idx_invoices_subscriber ON public.monthly_invoices(subscriber_id);

-- ----------------------------------------------------------------------------
-- 6. payments : Transactions individuelles encaissées (traçables & idempotentes)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  subscriber_id UUID NOT NULL REFERENCES public.subscribers(id) ON DELETE RESTRICT,
  amount_xof INTEGER NOT NULL CHECK (amount_xof > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('wave', 'orange_money', 'cash', 'bank_transfer', 'other', 'unknown')),
  reference TEXT DEFAULT '',
  payment_date TIMESTAMPTZ,
  is_historical_import BOOLEAN NOT NULL DEFAULT FALSE,
  synced_from_offline BOOLEAN NOT NULL DEFAULT FALSE,
  offline_created_at TIMESTAMPTZ,
  notes TEXT DEFAULT '',
  recorded_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_subscriber ON public.payments(subscriber_id);
CREATE INDEX IF NOT EXISTS idx_payments_date ON public.payments(payment_date DESC);

-- ----------------------------------------------------------------------------
-- 7. payment_allocations : Répartition explicite et vérifiable d'un paiement
--    sur une ou plusieurs mensualités
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  invoice_id UUID NOT NULL REFERENCES public.monthly_invoices(id) ON DELETE RESTRICT,
  amount_xof INTEGER NOT NULL CHECK (amount_xof > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_payment_invoice_allocation UNIQUE (payment_id, invoice_id)
);

CREATE INDEX IF NOT EXISTS idx_allocations_payment ON public.payment_allocations(payment_id);
CREATE INDEX IF NOT EXISTS idx_allocations_invoice ON public.payment_allocations(invoice_id);

-- ----------------------------------------------------------------------------
-- 8. suspension_history : Historique manuel des suspensions et réactivations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.suspension_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscriber_id UUID NOT NULL REFERENCES public.subscribers(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('suspend', 'reactivate', 'cancel')),
  reason TEXT NOT NULL DEFAULT '',
  effective_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  network_action_note TEXT NOT NULL DEFAULT 'Action réseau Starlink à effectuer manuellement hors application.',
  performed_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suspension_subscriber ON public.suspension_history(subscriber_id, effective_date DESC);

-- ----------------------------------------------------------------------------
-- 9. audit_logs : Journal immuable des opérations financières et administratives
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  before_data JSONB,
  after_data JSONB,
  actor_id UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);

-- ----------------------------------------------------------------------------
-- 10. excel_import_batches : Archive brute et rapprochement des imports Excel
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.excel_import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name TEXT NOT NULL,
  raw_snapshot JSONB NOT NULL,
  reconciliation_report JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'validated' CHECK (status IN ('pending_review', 'validated', 'rejected')),
  validated_at TIMESTAMPTZ,
  validated_by UUID REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- Protection contre les suppressions accidentelles des données financières
-- ============================================================================
CREATE OR REPLACE FUNCTION public.prevent_financial_delete()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Suppression directe interdite sur la table % pour préserver la traçabilité financière.', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_no_delete_payments ON public.payments;
CREATE TRIGGER trg_no_delete_payments
  BEFORE DELETE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_allocations ON public.payment_allocations;
CREATE TRIGGER trg_no_delete_allocations
  BEFORE DELETE ON public.payment_allocations
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_no_delete_audit_logs ON public.audit_logs;
CREATE TRIGGER trg_no_delete_audit_logs
  BEFORE DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

-- ============================================================================
-- Row Level Security (RLS) — Accès strictement réservé à l'administrateur unique
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.admin_users WHERE id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suspension_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.excel_import_batches ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'admin_users',
    'subscription_plans',
    'subscribers',
    'subscriptions',
    'monthly_invoices',
    'payments',
    'payment_allocations',
    'suspension_history',
    'audit_logs',
    'excel_import_batches'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS admin_full_access ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY admin_full_access ON public.%I FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin())',
      tbl
    );
  END LOOP;
END $$;

-- ============================================================================
-- Tarifs initiaux par défaut (modifiables dans Paramètres)
-- ============================================================================
INSERT INTO public.subscription_plans (code, name, category, monthly_price_xof, description)
VALUES
  ('MAISON_10000', 'Abonnement Maison', 'maison', 10000, 'Connexion WiFi Starlink pour foyer / maison (IP WAN dédiée)'),
  ('ROUTEUR_2000', 'Routeur partagé (Standard)', 'routeur_partage', 2000, 'Accès WiFi via routeur partagé — tarif standard'),
  ('ROUTEUR_2500', 'Routeur partagé (Étendu)', 'routeur_partage', 2500, 'Accès WiFi via routeur partagé — tarif étendu')
ON CONFLICT (code) DO NOTHING;
