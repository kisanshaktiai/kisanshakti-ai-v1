import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCommunityFeed, useTranslations } from '@/hooks/useCommunity';
import type { FeedFilter } from '@/types/community';
import { ListSkeleton, LoadProblem, Nothing } from './ListStates';
import { PostCard } from './PostCard';

/** Posts for one filter, in the reader's language; older ones load as the farmer reaches the end. */
export function PostList({ filter, language, onTag }: { filter: FeedFilter; language: string; onTag: (tag: string) => void }) {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useCommunityFeed(language, filter);
  const posts = useMemo(() => {
    // A post made while the farmer reads can move one from page to page; it is shown once.
    const seen = new Set<string>();
    return (data?.pages ?? []).flat().filter((p) => !seen.has(p.id) && !!seen.add(p.id));
  }, [data]);
  const withText = useMemo(() => posts.filter((p) => p.content?.trim()), [posts]);
  const { translationOf, isTranslating } = useTranslations('post', withText, language);

  const end = useRef<HTMLDivElement>(null);
  const more = useCallback(() => { if (hasNextPage && !isFetchingNextPage) void fetchNextPage(); }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  useEffect(() => {
    if (!end.current || !hasNextPage) return;
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && more(), { rootMargin: '600px' });
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [more, hasNextPage]);

  if (isLoading) return <ListSkeleton />;
  if (isError && !posts.length) return <LoadProblem onRetry={() => void refetch()} />;
  if (!posts.length) {
    if (filter.search || filter.tag || filter.kind) return <Nothing title={t('social.search.no_results')} />;
    if (filter.scope === 'saved') return <Nothing title={t('social.empty.saved')} hint={t('social.hub.saved_hint')} />;
    return <Nothing title={t(filter.scope === 'mine' ? 'social.empty.my_posts' : 'social.empty.feed')} hint={t(filter.scope === 'mine' ? 'social.empty.my_posts_hint' : 'social.empty.feed_hint')} />;
  }
  return (
    <div className="space-y-3">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} language={language} translation={translationOf(p)} translating={isTranslating(p)} onTag={onTag} />
      ))}
      {hasNextPage && (
        <div ref={end} className="grid min-h-14 place-items-center">
          <button type="button" onClick={more} className="lf-pill border border-border bg-card text-foreground">
            {isFetchingNextPage && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{t('common.showMore')}
          </button>
        </div>
      )}
    </div>
  );
}
