-- AwaazIQ Voice Context Graph Schema (PostgreSQL 15+)
-- Models core agricultural entities (Crop, Location, Symptom, Date) and
-- historical graph relationships ('reported_on', 'located_at', 'related_to_previous_incident').

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Core Domain Entities
CREATE TABLE farmers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    primary_language VARCHAR(8) NOT NULL CHECK (primary_language IN ('te', 'hi', 'ta', 'kn', 'mr', 'en')),
    fpo_name TEXT,
    consent_audio_storage BOOLEAN NOT NULL DEFAULT TRUE,
    consent_expert_sharing BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_id UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    plot_label TEXT NOT NULL,          -- e.g., 'West Field Plot B'
    village TEXT NOT NULL,
    mandal TEXT NOT NULL,
    district TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'Andhra Pradesh',
    acreage NUMERIC(6, 2),
    UNIQUE (farmer_id, plot_label, village)
);

CREATE TABLE crops (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canonical_name TEXT NOT NULL UNIQUE, -- e.g., 'Sona Masoori Paddy'
    regional_aliases TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE symptoms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    canonical_name TEXT NOT NULL UNIQUE, -- e.g., 'Brown Spindle Leaf Spots'
    category TEXT NOT NULL               -- e.g., 'foliar', 'pest', 'water_stress'
);

CREATE TABLE incident_dates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    calendar_date DATE NOT NULL UNIQUE,
    season TEXT NOT NULL                 -- e.g., 'Kharif', 'Rabi'
);

CREATE TABLE voice_conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_id UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    language_code VARCHAR(8) NOT NULL,
    transcript_original TEXT NOT NULL,
    transcript_english TEXT NOT NULL,
    extraction_confidence NUMERIC(4, 3) NOT NULL,
    user_corrected BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Longitudinal Crop Incidents
CREATE TABLE crop_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_id UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    crop_id UUID REFERENCES crops(id),
    location_id UUID REFERENCES locations(id),
    title TEXT NOT NULL,
    severity VARCHAR(16) NOT NULL CHECK (severity IN ('low', 'moderate', 'high', 'critical')),
    status VARCHAR(24) NOT NULL CHECK (status IN ('open', 'follow_up_needed', 'under_review', 'resolved')),
    delta_summary TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Unified Voice Context Graph Nodes & Typed Relationships
CREATE TYPE context_node_type AS ENUM (
    'Crop',
    'Location',
    'Symptom',
    'Date',
    'Weather',
    'Treatment',
    'CropIncident'
);

CREATE TYPE context_relation_type AS ENUM (
    'reported_on',
    'located_at',
    'related_to_previous_incident',
    'exhibits_symptom',
    'triggered_by',
    'treated_with'
);

CREATE TABLE context_nodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_id UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    node_type context_node_type NOT NULL,
    label TEXT NOT NULL,
    ref_table TEXT,                    -- Optional link to crops/locations/symptoms/incident_dates/crop_incidents
    ref_id UUID,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    mention_count INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX idx_context_nodes_farmer_type ON context_nodes (farmer_id, node_type);
CREATE INDEX idx_context_nodes_label ON context_nodes (farmer_id, LOWER(label));

CREATE TABLE context_edges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farmer_id UUID NOT NULL REFERENCES farmers(id) ON DELETE CASCADE,
    source_node_id UUID NOT NULL REFERENCES context_nodes(id) ON DELETE CASCADE,
    target_node_id UUID NOT NULL REFERENCES context_nodes(id) ON DELETE CASCADE,
    relation context_relation_type NOT NULL,
    evidence_conversation_id UUID REFERENCES voice_conversations(id) ON DELETE SET NULL,
    observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    weight INTEGER NOT NULL DEFAULT 1,
    properties JSONB NOT NULL DEFAULT '{}'::jsonb,
    CHECK (source_node_id <> target_node_id)
);

CREATE INDEX idx_context_edges_source ON context_edges (source_node_id, relation);
CREATE INDEX idx_context_edges_target ON context_edges (target_node_id, relation);

-- Example Historical Tracking Query:
-- Traverse all incidents located at Plot B and trace linked previous incidents + dates.
/*
WITH RECURSIVE incident_chain AS (
    SELECT e.source_node_id, e.target_node_id, e.relation, e.observed_at, 1 AS depth
    FROM context_edges e
    JOIN context_nodes n ON n.id = e.source_node_id
    WHERE n.node_type = 'CropIncident'
      AND e.relation IN ('located_at', 'reported_on', 'related_to_previous_incident')
    UNION ALL
    SELECT e.source_node_id, e.target_node_id, e.relation, e.observed_at, ic.depth + 1
    FROM context_edges e
    JOIN incident_chain ic ON e.source_node_id = ic.target_node_id
    WHERE e.relation = 'related_to_previous_incident' AND ic.depth < 5
)
SELECT * FROM incident_chain ORDER BY observed_at ASC;
*/
