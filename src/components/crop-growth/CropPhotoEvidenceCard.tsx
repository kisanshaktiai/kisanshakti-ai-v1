import { useTranslation } from 'react-i18next';
import { Camera, CheckCircle2, CircleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatSkyDay, stageKey, type FieldSky } from '@/hooks/useFieldSky';
import type { CropPhotoEvidence } from '@/hooks/useCropGrowthTracking';

/**
 * "Expected and seen" — the newest photo check of this land beside what the stage table expects.
 *
 * Left column: the phenology engine's stage for this land (useFieldSky). Right column: what the vision
 * model saw in the farmer's photo (crop_photo_diagnosis.perception), unchanged. The card only places the
 * two side by side; it gives no advice and no verdict of its own — "earlier" / "later" is the seen
 * stage's place in the crop's own lane against the engine's stage, nothing more.
 */
export function CropPhotoEvidenceCard({ sky, evidence, cropName, landName, className }: { sky: FieldSky; evidence: CropPhotoEvidence; cropName?: string; landName?: string; className?: string }) {
  const { t, i18n } = useTranslation();
  const lane = sky.stage.ladder;
  const p = evidence.perception;
  const stageLabel = (name: string | null | undefined) => (name ? t(stageKey(name), name) : null);
  const pct = (v: number | null | undefined) => (typeof v === 'number' && v > 0 ? t('cropGrowth.evidence.sure', '{{pct}}% sure', { pct: Math.round(v * 100) }) : null);

  const seenCode = p?.stage_observation?.stage_code ?? null;
  const seenIdx = seenCode ? lane.findIndex((s) => s.code === seenCode) : -1;
  const seenStage = seenIdx >= 0 ? stageLabel(lane[seenIdx].name) : null;
  const engineIdx = sky.stage.index;
  const position = seenIdx < 0 || engineIdx == null ? null : seenIdx === engineIdx ? 'same' : seenIdx < engineIdx ? 'earlier' : 'later';
  const crop = p?.crop_check?.status ?? null;
  const signs = p?.observations?.length ?? null;
  const readable = !!p && evidence.status !== 'failed' && evidence.status !== 'retake_requested';

  const rows: Array<{ key: string; name: string; expected: string | null; seen: string | null; note: string | null; ok: boolean | null }> = [
    { key: 'crop', name: t('cropGrowth.evidence.row_crop', 'Crop'), expected: cropName ?? null,
      seen: crop ? t(`cropGrowth.evidence.crop_${crop}`, crop) : null, note: pct(p?.crop_check?.confidence), ok: crop ? crop === 'match' : null },
    { key: 'stage', name: t('cropGrowth.evidence.row_stage', 'Stage'), expected: stageLabel(sky.stage.stageName),
      seen: seenStage, note: [position ? t(`cropGrowth.evidence.stage_${position}`, position) : null, pct(p?.stage_observation?.confidence)].filter(Boolean).join(' · ') || null,
      ok: position ? position === 'same' : null },
    { key: 'signs', name: t('cropGrowth.evidence.row_signs', 'Signs seen'), expected: null,
      seen: signs == null ? null : signs === 0 ? t('cropGrowth.evidence.signs_none', 'None') : t('cropGrowth.evidence.signs_count', '{{count}} seen', { count: signs }), note: null, ok: signs == null ? null : signs === 0 },
  ];

  return (
    <div className={cn('rounded-xl border border-border bg-card p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="lf-lab min-w-0">{t('cropGrowth.evidence.title', 'Expected and seen')}{landName && <span className="lf-cap block text-muted-foreground truncate">{landName}</span>}</p>
        <p className="lf-cap inline-flex shrink-0 items-center gap-1 text-muted-foreground"><Camera className="h-4 w-4" />{formatSkyDay(evidence.created_at, i18n.language)}</p>
      </div>

      {!readable ? (
        <p className="lf-cap mt-3 flex items-start gap-2"><CircleAlert className="h-4 w-4 mt-0.5 shrink-0 text-warning" />{t('cropGrowth.evidence.not_readable', 'The last photo could not be read. Please take it again in daylight.')}</p>
      ) : (
        <div className="mt-3 space-y-2">
          <div className="lf-cap grid grid-cols-3 gap-2 font-semibold text-muted-foreground">
            <span />
            <span>{t('cropGrowth.evidence.expected', 'Expected')}</span>
            <span>{t('cropGrowth.evidence.seen', 'Seen in photo')}</span>
          </div>
          {rows.map((r) => (
            <div key={r.key} className="lf-cap grid grid-cols-3 gap-2 items-start border-t border-border pt-2">
              <span className="font-semibold">{r.name}</span>
              <span className="min-w-0 break-words">{r.expected ?? '—'}</span>
              <span className="min-w-0 break-words">
                <span className="inline-flex items-start gap-1 font-semibold">
                  {r.ok === true && <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-success" />}
                  {r.ok === false && <CircleAlert className="h-4 w-4 mt-0.5 shrink-0 text-warning" />}
                  {r.seen ?? t('cropGrowth.evidence.not_seen', 'Could not tell')}
                </span>
                {r.note && <span className="block text-muted-foreground">{r.note}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
      <p className="lf-cap text-muted-foreground mt-3">{t('cropGrowth.evidence.note', 'The left side is an estimate from the crop stage table. The right side is what was seen in your photo.')}</p>
    </div>
  );
}
