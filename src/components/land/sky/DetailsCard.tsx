import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { stageKey, type FieldSky } from '@/hooks/useFieldSky';

/**
 * "The numbers behind the words." A plain read-out of the values the other
 * cards were built from. Anything the governed sources did not provide is
 * shown as not available — never filled in. The stage the picture was compared with
 * stands beside today's stage, because the picture can be some days older.
 */
export function DetailsCard({ sky, onRefresh, refreshing }: { sky: FieldSky; onRefresh: () => void; refreshing: boolean }) {
  const { t } = useTranslation();
  const na = t('sky.details.na', 'Not available');
  const fmt = (v: number | null | undefined, digits = 2) => (v === null || v === undefined || !Number.isFinite(v) ? na : v.toFixed(digits));

  const rows: Array<{ label: string; value: string }> = [
    { label: t('sky.details.ndvi', 'Crop greenness (NDVI)'), value: fmt(sky.latest?.ndvi_value ?? null) },
    { label: t('sky.details.ndvi_prev', 'Previous reading'), value: fmt(sky.previous?.ndvi_value ?? null) },
    { label: t('sky.details.date', 'Reading date'), value: sky.latest?.acquisition_time ? String(sky.latest.acquisition_time).slice(0, 10) : na },
    { label: t('sky.details.cloud', 'Cloud cover (%)'), value: fmt(sky.sky.cloudPct, 0) },
    { label: t('sky.details.seen', 'Field seen (%)'), value: fmt(sky.sky.fieldSeenPct, 0) },
    { label: t('sky.details.stage', 'Crop stage'), value: sky.stage.stageName ? t(stageKey(sky.stage.stageName), sky.stage.stageName) : sky.stage.stageCode ?? na },
    { label: t('sky.details.stage_then'), value: sky.stage.compared?.name ? t(stageKey(sky.stage.compared.name), sky.stage.compared.name) : na },
    { label: t('sky.details.das', 'Days after sowing'), value: sky.stage.das == null ? na : String(sky.stage.das) },
    { label: t('sky.details.ndmi', 'Moisture signal (NDMI)'), value: fmt(sky.water.ndmi) },
    { label: t('sky.details.ndre', 'Leaf nitrogen signal (NDRE)'), value: fmt(sky.greenness.ndre) },
    { label: t('sky.details.rain', 'Recent rain (mm)'), value: fmt(sky.water.rainMm, 1) },
    { label: t('sky.details.radar_date', 'Radar date'), value: sky.radar?.date ?? na },
    { label: t('sky.details.radar', 'Radar reading (RVI)'), value: fmt(sky.radar?.rvi ?? null) },
    { label: t('sky.details.radar_prev', 'Previous radar reading'), value: fmt(sky.radar?.prevRvi ?? null) },
  ];

  return (
    <section className="rounded-[var(--lf-r)] border border-border bg-card px-3">
      <Accordion type="single" collapsible>
        <AccordionItem value="details" className="border-none">
          <AccordionTrigger className="py-3 hover:no-underline" style={{ minHeight: 'var(--lf-tap)' }}>
            <span className="lf-lab text-muted-foreground">{t('sky.details.title', 'The numbers behind this')}</span>
          </AccordionTrigger>
          <AccordionContent className="pb-3">
            <dl className="divide-y divide-border">
              {rows.map(r => (
                <div key={r.label} className="flex items-center justify-between gap-3 py-2">
                  <dt className="lf-cap text-muted-foreground">{r.label}</dt>
                  <dd className="lf-cap text-end font-bold tabular-nums text-foreground">{r.value}</dd>
                </div>
              ))}
            </dl>
            <button type="button" onClick={onRefresh} disabled={refreshing} className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-primary/10 lf-lab font-bold text-primary disabled:opacity-60" style={{ minHeight: 'var(--lf-tap)' }}>
              <RefreshCw size={18} aria-hidden className={refreshing ? 'animate-spin' : undefined} />{t('ndvi.refresh.button')}
            </button>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </section>
  );
}
