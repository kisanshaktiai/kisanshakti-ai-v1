# Archived comments - `supabase/functions/ai-agriculture-chat/decision/emergency-gate.ts`

## Comments moved on 2026-12-29 to keep the function under the deploy size limit; no code changed

### Line 1, above: `import { getConfigRaw } from '../utils/db-ssot/system-config-cache.ts';`

```text
/**
 * CHANGE LOG (newest first)
 * 2026-12-27 UTC — New. Poisoning check that runs before every other step of a turn.
 *
 * The words and the rules that combine them are one system_config row (`emergency_first_aid_gate`); the first-aid text
 * is `emergency_first_aid_text_<lang>`. Nothing is worded in code. The check compares whole words, so a word that only
 * contains another word (Marathi "about" contains "poison") is not a match. An entry that ends in * matches the start
 * of a word; an entry of several words must stand in the message in that order, side by side.
 *
 * Row shape: { "enabled": true, "groups": { "<name>": ["word", "stem*", "two words"] }, "rules": [["<name>", "<name>"], ["<name>"]] }
 * One rule is met when every group it names has a match.
 */
```
