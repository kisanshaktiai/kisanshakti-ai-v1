/**
 * Community data. Reads and taps go through community_* database functions, text goes through the community-moderate
 * edge function. Both know the farmer only by his session token, so no farmer or tenant id is sent from here.
 */
import { supabaseWithAuth } from '@/integrations/supabase/client';
import type {
  CommunityPost, CommunityReply, CommunityTopic, ContentKind, CropGroup, FarmerGroup, FeedFilter, PostKind, ReactionType, ReportReason,
} from '@/types/community';

export type CommunityErrorCode = 'blocked' | 'blocked_advice' | 'rate_limited' | 'failed';

export class CommunityError extends Error {
  constructor(public code: CommunityErrorCode) { super(code); }
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  // The generated types do not list these functions yet.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabaseWithAuth() as any).rpc(name, args);
  if (error) throw error;
  return data as T;
}

async function call<T>(body: Record<string, unknown>, fn = 'community-moderate'): Promise<T> {
  const { data, error } = await supabaseWithAuth().functions.invoke(fn, { body });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    throw new CommunityError(status === 429 ? 'rate_limited' : 'failed');
  }
  if (data?.blocked) throw new CommunityError(data.category === 'unsafe_advice' ? 'blocked_advice' : 'blocked');
  return data as T;
}

export const PAGE_SIZE = 15;

export const communityApi = {
  feed: (language: string, f: FeedFilter, before?: { at: string; id: string } | null) => rpc<CommunityPost[]>('community_feed', {
    p_lang: language, p_scope: f.scope, p_kind: f.kind ?? null, p_tag: f.tag ?? null, p_search: f.search ?? null,
    p_before: before?.at ?? null, p_before_id: before?.id ?? null, p_limit: PAGE_SIZE,
  }),
  topics: () => rpc<CommunityTopic[]>('community_topics'),
  comments: (postId: string, language: string) => rpc<CommunityReply[]>('community_comments', { p_post: postId, p_lang: language }),
  groups: (language: string) => rpc<{ crop: CropGroup[]; farmer: FarmerGroup[] }>('community_groups', { p_lang: language }),
  messages: (groupId: string, language: string) => rpc<CommunityReply[]>('community_group_messages', { p_group: groupId, p_lang: language }),

  react: (postId: string, type: ReactionType, on: boolean) => rpc<void>('community_react', { p_post: postId, p_type: type, p_on: on }),
  save: (postId: string, on: boolean) => rpc<void>('community_save', { p_post: postId, p_on: on }),
  remove: (what: ContentKind, id: string) => rpc<boolean>('community_remove', { p_what: what, p_id: id }),
  report: (what: ContentKind, id: string, reason: ReportReason) => rpc<void>('community_report', { p_what: what, p_id: id, p_reason: reason }),
  join: (groupId: string, on: boolean) => rpc<void>('community_join', { p_group: groupId, p_on: on }),

  publish: (p: { text: string; language: string; kind: PostKind; image?: string }) => call<{ id: string }>({ action: 'publish', ...p }),
  comment: (postId: string, text: string, language: string) => call<{ id: string }>({ action: 'comment', post_id: postId, text, language }),
  message: (groupId: string, text: string, language: string) => call<{ id: string }>({ action: 'message', group_id: groupId, text, language }),
  createGroup: (p: { name: string; description: string; language: string }) => call<{ id: string }>({ action: 'create_group', ...p }),
  translate: (items: { what: ContentKind; id: string }[], language: string) =>
    call<{ translations: Record<string, string> }>({ action: 'translate', items, language }),
  improve: (p: { text: string; image?: string; language: string }) =>
    call<{ caption: string; hashtags: string[] }>({ text: p.text, image_base64: p.image, language: p.language }, 'community-caption-suggest'),
};
