-- Switches the sale and the account off. Nothing is dropped: orders, ratings and account lines stay and come back when it is switched on again.
UPDATE public.system_config SET config_value = config_value || '{"enabled": false}'::jsonb, updated_at = now()
 WHERE config_key IN ('produce_market_policy', 'farm_account_policy');
