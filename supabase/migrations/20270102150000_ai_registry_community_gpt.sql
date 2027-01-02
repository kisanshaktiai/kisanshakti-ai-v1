-- AI registry: Community and translation leave the Lovable gateway and GPT-4o mini.
--
-- Why (checked 2027-01-02):
--   * community.moderate and community.caption have one model, on the Lovable gateway, and no second model;
--   * farmer.translate (Community, alert text, shop text) has one model, gpt-4o-mini, which OpenAI shuts down on
--     2027-01-14 (developers.openai.com/api/docs/deprecations). After that day every translation would fail;
--   * openai:gpt-5.6-luna is recorded as text only, but it accepts images
--     (developers.openai.com/api/docs/models/gpt-5.6-luna), so the registry refuses it for any photo job.
--
-- After: GPT-5.6 Luna first, Gemini 3.5 Flash-Lite second, for the three jobs. Both are already in the catalog, have
-- keys, and answer the AI chat every day. No other job changes. No row is deleted; the audit log records each change.
-- Can be run again. To go back: set step 1 to the old model on the AI Control screen.

update public.ai_model_catalog
set input_modalities = array['text', 'image'],
    change_reason = 'Image input confirmed in OpenAI model page (2027-01-02); needed for Community photos'
where model_key = 'openai:gpt-5.6-luna' and not ('image' = any (input_modalities));

-- A Community post may carry a photo, so its moderation needs a model that can see.
update public.ai_task_route
set required_modalities = array['text', 'image'], feature_key = 'community',
    change_reason = 'Community rebuild 2027-01-02: GPT-5.6 Luna then Gemini, photo check added'
where task_key = 'community.moderate';

update public.ai_task_route
set change_reason = 'Community rebuild 2027-01-02: GPT-5.6 Luna then Gemini'
where task_key = 'community.caption';

-- Little reasoning and room for a full-length post: reasoning tokens count in the same limit.
update public.ai_task_route
set params = params || '{"reasoning_effort": "low", "max_output_tokens": 6000}'::jsonb,
    change_reason = 'gpt-4o-mini shuts down 2027-01-14: GPT-5.6 Luna then Gemini'
where task_key = 'farmer.translate';

insert into public.ai_task_route_step (task_key, step_no, model_key)
select t.task_key, s.step_no, s.model_key
from (values ('community.moderate'), ('community.caption'), ('farmer.translate')) t(task_key)
cross join (values (1, 'openai:gpt-5.6-luna'), (2, 'gemini:gemini-3.5-flash-lite')) s(step_no, model_key)
on conflict (task_key, step_no) do update set model_key = excluded.model_key;
