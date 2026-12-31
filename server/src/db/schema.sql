-- DrMedicalSoft Pro - esquema PostgreSQL propio (reemplaza Supabase)
-- auth.users de Supabase se reemplaza por la tabla users de abajo;
-- el control de acceso por user_id se hace en las rutas de Express
-- en vez de con Row Level Security.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  specialty text DEFAULT 'Medicina General',
  license_number text,
  phone text,
  avatar_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_price_id text,
  plan text DEFAULT 'free' CHECK (plan IN ('free', 'monthly', 'yearly')),
  status text DEFAULT 'inactive' CHECK (status IN ('active', 'inactive', 'canceled', 'past_due', 'trialing')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  date_of_birth date NOT NULL,
  gender text,
  blood_type text,
  email text,
  phone text,
  address text,
  photo_url text,
  emergency_contact_name text,
  emergency_contact_phone text,
  allergies text[] DEFAULT ARRAY[]::text[],
  chronic_conditions text[] DEFAULT ARRAY[]::text[],
  current_medications jsonb DEFAULT '[]'::jsonb,
  status text DEFAULT 'activo',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE,
  appointment_date timestamptz NOT NULL,
  duration_minutes integer DEFAULT 30,
  type text DEFAULT 'presencial',
  status text DEFAULT 'programada',
  reason text,
  notes text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS medical_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES appointments(id) ON DELETE SET NULL,
  consultation_date timestamptz DEFAULT now(),
  reason_for_visit text,
  vital_signs jsonb DEFAULT '{}'::jsonb,
  examination_notes text,
  diagnosis text,
  treatment text,
  prescriptions jsonb DEFAULT '[]'::jsonb,
  attachments text[] DEFAULT ARRAY[]::text[],
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE,
  medical_record_id uuid REFERENCES medical_records(id) ON DELETE SET NULL,
  medications jsonb DEFAULT '[]'::jsonb,
  instructions text,
  issued_date timestamptz DEFAULT now(),
  valid_until timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS medical_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE,
  alert_type text NOT NULL,
  title text NOT NULL,
  description text,
  priority text DEFAULT 'media',
  due_date timestamptz,
  status text DEFAULT 'pendiente',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL,
  document_type text NOT NULL,
  title text NOT NULL,
  file_url text NOT NULL,
  notes text,
  upload_date timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  sender_type text NOT NULL,
  recipient_id uuid NOT NULL,
  recipient_type text NOT NULL,
  subject text,
  content text NOT NULL,
  is_read boolean DEFAULT false,
  attachments text[] DEFAULT ARRAY[]::text[],
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patients_user_id ON patients(user_id);
CREATE INDEX IF NOT EXISTS idx_appointments_user_id ON appointments(user_id);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);
CREATE INDEX IF NOT EXISTS idx_medical_records_user_id ON medical_records(user_id);
CREATE INDEX IF NOT EXISTS idx_medical_records_patient ON medical_records(patient_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_user_id ON prescriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_medical_alerts_user_id ON medical_alerts(user_id);
CREATE INDEX IF NOT EXISTS idx_medical_alerts_patient ON medical_alerts(patient_id);
CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id);
CREATE INDEX IF NOT EXISTS idx_documents_patient ON documents(patient_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);

-- Legado (NanoClaw). El asistente actual usa LangGraph + DeepSeek y sólo agent_messages.
CREATE TABLE IF NOT EXISTS doctor_agent_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  nanoclaw_agent_group_id text NOT NULL,
  nanoclaw_conversation_id text NOT NULL,
  provider text NOT NULL DEFAULT 'claude' CHECK (provider IN ('claude', 'opencode')),
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_messages_user_id ON agent_messages(user_id);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('appointment', 'alert', 'agent')),
  title text NOT NULL,
  message text NOT NULL,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe ON notifications(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

-- ============================================================================
-- Micro SaaS multi-tenant: clínicas (organizations), miembros y roles
-- ----------------------------------------------------------------------------
-- Cada usuario pertenece a una o más clínicas. Los datos clínicos llevan
-- organization_id (la clínica) y user_id (el profesional dueño del registro).
--   * owner / admin  -> ven todos los datos de su clínica
--   * doctor         -> ve sólo SUS pacientes, citas, historias y recetas
--   * assistant      -> agenda y pacientes de la clínica; sin historias clínicas
-- La suscripción se cobra por clínica y la heredan todos sus miembros.
-- Esta sección es idempotente: se puede volver a correr sobre una base existente.
-- ============================================================================

CREATE TABLE IF NOT EXISTS organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'doctor' CHECK (role IN ('owner', 'admin', 'doctor', 'assistant')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'doctor' CHECK (role IN ('admin', 'doctor', 'assistant')),
  token text UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  invited_by uuid REFERENCES users(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE,
  title text,
  content text NOT NULL,
  category text DEFAULT 'general',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_invitations_org ON invitations(organization_id);
CREATE INDEX IF NOT EXISTS idx_notes_org_user ON notes(organization_id, user_id);

-- organization_id en las tablas de datos clínicos
ALTER TABLE patients        ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE appointments    ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE prescriptions   ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE medical_alerts  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE documents       ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE notifications   ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE;

-- La suscripción pasa a ser por clínica
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS seats integer DEFAULT 1;
ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS subscriptions_user_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_org ON subscriptions(organization_id);

-- Backfill: cada usuario existente sin clínica recibe una clínica propia (owner)
DO $$
DECLARE
  u record;
  new_org uuid;
BEGIN
  FOR u IN
    SELECT us.id, coalesce(p.full_name, us.email) AS name
    FROM users us
    LEFT JOIN profiles p ON p.id = us.id
    WHERE NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = us.id)
  LOOP
    INSERT INTO organizations (name, owner_id) VALUES ('Consultorio de ' || u.name, u.id) RETURNING id INTO new_org;
    INSERT INTO memberships (organization_id, user_id, role) VALUES (new_org, u.id, 'owner');
  END LOOP;
END $$;

-- Los registros antiguos quedan en la clínica propia (owner) de su usuario
UPDATE patients t SET organization_id = o.id FROM organizations o WHERE t.organization_id IS NULL AND o.owner_id = t.user_id;
UPDATE appointments t SET organization_id = o.id FROM organizations o WHERE t.organization_id IS NULL AND o.owner_id = t.user_id;
UPDATE medical_records t SET organization_id = o.id FROM organizations o WHERE t.organization_id IS NULL AND o.owner_id = t.user_id;
UPDATE prescriptions t SET organization_id = o.id FROM organizations o WHERE t.organization_id IS NULL AND o.owner_id = t.user_id;
UPDATE medical_alerts t SET organization_id = o.id FROM organizations o WHERE t.organization_id IS NULL AND o.owner_id = t.user_id;
UPDATE documents t SET organization_id = o.id FROM organizations o WHERE t.organization_id IS NULL AND o.owner_id = t.user_id;
UPDATE notifications t SET organization_id = o.id FROM organizations o WHERE t.organization_id IS NULL AND o.owner_id = t.user_id;
UPDATE subscriptions t SET organization_id = o.id FROM organizations o WHERE t.organization_id IS NULL AND o.owner_id = t.user_id;

CREATE INDEX IF NOT EXISTS idx_patients_org ON patients(organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_appointments_org ON appointments(organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_medical_records_org ON medical_records(organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_org ON prescriptions(organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_medical_alerts_org ON medical_alerts(organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_org ON notifications(organization_id, user_id);

-- ============================================================================
-- Súper Administrador de plataforma y módulos por clínica
-- ----------------------------------------------------------------------------
-- users.is_superadmin: dueño del Micro SaaS. Ve métricas globales, gestiona
-- clínicas, usuarios, planes y módulos. No lee expedientes clínicos.
-- organizations.features: módulos activables por clínica (ver lib/modules.ts).
-- ============================================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_superadmin boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS disabled_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at timestamptz;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_status_check;
ALTER TABLE organizations ADD CONSTRAINT organizations_status_check CHECK (status IN ('active', 'suspended'));
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS features jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_log(created_at DESC);

-- ============================================================================
-- Correo (SMTP): verificación de email y recuperación de contraseña.
-- Los tokens se guardan como hash SHA-256; el valor en claro sólo viaja por correo.
-- ============================================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE TABLE IF NOT EXISTS email_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  token_hash text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_email_tokens_user ON email_tokens(user_id, purpose);
