import { useState } from 'react';
import { Loader2, Plus, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { CropImage } from '@/components/crops/CropImage';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useGroups, useRefreshCommunity, useTranslations } from '@/hooks/useCommunity';
import { CommunityError, communityApi } from '@/services/communityApi';
import { GroupChat, type OpenGroup } from './GroupChat';
import { ListSkeleton, LoadProblem, Nothing } from './ListStates';
import { MicButton } from './MicButton';

export function GroupsTab({ language, search }: { language: string; search: string }) {
  const { t } = useTranslation();
  const refresh = useRefreshCommunity();
  const { data, isLoading, isError, refetch } = useGroups(language);
  const { translationOf } = useTranslations('group', data?.farmer, language);
  const [open, setOpen] = useState<OpenGroup | null>(null);
  const [making, setMaking] = useState(false);
  const [joining, setJoining] = useState<string | null>(null);

  if (isLoading) return <ListSkeleton small />;
  if (isError || !data) return <LoadProblem onRetry={() => void refetch()} />;

  const find = search.trim().toLowerCase();
  const match = (...names: (string | null)[]) => !find || names.some((n) => n?.toLowerCase().includes(find));
  const crops = data.crop.filter((g) => match(g.name));
  const groups = data.farmer.filter((g) => match(g.name, translationOf(g)));

  const join = async (id: string, on: boolean) => {
    setJoining(id);
    try { await communityApi.join(id, on); await refetch(); } catch { toast.error(t('social.hub.problem.failed')); } finally { setJoining(null); }
  };
  const newLine = (n: number) => (n > 0 ? t('social.hub.new_week', { count: n }) : null);

  return (
    <div className="space-y-6">
      {crops.length > 0 && (
        <section>
          <h2 className="lf-lab mb-2.5 text-foreground">{t('social.groups.crop_groups')}</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {crops.map((g) => (
              <button key={g.id} type="button" onClick={() => setOpen({ id: g.id, name: g.name, cropId: g.crop_id, icon: g.icon, canLeave: false })}
                className="flex min-h-[4.25rem] min-w-0 items-center gap-2.5 rounded-[var(--lf-r)] border border-border bg-card p-2 text-start active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <CropImage cropId={g.crop_id} cropName="" fallbackIcon={g.icon} size={50} thumbOnly />
                <span className="min-w-0">
                  <span className="lf-lab line-clamp-2 text-foreground [overflow-wrap:anywhere]" style={{ lineHeight: 1.3 }}>{g.name}</span>
                  {(g.grown || g.recent > 0) && (
                    <span className="lf-cap block truncate text-primary" style={{ lineHeight: 1.35 }}>{newLine(g.recent) ?? t('social.hub.your_crop')}</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h2 className="lf-lab text-foreground">{t('social.groups.community_groups')}</h2>
          <button type="button" onClick={() => setMaking(true)} className="lf-pill shrink-0 bg-primary/10 text-primary" style={{ minHeight: 44 }}><Plus className="h-4 w-4" aria-hidden />{t('social.groups.create_title')}</button>
        </div>
        {groups.length === 0 ? <Nothing title={t('social.groups.no_groups')} hint={t('social.groups.be_first')} /> : (
          <ul className="space-y-2">
            {groups.map((g) => {
              const name = translationOf(g) ?? g.name;
              return (
                <li key={g.id} className="flex items-center gap-2 rounded-[var(--lf-r)] border border-border bg-card p-2.5">
                  <button type="button" disabled={!g.member} onClick={() => setOpen({ id: g.id, name, cropId: null, icon: null, canLeave: true })} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-start">
                    <span className="lf-ico shrink-0"><Users className="h-5 w-5" aria-hidden /></span>
                    <span className="min-w-0">
                      <span className="lf-lab block truncate text-foreground">{name}</span>
                      <span className="lf-cap block truncate text-muted-foreground">{[`${g.members} ${t('social.groups.members')}`, g.member ? newLine(g.recent) : null].filter(Boolean).join(' · ')}</span>
                    </span>
                  </button>
                  {!g.member && (
                    <button type="button" onClick={() => void join(g.id, true)} disabled={joining !== null} className="lf-lab inline-flex min-h-11 shrink-0 items-center rounded-full bg-primary px-4 text-primary-foreground disabled:opacity-60">
                      {joining === g.id ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : t('social.groups.join')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {open && <GroupChat group={open} language={language} onClose={() => { setOpen(null); void refetch(); }}
        onLeave={() => { const id = open.id; setOpen(null); void join(id, false); }} />}
      {making && <NewGroup language={language} onClose={() => setMaking(false)} onMade={() => { setMaking(false); void refresh('groups'); }} />}
    </div>
  );
}

function NewGroup({ language, onClose, onMade }: { language: string; onClose: () => void; onMade: () => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const field = 'w-full rounded-2xl border border-border bg-card px-4 text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none';
  const size = { fontSize: 'max(16px, var(--lf-fs-body))' };
  const make = async () => {
    setBusy(true);
    setProblem(null);
    try { await communityApi.createGroup({ name: name.trim(), description: description.trim(), language }); onMade(); }
    catch (e) { setProblem(t(`social.hub.problem.${e instanceof CommunityError ? e.code : 'failed'}`)); setBusy(false); }
  };
  return (
    <Sheet open onOpenChange={(v) => !v && !busy && onClose()}>
      <SheetContent side="bottom" className="space-y-4">
        <SheetHeader className="text-start"><SheetTitle className="lf-head">{t('social.groups.create_title')}</SheetTitle></SheetHeader>
        <div>
          <label htmlFor="group-name" className="lf-lab mb-1.5 block text-foreground">{t('social.groups.name_label')}</label>
          <div className="flex gap-2">
            <input id="group-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={t('social.groups.name_placeholder')} className={`${field} h-12 min-w-0`} style={size} />
            <MicButton language={language} onText={(heard) => setName(heard.slice(0, 60))} />
          </div>
        </div>
        <div>
          <label htmlFor="group-about" className="lf-lab mb-1.5 block text-foreground">{t('social.groups.description_label')}</label>
          <textarea id="group-about" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} rows={2} placeholder={t('social.groups.description_placeholder')} className={`${field} resize-none py-3`} style={size} />
        </div>
        {problem && <p role="alert" className="lf-cap text-destructive">{problem}</p>}
        <button type="button" onClick={() => void make()} disabled={!name.trim() || busy} className="flex min-h-[var(--lf-tap)] w-full items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground disabled:opacity-50">
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}{t('social.groups.create_btn')}
        </button>
      </SheetContent>
    </Sheet>
  );
}
