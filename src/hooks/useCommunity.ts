import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthStore } from '@/stores/authStore';
import { communityApi, PAGE_SIZE } from '@/services/communityApi';
import type { CommunityPost, ContentKind, FeedFilter, ReactionType, WrittenText } from '@/types/community';

// Every key starts with the farmer, so a switch of user never shows the last one's saved or own posts.
const useMe = () => useAuthStore((s) => s.user?.id ?? null);

export function useCommunityFeed(language: string, filter: FeedFilter) {
  const me = useMe();
  return useInfiniteQuery({
    queryKey: ['community', me, 'feed', language, filter],
    queryFn: ({ pageParam }) => communityApi.feed(language, filter, pageParam),
    initialPageParam: null as { at: string; id: string } | null,
    getNextPageParam: (last) => {
      const end = last[last.length - 1];
      return last.length === PAGE_SIZE && end ? { at: end.created_at, id: end.id } : undefined;
    },
    enabled: !!me,
    staleTime: 60_000,
  });
}

export function useCommunityTopics() {
  const me = useMe();
  return useQuery({ queryKey: ['community', me, 'topics'], queryFn: communityApi.topics, enabled: !!me, staleTime: 10 * 60_000 });
}

export function useComments(postId: string, language: string, open: boolean) {
  const me = useMe();
  return useQuery({
    queryKey: ['community', me, 'comments', postId, language],
    queryFn: () => communityApi.comments(postId, language), enabled: !!me && open,
  });
}

export function useGroups(language: string) {
  const me = useMe();
  return useQuery({ queryKey: ['community', me, 'groups', language], queryFn: () => communityApi.groups(language), enabled: !!me, staleTime: 60_000 });
}

export function useGroupMessages(groupId: string, language: string) {
  const me = useMe();
  const query = useQuery({
    queryKey: ['community', me, 'messages', groupId, language],
    queryFn: () => communityApi.messages(groupId, language), enabled: !!me,
    refetchInterval: 20_000, // when the live ping does not arrive (weak network)
  });
  const { refetch } = query;
  useCommunityPing(`community:group:${groupId}`, useCallback(() => { void refetch(); }, [refetch]));
  return query;
}

/** The server's "something new" ping. It carries no content; the screen reads the news with the farmer's own session. */
export function useCommunityPing(topic: string, onPing: () => void) {
  const latest = useRef(onPing);
  latest.current = onPing;
  useEffect(() => {
    let last = 0;
    let timer: number | undefined;
    const ping = () => {
      // At most one read in two seconds, however many pings come.
      window.clearTimeout(timer);
      const wait = Math.max(0, 2000 - (Date.now() - last));
      timer = window.setTimeout(() => { last = Date.now(); latest.current(); }, wait);
    };
    const channel = supabase.channel(topic).on('broadcast', { event: '*' }, ping).subscribe();
    return () => { window.clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [topic]);
}

/** Changes one post in every loaded list. */
function usePatchPost() {
  const qc = useQueryClient();
  const me = useMe();
  return useCallback((id: string, patch: (p: CommunityPost) => CommunityPost | null) => {
    qc.setQueriesData<InfiniteData<CommunityPost[]>>({ queryKey: ['community', me, 'feed'] }, (old) => old && {
      ...old,
      pages: old.pages.map((page) => page.flatMap((p) => (p.id === id ? patch(p) ?? [] : p))),
    });
  }, [qc, me]);
}

const withReaction = (p: CommunityPost, type: ReactionType, on: boolean): CommunityPost =>
  p.my_reactions.includes(type) === on ? p : {
    ...p,
    [type]: Math.max(0, p[type] + (on ? 1 : -1)),
    my_reactions: on ? [...p.my_reactions, type] : p.my_reactions.filter((r) => r !== type),
  };

/** Taps show at once and are taken back if the server refuses. */
export function usePostActions() {
  const qc = useQueryClient();
  const me = useMe();
  const patch = usePatchPost();
  const react = useMutation({
    mutationFn: (v: { id: string; type: ReactionType; on: boolean }) => communityApi.react(v.id, v.type, v.on),
    onMutate: (v) => patch(v.id, (p) => withReaction(p, v.type, v.on)),
    onError: (_e, v) => patch(v.id, (p) => withReaction(p, v.type, !v.on)),
  });
  const save = useMutation({
    mutationFn: (v: { id: string; on: boolean }) => communityApi.save(v.id, v.on),
    onMutate: (v) => patch(v.id, (p) => ({ ...p, saved: v.on })),
    onError: (_e, v) => patch(v.id, (p) => ({ ...p, saved: !v.on })),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['community', me, 'feed'], predicate: (q) => (q.queryKey[4] as FeedFilter)?.scope === 'saved', refetchType: 'none' }); },
  });
  return { react, save, patch };
}

/** All community lists are read again (after a post, a reply, a removal, a report, a group change). */
export function useRefreshCommunity() {
  const qc = useQueryClient();
  const me = useMe();
  return useCallback((part?: 'feed' | 'comments' | 'groups' | 'messages' | 'topics') =>
    qc.invalidateQueries({ queryKey: part ? ['community', me, part] : ['community', me] }), [qc, me]);
}

// Translations fetched in this visit. The server keeps them too, so the next visit gets them with the list.
const fetched = new Map<string, string>();
const BATCH = 10;

/**
 * The reader's language for a list of texts. Uses the translation that came with each text and asks the server for the
 * missing ones, a few at a time. `textOf` gives null while one is on its way and the original if it cannot be made.
 */
export function useTranslations(what: ContentKind, items: WrittenText[] | undefined, language: string) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const asked = useRef(new Set<string>());
  const waiting = useRef(new Set<string>());
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const key = (id: string) => `${language}:${id}`;

  const missing = useMemo(
    () => (items ?? []).filter((i) => i.language !== language && !i.translation && !fetched.has(`${language}:${i.id}`) && !asked.current.has(`${language}:${i.id}`)).map((i) => i.id),
    [items, language],
  );

  useEffect(() => {
    if (!missing.length) return;
    for (const id of missing) { asked.current.add(`${language}:${id}`); waiting.current.add(`${language}:${id}`); }
    redraw();
    void (async () => {
      for (let i = 0; i < missing.length; i += BATCH) {
        const ids = missing.slice(i, i + BATCH);
        try {
          const { translations } = await communityApi.translate(ids.map((id) => ({ what, id })), language);
          for (const [id, text] of Object.entries(translations)) fetched.set(`${language}:${id}`, text);
        } catch { /* the original text is shown */ }
        for (const id of ids) waiting.current.delete(`${language}:${id}`);
        if (mounted.current) redraw();
      }
    })();
  }, [missing, language, what]);

  return {
    translationOf: (i: WrittenText): string | null => (i.language === language ? null : i.translation ?? fetched.get(key(i.id)) ?? null),
    isTranslating: (i: WrittenText): boolean => waiting.current.has(key(i.id)),
  };
}

/** A value that follows `value` after the farmer stops typing. */
export function useSettled<T>(value: T, ms = 350): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const t = window.setTimeout(() => setSettled(value), ms); return () => window.clearTimeout(t); }, [value, ms]);
  return settled;
}
