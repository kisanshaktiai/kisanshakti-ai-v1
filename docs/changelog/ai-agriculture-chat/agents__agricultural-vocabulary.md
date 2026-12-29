# Archived comments - `supabase/functions/ai-agriculture-chat/agents/agricultural-vocabulary.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 165, above: `mr: ['मर', 'विल्ट', 'झाड मरणे', 'पान कोमेजणे'],`

```text
      // CRITICAL FIX: Removed 'सुरळी' as it conflicts with SHOOT_BORER detection
      // 'सुरळी' alone typically means dead heart in sugarcane, not wilt
```
