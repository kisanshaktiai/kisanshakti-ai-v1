/** What the community_* database functions return (migration 20270102120000). */
export type PostKind = 'question' | 'experience' | 'practice';
export type ReactionType = 'helpful' | 'tried' | 'thanks';
export type FeedScope = 'all' | 'mine' | 'saved';
export type ContentKind = 'post' | 'comment' | 'group_message' | 'group';
export type ReportReason = 'spam' | 'misinformation' | 'abuse' | 'other';

export interface CommunityAuthor {
  id: string;
  name: string | null;
  verified: boolean;
  district: string | null;
  state: string | null;
}

/** Any text a farmer wrote: kept in his language, with the stored translation for the reader's language when there is one. */
export interface WrittenText {
  id: string;
  language: string | null;
  translation: string | null;
}

export interface CommunityPost extends WrittenText {
  created_at: string;
  content: string | null;
  kind: PostKind | null;
  images: string[];
  tags: string[];
  helpful: number;
  tried: number;
  thanks: number;
  comments: number;
  my_reactions: ReactionType[];
  saved: boolean;
  mine: boolean;
  author: CommunityAuthor | null;
}

/** A comment on a post, or a message in a group. */
export interface CommunityReply extends WrittenText {
  created_at: string;
  content: string;
  mine: boolean;
  author: CommunityAuthor | null;
}

export interface CropGroup { id: string; name: string; icon: string | null; crop_id: string | null; grown: boolean; recent: number }

export interface FarmerGroup extends WrittenText {
  name: string;
  description: string | null;
  members: number;
  member: boolean;
  recent: number;
}

export interface CommunityTopic { tag: string; posts: number }

export interface FeedFilter { scope: FeedScope; kind?: PostKind | null; tag?: string | null; search?: string | null }
