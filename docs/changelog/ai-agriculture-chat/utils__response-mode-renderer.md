# Change log — `supabase/functions/ai-agriculture-chat/utils/response-mode-renderer.ts`

## Moved 2026-12-28 — older in-code dated notes

In-code note that stood above `import { farmerSafeActionText, isDifferentialText, oneLine } from './farmer-text-filter.ts';`:

```text
// FIX A (2026-08-16): brain-only text filter.
```

In-code note that stood above `return parts.length > 0 ? parts.join('\n') : MODE_TEMPLATES.TREATMENT;`:

```text
  // FIX A (2026-08-16): knowledge_text is internal scientific text — never rendered.
```
