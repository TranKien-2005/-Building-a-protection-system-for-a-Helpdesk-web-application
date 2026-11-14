-- Lược đồ ban đầu của ITDesk
CREATE TYPE user_role AS ENUM ('employee', 'agent', 'admin');
CREATE TYPE ticket_status AS ENUM ('open', 'in_progress', 'waiting', 'resolved', 'closed');
CREATE TYPE ticket_priority AS ENUM ('low', 'medium', 'high', 'urgent');

CREATE TABLE departments (
  id   SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE categories (
  id        SERIAL PRIMARY KEY,
  name      VARCHAR(80) NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE users (
  id                 SERIAL PRIMARY KEY,
  email              VARCHAR(254) NOT NULL UNIQUE,
  full_name          VARCHAR(120) NOT NULL,
  password_hash      TEXT NOT NULL,
  role               user_role NOT NULL DEFAULT 'employee',
  department_id      INTEGER REFERENCES departments(id),
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,
  locked_until       TIMESTAMPTZ,
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  last_login_at      TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_department ON users(department_id);

CREATE SEQUENCE ticket_code_seq;

CREATE TABLE tickets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code            VARCHAR(20) NOT NULL UNIQUE
                  DEFAULT ('TCK-' || lpad(nextval('ticket_code_seq')::text, 4, '0')),
  title           VARCHAR(150) NOT NULL,
  description     TEXT NOT NULL,                 -- markdown
  status          ticket_status NOT NULL DEFAULT 'open',
  priority        ticket_priority NOT NULL DEFAULT 'medium',
  category_id     INTEGER REFERENCES categories(id),
  requester_id    INTEGER NOT NULL REFERENCES users(id),
  assignee_id     INTEGER REFERENCES users(id),
  department_id   INTEGER REFERENCES departments(id),
  is_confidential BOOLEAN NOT NULL DEFAULT FALSE,
  sla_due_at      TIMESTAMPTZ NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at     TIMESTAMPTZ
);
ALTER SEQUENCE ticket_code_seq OWNED BY tickets.code;
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_priority ON tickets(priority);
CREATE INDEX idx_tickets_requester ON tickets(requester_id);
CREATE INDEX idx_tickets_assignee ON tickets(assignee_id);
CREATE INDEX idx_tickets_department ON tickets(department_id);
CREATE INDEX idx_tickets_created_at ON tickets(created_at DESC);
CREATE INDEX idx_tickets_sla_due ON tickets(sla_due_at) WHERE status NOT IN ('resolved', 'closed');

CREATE TABLE comments (
  id          SERIAL PRIMARY KEY,
  ticket_id   UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_id   INTEGER NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_comments_ticket ON comments(ticket_id, created_at);

CREATE TABLE attachments (
  id            SERIAL PRIMARY KEY,
  ticket_id     UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  uploader_id   INTEGER NOT NULL REFERENCES users(id),
  original_name VARCHAR(255) NOT NULL,
  stored_name   VARCHAR(100) NOT NULL UNIQUE,
  mime_type     VARCHAR(100) NOT NULL,
  size_bytes    INTEGER NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_attachments_ticket ON attachments(ticket_id);

CREATE TABLE audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action      VARCHAR(60) NOT NULL,
  entity_type VARCHAR(40),
  entity_id   VARCHAR(64),
  ip          VARCHAR(64),
  user_agent  TEXT,
  metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_actor ON audit_logs(actor_id);
CREATE INDEX idx_audit_action ON audit_logs(action);
CREATE INDEX idx_audit_created_at ON audit_logs(created_at DESC);

CREATE TABLE password_reset_tokens (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,   -- SHA-256 của token, không lưu token gốc
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ
);
CREATE INDEX idx_reset_user ON password_reset_tokens(user_id);
