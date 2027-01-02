import { Heart, HelpCircle, Lightbulb, Sprout, ThumbsUp, NotebookPen, type LucideIcon } from 'lucide-react';
import { TTS_LANGUAGES } from '@/services/tts/ttsLanguages';
import type { PostKind, ReactionType } from '@/types/community';

/** What a farmer comes to do here. `tone` is a theme token, as in living/featureLook.ts. */
export const KINDS: { key: PostKind; icon: LucideIcon; tone: string }[] = [
  { key: 'question', icon: HelpCircle, tone: '--info' },
  { key: 'experience', icon: NotebookPen, tone: '--warning' },
  { key: 'practice', icon: Lightbulb, tone: '--success' },
];

export const REACTIONS: { key: ReactionType; icon: LucideIcon }[] = [
  { key: 'helpful', icon: ThumbsUp },
  { key: 'tried', icon: Sprout },
  { key: 'thanks', icon: Heart },
];

/** The languages a post can be read in (the codes the community function translates to). */
export const READ_LANGUAGES = ['hi', 'mr', 'en', 'pa', 'gu', 'bn', 'ta', 'te', 'kn', 'ml', 'or', 'as', 'ur', 'sa'];

/** A language by its own name, in its own script. */
export const ownName = (code: string | null | undefined): string => (code && TTS_LANGUAGES[code]?.nativeName) || '';

/** The writing direction of a text, by its language. */
export const dirOf = (code: string | null | undefined): 'rtl' | 'ltr' => (code && TTS_LANGUAGES[code]?.script === 'arab' ? 'rtl' : 'ltr');
