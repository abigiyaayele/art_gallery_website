-- Marketplace, phase 1: artist applications, marketplace listings and platform settings.

-- One row of platform-wide settings. The marketplace's name and domain live
-- here so they can change without a deploy.
CREATE TABLE platform_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  marketplace_name text NOT NULL DEFAULT 'Art Marketplace',
  marketplace_domain text NOT NULL DEFAULT '',
  -- Platform commission in basis points (150 = 1.5%), kept between 1% and 2%.
  commission_bps integer NOT NULL DEFAULT 150 CHECK (commission_bps BETWEEN 100 AND 200),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO platform_settings (id) VALUES (true);

-- Artists apply from the public sign-up page; an admin approves (which creates
-- their workspace) or rejects. The password is chosen at sign-up and hashed.
CREATE TABLE artist_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  country text NOT NULL,
  city text NOT NULL DEFAULT '',
  mediums text[] NOT NULL DEFAULT '{}',
  statement text NOT NULL,
  portfolio_links text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  review_note text NOT NULL DEFAULT '',
  tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One open application per email.
CREATE UNIQUE INDEX artist_applications_one_pending ON artist_applications (email) WHERE status = 'pending';
CREATE INDEX artist_applications_status_idx ON artist_applications (status, created_at DESC);

-- Marketplace settings per artist.
ALTER TABLE tenants
  ADD COLUMN marketplace_trusted boolean NOT NULL DEFAULT false,
  ADD COLUMN commission_bps integer CHECK (commission_bps IS NULL OR commission_bps BETWEEN 100 AND 200),
  ADD COLUMN ships_from_country text NOT NULL DEFAULT '',
  ADD COLUMN handling_days integer NOT NULL DEFAULT 5 CHECK (handling_days BETWEEN 1 AND 30);

-- An artwork's marketplace listing: the physical details buyers and shipping
-- need, and its review state. The artwork itself stays in the catalog.
CREATE TABLE marketplace_listings (
  artwork_id uuid PRIMARY KEY REFERENCES artworks(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'not_listed' CHECK (status IN ('not_listed', 'in_review', 'live', 'rejected')),
  review_note text NOT NULL DEFAULT '',
  width_cm numeric(7, 1) CHECK (width_cm IS NULL OR width_cm > 0),
  height_cm numeric(7, 1) CHECK (height_cm IS NULL OR height_cm > 0),
  depth_cm numeric(7, 1) CHECK (depth_cm IS NULL OR depth_cm > 0),
  weight_kg numeric(7, 2) CHECK (weight_kg IS NULL OR weight_kg > 0),
  framed boolean NOT NULL DEFAULT false,
  ready_to_hang boolean NOT NULL DEFAULT false,
  style text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  submitted_at timestamptz,
  reviewed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX marketplace_listings_tenant_idx ON marketplace_listings (tenant_id);
CREATE INDEX marketplace_listings_status_idx ON marketplace_listings (status, submitted_at);
