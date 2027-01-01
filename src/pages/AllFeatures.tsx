import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Bell, BookOpen, ChevronRight, CreditCard, Lock, Play, PlayCircle, Sparkles, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useFeatures } from '@/hooks/useFeatures';
import { useFarmServicesFlag } from '@/hooks/useFarmServicesFlag';
import { useYouTubeChannelReels } from '@/hooks/useYouTubeChannelReels';
import { FarmServicesHomeBlock } from '@/components/home/FarmServicesHomeBlock';
import '@/living/living.css';
import { WorkspaceSwitcher } from '@/components/identity/WorkspaceSwitcher';
import { youTubeThumb, getYouTubeId } from '@/lib/youtube';
import { featureLook, toneStyle } from '@/living/featureLook';
import type { Tone } from '@/living/featureLook';

type Group = 'farm' | 'field' | 'market' | 'account' | 'more';
const GROUP_ORDER: Group[] = ['farm', 'field', 'market', 'more', 'account'];

/** Which block a feature sits in, from its category in the feature registry (src/config/featureConfig.ts). */
const GROUP_OF_CATEGORY: Record<string, Group> = {
  'farm-management': 'farm', 'ai-tools': 'farm',
  tools: 'field',
  commerce: 'market', community: 'market', resources: 'market',
  account: 'account',
};

/** Screens that have a route but are not in the feature registry. */
const MORE: Array<{ path: string; icon: LucideIcon; labelKey: string; group: Group }> = [
  { path: '/app/account-book', icon: Wallet, labelKey: 'sale.account.title', group: 'market' },
  { path: '/app/videos', icon: PlayCircle, labelKey: 'living.all.videos', group: 'market' },
  { path: '/app/advisory', icon: BookOpen, labelKey: 'living.all.advisory', group: 'market' },
  { path: '/app/subscription', icon: CreditCard, labelKey: 'living.all.subscription', group: 'account' },
  { path: '/app/notifications/settings', icon: Bell, labelKey: 'living.all.notifications', group: 'account' },
];

interface Entry { key: string; icon: LucideIcon; tone: Tone; label: string; locked: boolean; go: () => void }

/**
 * "All": every farmer feature in one launcher, in blocks a farmer can scan: farm and work,
 * field information, market and learning, account. The list is the feature registry
 * (useFeatures: tenant switches and plan locks applied) plus the routed screens the registry
 * does not hold; nearby services and the farming videos keep their own blocks.
 */
export default function AllFeatures() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { features } = useFeatures();
  const farmServicesOn = useFarmServicesFlag();
  const { data: videos = [] } = useYouTubeChannelReels(8);

  const groups = new Map<Group, Entry[]>();
  const add = (group: Group, entry: Entry) => groups.set(group, [...(groups.get(group) ?? []), entry]);
  // The AI chat leads the page as its own card, so it is not repeated as a tile.
  const chat = features.find((f) => f.path === '/app/chat' && !f.comingSoon && f.enabled);
  [...features].filter((f) => !f.comingSoon && f.enabled && f !== chat).sort((a, b) => a.order - b.order).forEach((f) => {
    const look = featureLook(f.path, f.icon as LucideIcon);
    add(GROUP_OF_CATEGORY[f.category ?? ''] ?? 'more', {
      key: f.id, icon: look.icon, tone: look.tone, label: t(f.labelKey), locked: !!f.locked,
      go: () => navigate(f.locked ? '/app/subscription' : f.path),
    });
  });
  MORE.forEach((m) => {
    const look = featureLook(m.path, m.icon);
    add(m.group, { key: m.path, icon: look.icon, tone: look.tone, label: t(m.labelKey), locked: false, go: () => navigate(m.path) });
  });

  const clips = (videos as Array<{ id: string; title: string; video_url?: string; thumbnail_url?: string | null; total_views?: number; view_count?: number }>).slice(0, 3);

  return (
    <div className="flex flex-col gap-5" style={{ padding: '12px var(--lf-gut) 16px', fontSize: 'var(--lf-fs-body)' }}>
      <div className="lf-pagebar flex min-h-[var(--lf-tap)] items-center justify-between gap-3">
        <h1 className="lf-head min-w-0">{t('living.all.title')}</h1>
        <WorkspaceSwitcher variant="header" />
      </div>

      {chat && (
        <button type="button" className="lf-aihero" data-guide="features-ai"
          onClick={() => navigate(chat.locked ? '/app/subscription' : '/app/chat')}>
          <span className="lf-aihero-orb"><Sparkles size={26} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="lf-cap block font-bold text-primary">{t(chat.labelKey)}</span>
            <span className="lf-lab block text-foreground" style={{ overflowWrap: 'anywhere' }}>{t('living.all.aiHint')}</span>
          </span>
          <span className="lf-aihero-go" aria-hidden>{chat.locked ? <Lock size={18} /> : <ArrowRight size={20} className="rtl:rotate-180" />}</span>
          {chat.locked && <span className="sr-only">{t('living.all.locked')}</span>}
        </button>
      )}

      {GROUP_ORDER.filter((g) => g !== 'account' && groups.get(g)?.length).map((g, gi) => (
        <section key={g} aria-labelledby={`all-${g}`} data-guide={gi === 0 ? 'features' : undefined}>
          <h2 id={`all-${g}`} className="lf-gtitle">{t(`living.all.group.${g}`)}</h2>
          <div className="lf-ftiles">
            {groups.get(g)!.map((e) => (
              <button key={e.key} type="button" onClick={e.go} className="lf-ftile">
                <span className="lf-ico" style={toneStyle(e.locked ? 'muted' : e.tone)}>
                  <e.icon size={22} strokeWidth={1.9} aria-hidden />
                  {e.locked && <span className="lf-lockdot" aria-label={t('living.all.locked')}><Lock size={11} strokeWidth={2.6} aria-hidden /></span>}
                </span>
                <span className="lf-ftile-label">{e.label}</span>
              </button>
            ))}
          </div>
        </section>
      ))}

      {farmServicesOn && <FarmServicesHomeBlock />}

      {/* Farming videos: three covers that fit the width, then one button to the full list. */}
      {clips.length > 0 && (
        <section aria-labelledby="all-videos">
          <h2 id="all-videos" className="lf-gtitle">{t('living.all.videosTitle')}</h2>
          <div>
            <div className="lf-grid3">
              {clips.map((video) => {
                const ytId = video.video_url ? getYouTubeId(video.video_url) : null;
                const thumb = video.thumbnail_url || (ytId ? youTubeThumb(ytId, 'hq') : null);
                const views = video.total_views ?? video.view_count ?? 0;
                return (
                  <button key={video.id} type="button" onClick={() => navigate('/app/reels')} aria-label={video.title}
                    className="relative min-w-0 overflow-hidden rounded-[20px] bg-muted text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" style={{ aspectRatio: '9 / 16' }}>
                    {thumb && <img src={thumb} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />}
                    <span className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, hsl(var(--foreground) / 0) 35%, hsl(var(--foreground) / 0.82))' }} aria-hidden />
                    <span className="absolute end-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-background/90 text-foreground" aria-hidden>
                      <Play size={14} fill="currentColor" />
                    </span>
                    <span className="absolute inset-x-0 bottom-0 p-2 text-background">
                      <span className="lf-cap block font-semibold" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{video.title}</span>
                      {views > 0 && <span className="lf-cap block opacity-80">{t('living.all.views', { count: views })}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={() => navigate('/app/reels')}
              className="mt-2.5 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full border border-border bg-card lf-cap font-semibold text-foreground hover:bg-muted/60">
              <PlayCircle size={18} aria-hidden />{t('living.all.videosAll')}
            </button>
          </div>
        </section>
      )}

      {/* Account: rows, because these are settings and not daily tools. */}
      {groups.get('account')?.length ? (
        <section aria-labelledby="all-account" data-guide="account">
          <h2 id="all-account" className="lf-gtitle">{t('living.all.group.account')}</h2>
          <div className="divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-card">
            {groups.get('account')!.map((e) => (
              <button key={e.key} type="button" onClick={e.go}
                className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                <span className="lf-ico" style={{ ...toneStyle(e.tone), width: 40, height: 40, borderRadius: 13 }}><e.icon size={20} strokeWidth={1.9} aria-hidden /></span>
                <span className="min-w-0 flex-1 break-words lf-lab text-foreground">{e.label}</span>
                {e.locked && <Lock size={16} className="shrink-0 text-muted-foreground" aria-label={t('living.all.locked')} />}
                <ChevronRight size={20} className="shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden />
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
