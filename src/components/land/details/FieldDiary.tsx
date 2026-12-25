import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Camera, Check, MapPin, Satellite, Sprout, Wheat, type LucideIcon } from 'lucide-react';
import { formatSkyDay } from '@/hooks/useFieldSky';
import type { buildDiary, DiaryItem } from '@/lib/fieldYear';
import { taskIcon } from './taskIcon';

/** past entries shown before "see older" */
const SHOWN = 5;

/** The field's own story, newest on top: harvest and next work ahead (grey), today, and what has happened. It fills itself. */
export function FieldDiary({ diary, landId, words }: {
  diary: ReturnType<typeof buildDiary>; landId: string;
  /** the words of each entry, from the page (crop names, stage, the satellite's verdict) */
  words: (item: DiaryItem) => { title: string; sub?: string | null };
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [all, setAll] = useState(false);
  const past = all ? diary.past : diary.past.slice(0, SHOWN);
  const items = [...diary.ahead, diary.now, ...past];
  const thisYear = diary.now.date.slice(0, 4);

  const look = (i: DiaryItem): { icon: LucideIcon; tone: string; line: string } => {
    const crop = 'bg-primary', before = 'bg-[hsl(var(--tertiary,var(--secondary)))]';
    switch (i.kind) {
      case 'harvest_due': return { icon: Wheat, tone: 'bg-muted-foreground/70 text-card', line: 'bg-border' };
      case 'task_next': return { icon: taskIcon(i.taskType), tone: 'bg-muted-foreground/70 text-card', line: 'bg-border' };
      case 'now': return { icon: Sprout, tone: 'bg-primary text-primary-foreground ring-4 ring-accent', line: crop };
      case 'task_done': return { icon: Check, tone: 'bg-success text-success-foreground', line: crop };
      case 'photo': return { icon: Camera, tone: 'bg-info text-info-foreground', line: crop };
      case 'satellite': return { icon: Satellite, tone: 'bg-info text-info-foreground', line: crop };
      case 'sown': case 'transplanted': return { icon: Sprout, tone: 'bg-primary text-primary-foreground', line: i.kind === 'sown' ? 'bg-border' : crop };
      case 'harvested': return { icon: Wheat, tone: 'bg-[hsl(var(--tertiary,var(--secondary)))] text-card', line: before };
      default: return { icon: MapPin, tone: 'bg-muted-foreground/70 text-card', line: 'bg-border' };
    }
  };
  const open = (i: DiaryItem) => (i.kind === 'satellite' ? () => navigate(`/app/lands/${landId}/ndvi`) : undefined);

  return (
    <section data-guide="land-diary" className="px-1">
      <h2 className="lf-head text-foreground">{t('lands.page.diary.title')}</h2>
      <ol className="mt-3">
        {items.map((i, n) => {
          const { icon: Icon, tone, line } = look(i);
          const w = words(i);
          const go = open(i);
          const now = i.kind === 'now';
          const date = now ? t('sky.tab.today') : formatSkyDay(i.date, i18n.language, 'long') + (i.date.slice(0, 4) !== thisYear ? ` ${i.date.slice(0, 4)}` : '');
          const body = <><span className="block lf-cap font-semibold text-muted-foreground">{date}</span><span className={`block text-foreground ${now ? 'lf-head' : 'lf-lab font-bold'}`} style={{ overflowWrap: 'anywhere' }}>{w.title}</span>{w.sub && <span className="block lf-cap text-muted-foreground">{w.sub}</span>}</>;
          return (
            <li key={i.key} className="relative flex gap-3 pb-5 last:pb-0">
              {n < items.length - 1 && <span aria-hidden className={`absolute bottom-0 start-[20px] top-6 w-1 ${line}`} />}
              <span className={`relative z-[1] grid h-11 w-11 shrink-0 place-items-center rounded-full ${tone}`}><Icon size={21} aria-hidden /></span>
              {go ? <button type="button" onClick={go} className="min-w-0 flex-1 text-start">{body}</button> : <span className="min-w-0 flex-1">{body}</span>}
            </li>
          );
        })}
      </ol>
      {diary.past.length > SHOWN && <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="mt-3 w-full rounded-full bg-primary/10 lf-lab font-bold text-primary" style={{ minHeight: 'var(--lf-tap)' }}>{t(all ? 'common.showLess' : 'lands.page.diary.older')}</button>}
    </section>
  );
}
