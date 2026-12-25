import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import type { FieldSky } from '@/hooks/useFieldSky';
import { SidesDrawing } from '@/components/land/sky/SkyCards';
import { skyVerdict, waterVerdict, type SkyVerdict } from '@/components/land/sky/skyVerdict';
import { loadSoilState, resolveSoilSources } from '@/services/soil/soilReport';
import { bestReadings } from '@/lib/soilBestReadings';

/** how full the soil is drawn for each water answer; an answer that is not there draws no water */
const LEVEL: Record<ReturnType<typeof waterVerdict>, number | null> = { dry: 0.2, dry_both: 0.12, leaves_drier: null, ok: 0.68, standing: 0.94, not_worked_out: null };

/** what the four parts may say beside each verdict, so the drawing never shows ticks next to "less green" or "no crop" */
const PARTS: Partial<Record<SkyVerdict, 'sides' | 'whole'>> = { ok: 'sides', above: 'sides', corner: 'sides', below: 'whole', behind: 'whole', slower: 'whole' };

/** Water, soil and the satellite in three small drawings. Each opens the page that holds the detail. */
export function FieldTiles({ sky, landId }: { sky: FieldSky; landId: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const session = useAuthStore((s) => s.session);
  // same read and same key as the land page (पाहणी), so it is loaded once
  const soil = useQuery({
    queryKey: ['land-soil-summary', landId, session?.farmerId, session?.tenantId],
    enabled: !!session?.farmerId && !!session?.tenantId,
    queryFn: () => loadSoilState(landId, session!.farmerId!, session!.tenantId!),
    retry: 1, staleTime: 60_000,
  });
  const r = bestReadings(resolveSoilSources(soil.data), soil.data?.ratings);
  const ph = r.ph.reading.value;
  const npk = ([['n', r.n.reading], ['p', r.p.reading], ['k', r.k.reading]] as const).filter(([, x]) => x.value !== null);
  const low = npk.filter(([, x]) => x.band === 'low').map(([k]) => t(`soil.nutrientName.${k}`));
  const estimate = r.ph.source === 'satellite';
  const soilWords = low.length ? t('lands.page.soil.low', { list: low.join(', ') }) : t(npk.length ? 'lands.page.soil.report' : 'lands.page.soil.test');

  const seen = skyVerdict(sky);
  const wet = waterVerdict(sky);
  const level = wet === 'leaves_drier' ? (sky.water.irrigationNeeded === false ? 0.5 : null) : LEVEL[wet];
  const top = level == null ? null : 72 * (1 - level);

  const tile = (guide: string, open: () => void, drawing: ReactNode, label: string, words: string) => (
    <button type="button" data-guide={guide} onClick={open} className="flex min-w-0 flex-col justify-between gap-2 rounded-[var(--lf-r)] border border-border bg-card p-2.5 text-start">
      <span className="flex h-[72px] w-full items-center justify-center">{drawing}</span>
      <span className="block w-full"><span className="block text-[12px] leading-snug text-muted-foreground">{label}</span><span className="lf-fs-cap block font-bold leading-snug text-foreground" style={{ overflowWrap: 'anywhere' }}>{words}</span></span>
    </button>
  );
  return (
    <div className={`grid gap-2 ${sky.cropActive ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {sky.cropActive && tile('land-water', () => navigate(`/app/lands/${landId}/ndvi`), (
        <svg viewBox="0 0 92 72" preserveAspectRatio="none" className="h-full w-full rounded-xl" aria-hidden>
          <rect width="92" height="72" fill="hsl(var(--tertiary, var(--secondary)) / 0.5)" />
          {top != null && <rect y={top} width="92" height={72 - top} fill="hsl(var(--info) / 0.72)" />}
          {level != null && level < 0.3 && <path d="M12 0l-4 9 5 8-6 10 4 9M38 0l-4 9 5 8-6 10 4 9M64 0l-4 9 5 8-6 10 4 9M86 0l-4 9 5 8-6 10 4 9" fill="none" stroke="hsl(var(--foreground) / 0.6)" strokeWidth="2.200" strokeLinejoin="round" />}
          <path d="M25 0q-3 12-8 20M25 0q1 15 0 27M25 0q4 11 8 18M50 0q-3 12-8 20M50 0q1 15 0 27M50 0q4 11 8 18M75 0q-3 12-8 20M75 0q1 15 0 27M75 0q4 11 8 18" fill="none" stroke="hsl(var(--card) / 0.9)" strokeWidth="1.700" strokeLinecap="round" />
        </svg>
      ), t('lands.page.water.title'), t(`lands.page.water.${wet}`))}
      {tile('land-soil', () => navigate(`/app/lands/${landId}/soil`), ph != null ? (
        <span className="block w-full">
          <span className="block lf-stat leading-none text-foreground" style={{ fontSize: 22 }}><span className="text-[12px] font-bold">pH </span>{new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1, numberingSystem: 'latn' }).format(ph)}</span>
          <span className="relative mt-3 block h-2.5 rounded-full" style={{ background: 'linear-gradient(90deg, hsl(var(--warning)), hsl(var(--success)) 50%, hsl(var(--info)))' }}>
            <span className="absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border-[3.5px] border-foreground bg-card" style={{ left: `calc(${(Math.min(1, Math.max(0, (ph - 4) / 6)) * 100).toFixed(0)}% - 10px)` }} />
          </span>
        </span>
      ) : <span className="lf-tile bg-primary/10 text-primary"><FlaskConical size={26} aria-hidden /></span>, t(estimate ? 'lands.page.soil.title_estimate' : 'lands.page.soil.title'), soilWords)}
      {tile('land-satellite', () => navigate(`/app/lands/${landId}/ndvi`), <SidesDrawing sky={sky} small say={PARTS[seen] ?? 'nothing'} className="h-full w-full" />, t('lands.page.sky.title'), t(`lands.page.sky.${seen}`))}
    </div>
  );
}
