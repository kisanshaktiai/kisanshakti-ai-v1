-- STAGED — not applied. Apply only after the owner approves (shared Supabase project).
-- 2026-12-06 — Market: one read that summarises a crop's whole stored price history.
--
-- Why: the market-price-intelligence edge function cut every history read at the newest 1,000 rows
-- (about 20 days for a busy crop) and handed raw rows to the AI model. This function gives the
-- function the full picture in one call: one row per day and one row per month, computed in the
-- database (about 60 ms for a crop with 7,000 rows, measured read-only on 2026-12-06).
--
-- What it reads: public.market_prices only, rows with exactly this crop name and a rate above zero,
-- in the unit that crop is mostly quoted in (so per-quintal and per-piece rows are never averaged
-- together). It writes nothing.
--
-- Who may call it: service_role only (the edge function). No browser role can execute it.
-- Rollback: revoke execute from service_role; the function can stay in place unused.

create or replace function public.market_crop_price_profile(p_crop text)
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with u as (
    select unit
    from public.market_prices
    where crop_name = p_crop and modal_price > 0
    group by unit
    order by count(*) desc, unit
    limit 1
  ),
  r as (
    select price_date, market_location, modal_price, min_price, max_price, arrival
    from public.market_prices
    where crop_name = p_crop
      and modal_price > 0
      and unit is not distinct from (select unit from u)
  ),
  daily as (
    select price_date as d,
           round(avg(modal_price)) as avg,
           min(coalesce(min_price, modal_price)) as lo,
           max(coalesce(max_price, modal_price)) as hi,
           count(*) as n,
           count(distinct market_location) as markets,
           sum(arrival) as arrival
    from r
    group by price_date
  ),
  monthly as (
    select date_trunc('month', price_date)::date as m,
           round(percentile_cont(0.5) within group (order by modal_price)) as median,
           round(percentile_cont(0.25) within group (order by modal_price)) as q1,
           round(percentile_cont(0.75) within group (order by modal_price)) as q3,
           count(distinct price_date) as days,
           count(distinct market_location) as markets,
           count(*) as n,
           sum(arrival) as arrival
    from r
    group by 1
  )
  select jsonb_build_object(
    'crop', p_crop,
    'unit', (select unit from u),
    'rows', (select count(*) from r),
    'first_date', (select min(price_date) from r),
    'last_date', (select max(price_date) from r),
    'median', (select round(percentile_cont(0.5) within group (order by modal_price)) from r),
    'daily', coalesce((select jsonb_agg(to_jsonb(daily) order by d) from daily), '[]'::jsonb),
    'monthly', coalesce((select jsonb_agg(to_jsonb(monthly) order by m) from monthly), '[]'::jsonb)
  );
$$;

revoke all on function public.market_crop_price_profile(text) from public;
revoke all on function public.market_crop_price_profile(text) from anon;
revoke all on function public.market_crop_price_profile(text) from authenticated;
grant execute on function public.market_crop_price_profile(text) to service_role;

comment on function public.market_crop_price_profile(text) is
  'Read-only summary of one crop''s stored market prices (daily average with low/high, monthly median with quartiles, days, markets, arrivals) in the crop''s main unit. Called by the market-price-intelligence edge function with the service role.';
