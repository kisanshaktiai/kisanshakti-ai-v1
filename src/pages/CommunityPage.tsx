import { useCallback, useEffect, useState } from 'react';
import { ArrowUp, Check, Languages, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComposerSheet } from '@/components/community/ComposerSheet';
import { KINDS, ownName, READ_LANGUAGES } from '@/components/community/communityLook';
import { GroupsTab } from '@/components/community/GroupsTab';
import { PostList } from '@/components/community/PostList';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useCommunityPing, useCommunityTopics, useRefreshCommunity, useSettled } from '@/hooks/useCommunity';
import { cn } from '@/lib/utils';
import { BackButton } from '@/living/BackButton';
import '@/living/living.css';
import { useLanguageStore } from '@/stores/languageStore';
import type { PostKind } from '@/types/community';

type Tab = 'feed' | 'groups' | 'mine';
const TABS: { id: Tab; label: string }[] = [
  { id: 'feed', label: 'social.tabs.feed' }, { id: 'groups', label: 'social.tabs.groups' }, { id: 'mine', label: 'social.hub.mine' },
];

/** Farmers of every state and every tenant, each writing in his own language and reading in his own. */
const CommunityPage = () => {
  const { t } = useTranslation();
  const appLanguage = useLanguageStore((s) => s.currentLanguage);
  const [language, setLanguage] = useState(appLanguage);
  useEffect(() => setLanguage(appLanguage), [appLanguage]);

  const [tab, setTab] = useState<Tab>('feed');
  const [kind, setKind] = useState<PostKind | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [mineScope, setMineScope] = useState<'mine' | 'saved'>('mine');
  const [searching, setSearching] = useState(false);
  const [typed, setTyped] = useState('');
  const search = useSettled(typed.trim());
  const [composing, setComposing] = useState<PostKind | null>(null);
  const [choosing, setChoosing] = useState(false);

  const refresh = useRefreshCommunity();
  const topics = useCommunityTopics().data ?? [];
  const [news, setNews] = useState(false);
  useCommunityPing('community:feed', useCallback(() => setNews(true), []));
  const toTop = () => document.querySelector('main')?.scrollTo({ top: 0 });
  const showNews = () => { setNews(false); void refresh('feed'); toTop(); };

  const openTag = useCallback((next: string) => { setTab('feed'); setKind(null); setTag(next); document.querySelector('main')?.scrollTo({ top: 0 }); }, []);
  const closeSearch = () => { setSearching(false); setTyped(''); };

  const chip = (on: boolean) => cn('lf-cap inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    on ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-foreground');

  return (
    <div className="min-h-full bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background">
        <div className="lf-pagebar mx-auto flex max-w-2xl items-center gap-3 px-3 py-2">
          <BackButton fallback="/app" />
          <h1 className="lf-head truncate text-foreground">{t('social.header.title')}</h1>
        </div>
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-3">
          {searching ? (
            <div className="mb-2 flex h-12 flex-1 items-center rounded-full border border-border bg-card ps-4 focus-within:border-primary">
              <Search className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              <input autoFocus type="search" enterKeyHint="search" value={typed} onChange={(e) => setTyped(e.target.value)}
                placeholder={t(tab === 'groups' ? 'social.groups.search' : 'social.header.search_placeholder')}
                aria-label={t('common.search')}
                className="h-full min-w-0 flex-1 bg-transparent px-3 text-foreground placeholder:text-muted-foreground focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden" style={{ fontSize: 'max(16px, var(--lf-fs-body))' }} />
              <button type="button" onClick={closeSearch} aria-label={t('common.close')} className="grid h-12 w-12 shrink-0 place-items-center"><X className="h-5 w-5" aria-hidden /></button>
            </div>
          ) : (
            <>
              <div role="tablist" className="flex min-w-0 flex-1">
                {TABS.map(({ id, label }) => (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); toTop(); }}
                    className={cn('lf-lab min-h-12 min-w-0 flex-1 truncate border-b-[3px] px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      tab === id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground')}>
                    {t(label)}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setSearching(true)} aria-label={t('common.search')} className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground active:bg-muted"><Search className="h-5 w-5" aria-hidden /></button>
            </>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-3 pb-6 pt-3">
        {tab !== 'groups' && !searching && (
          <div className="rounded-[var(--lf-r)] border border-border bg-card p-3">
            <button type="button" onClick={() => setComposing(kind ?? 'question')} className="block w-full text-start">
              <span className="lf-head block text-foreground" style={{ lineHeight: 1.3 }}>{t('social.hub.compose')}</span>
              <span className="lf-cap block text-muted-foreground">{t('social.hub.any_language')}</span>
            </button>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {KINDS.map(({ key, icon: Icon, tone }) => (
                <button key={key} type="button" onClick={() => setComposing(key)}
                  className="flex min-h-[4.25rem] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-center active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  style={{ background: `hsl(var(${tone}) / 0.1)` }}>
                  <Icon className="h-5 w-5" style={{ color: `hsl(var(${tone}))` }} aria-hidden />
                  <span className="lf-cap font-semibold text-foreground" style={{ lineHeight: 1.25 }}>{t(`social.hub.ask.${key}`)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="scrollbar-hide -mx-3 flex gap-2 overflow-x-auto px-3 py-3">
          <button type="button" onClick={() => setChoosing(true)} className={chip(false)} aria-label={`${t('social.hub.read_in')}: ${ownName(language)}`}>
            <Languages className="h-4 w-4 text-primary" aria-hidden /><span lang={language}>{ownName(language)}</span>
          </button>
          {tab === 'feed' && (
            <>
              {tag && <button type="button" onClick={() => setTag(null)} className={chip(true)}>#{tag}<X className="h-4 w-4" aria-hidden /></button>}
              {KINDS.map(({ key }) => (
                <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(kind === key ? null : key)} className={chip(kind === key)}>{t(`social.hub.kinds.${key}`)}</button>
              ))}
              {topics.filter((x) => x.tag !== tag).map((x) => (
                <button key={x.tag} type="button" onClick={() => setTag(x.tag)} className={chip(false)}>#{x.tag}<span className="tabular-nums text-muted-foreground">{x.posts}</span></button>
              ))}
            </>
          )}
          {tab === 'mine' && (['mine', 'saved'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={mineScope === s} onClick={() => setMineScope(s)} className={chip(mineScope === s)}>{t(s === 'mine' ? 'social.tabs.my_posts' : 'social.tabs.saved')}</button>
          ))}
        </div>

        {tab === 'feed' && news && (
          <div className="sticky top-[7.5rem] z-30 flex h-0 justify-center">
            <button type="button" onClick={showNews} className="lf-pill h-11 bg-foreground text-background"><ArrowUp className="h-4 w-4" aria-hidden />{t('social.feed.new_posts')}</button>
          </div>
        )}

        {tab === 'feed' && <PostList filter={{ scope: 'all', kind, tag, search: search || null }} language={language} onTag={openTag} />}
        {tab === 'groups' && <GroupsTab language={language} search={search} />}
        {tab === 'mine' && <PostList filter={{ scope: mineScope, search: search || null }} language={language} onTag={openTag} />}
      </div>

      {composing && <ComposerSheet startWith={composing} language={language} onClose={() => setComposing(null)} onPosted={() => { setComposing(null); setNews(false); toTop(); }} />}

      <Sheet open={choosing} onOpenChange={setChoosing}>
        <SheetContent side="bottom">
          <SheetHeader className="text-start"><SheetTitle className="lf-head">{t('social.hub.read_in')}</SheetTitle></SheetHeader>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {READ_LANGUAGES.map((code) => (
              <button key={code} type="button" lang={code} aria-pressed={language === code} onClick={() => { setLanguage(code); setChoosing(false); }}
                className={cn('lf-lab flex min-h-12 items-center justify-between rounded-2xl border px-4', language === code ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card text-foreground')}>
                {ownName(code)}{language === code && <Check className="h-5 w-5" aria-hidden />}
              </button>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default CommunityPage;
