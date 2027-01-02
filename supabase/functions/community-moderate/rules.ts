// Plain checks used by the community function. No network, so they can be tested alone.

/** The app's 14 languages, by the code stored with every text. */
export const LANGUAGES: Record<string, string> = {
  hi: "Hindi", en: "English", mr: "Marathi", pa: "Punjabi (Gurmukhi)", ta: "Tamil", te: "Telugu", kn: "Kannada",
  ml: "Malayalam", gu: "Gujarati", bn: "Bengali", or: "Odia", as: "Assamese", ur: "Urdu", sa: "Sanskrit",
};

export const KINDS = ["question", "experience", "practice"];
export const MAX_TEXT = 2000;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_ITEMS = 20;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Trimmed text without control characters or the invisible marks that can turn a line around. Joiners that Indic scripts need stay. */
export function cleanText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  // deno-lint-ignore no-control-regex
  return raw.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/\n{3,}/g, "\n\n").trim();
}

/** Hashtags in any script, lower case, at most ten. */
export function extractTags(text: string): string[] {
  const tags = [...text.matchAll(/#([\p{L}\p{M}\p{N}_\u200C\u200D]{2,40})/gu)].map((m) => m[1].toLowerCase());
  return [...new Set(tags)].slice(0, 10);
}

/** A base64 photo, accepted by what its bytes are, not by what the sender says. */
export function decodeImage(raw: unknown): { bytes: Uint8Array; mime: string; ext: string } | null {
  if (typeof raw !== "string" || raw.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4) return null;
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)); } catch { return null; }
  const at = (i: number, ...v: number[]) => v.every((b, k) => bytes[i + k] === b);
  if (at(0, 0xff, 0xd8, 0xff)) return { bytes, mime: "image/jpeg", ext: "jpg" };
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return { bytes, mime: "image/png", ext: "png" };
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { bytes, mime: "image/webp", ext: "webp" };
  return null;
}

export interface Verdict { allowed: boolean; severity: string; reason: string; category: string; language?: string }

export function parseVerdict(args: unknown): Verdict | null {
  if (typeof args !== "string") return null;
  try {
    const v = JSON.parse(args);
    if (typeof v?.allowed !== "boolean") return null;
    return {
      allowed: v.allowed, severity: String(v.severity ?? "none"), reason: String(v.reason ?? ""),
      category: String(v.category ?? "safe"), language: typeof v.language === "string" ? v.language : undefined,
    };
  } catch { return null; }
}

export type ContentKind = "post" | "comment" | "group_message" | "group";
export interface TranslateItem { what: ContentKind; id: string }

export function parseTranslateItems(raw: unknown): TranslateItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i): i is TranslateItem => ["post", "comment", "group_message", "group"].includes(i?.what) && UUID_RE.test(i?.id))
    .slice(0, MAX_ITEMS).map(({ what, id }) => ({ what, id }));
}
