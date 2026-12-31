-- Takes 20261231150000 out of use without deleting anything: the credit book is switched off and "other work"
-- is no longer offered. Tables, functions and what people wrote stay. Run the migration again to bring it back,
-- after setting "enabled" to true.
UPDATE public.system_config SET config_value = config_value || '{"enabled": false}'::jsonb, updated_at = now() WHERE config_key = 'provider_credit_policy';
UPDATE public.service_categories SET is_active = false, updated_at = now() WHERE is_other;
