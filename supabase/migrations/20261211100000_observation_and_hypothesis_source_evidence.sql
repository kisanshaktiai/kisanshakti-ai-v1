-- 2026-12-11 — Source record for signs and causes of the decision brain.
-- NOT APPLIED. Proposed for approval. Mirrors public.rule_source_evidence (same columns,
-- same evidence_role values, RLS on, service-role read policy). Adds two empty tables only;
-- changes no existing table, row, function or policy. Each statement stands alone.
-- Rollback: nothing reads these tables until content batches write to them; to retire them,
-- revoke the grants (tables are never dropped).

create table if not exists public.observation_source_evidence (
  id uuid primary key default gen_random_uuid(),
  observation_code text not null references public.observation_master(observation_code),
  source_id uuid not null references public.knowledge_sources(id),
  claim_supported text not null,
  evidence_role text not null default 'primary'
    check (evidence_role = any (array['primary'::text, 'corroborating'::text, 'regulatory_basis'::text])),
  added_by text not null,
  added_at timestamptz not null default now()
);

create table if not exists public.hypothesis_source_evidence (
  id uuid primary key default gen_random_uuid(),
  hypothesis_id text not null references public.hypothesis_master(hypothesis_id),
  source_id uuid not null references public.knowledge_sources(id),
  claim_supported text not null,
  evidence_role text not null default 'primary'
    check (evidence_role = any (array['primary'::text, 'corroborating'::text, 'regulatory_basis'::text])),
  added_by text not null,
  added_at timestamptz not null default now()
);

create index if not exists observation_source_evidence_code_idx on public.observation_source_evidence (observation_code);
create index if not exists hypothesis_source_evidence_hyp_idx on public.hypothesis_source_evidence (hypothesis_id);

alter table public.observation_source_evidence enable row level security;
alter table public.hypothesis_source_evidence enable row level security;

revoke all on public.observation_source_evidence from anon, authenticated;
revoke all on public.hypothesis_source_evidence from anon, authenticated;

drop policy if exists ose_read_service on public.observation_source_evidence;
create policy ose_read_service on public.observation_source_evidence for select to service_role using (true);
drop policy if exists hse_read_service on public.hypothesis_source_evidence;
create policy hse_read_service on public.hypothesis_source_evidence for select to service_role using (true);
