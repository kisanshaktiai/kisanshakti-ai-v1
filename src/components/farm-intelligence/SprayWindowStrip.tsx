import React from 'react';
import { useTranslation } from 'react-i18next';
import { SprayCan } from 'lucide-react';

interface SprayWindowStripProps {
  /** Hourly suitability labels, starting at the current hour. */
  window?: unknown;
  /** 0..1 overall spray suitability score for today. */
  score?: number | null;
}

type Suitability = 'good' | 'caution' | 'avoid';

const CLASS_MAP: Record<Suitability, string> = {
  good: 'bg-primary',
  caution: 'bg-warning',
  avoid: 'bg-destructive',
};

function normalize(v: unknown): Suitability {
  const s = String(v ?? '').toLowerCase();
  if (s.startsWith('good') || s === 'ok' || s === 'safe') return 'good';
  if (s.startsWith('caut') || s === 'marginal') return 'caution';
  return 'avoid';
}

/** 24-hour (or shorter) spray-suitability strip. */
export function SprayWindowStrip({ window: windowData, score }: SprayWindowStripProps) {
  const { t } = useTranslation();

  const slots: Suitability[] = Array.isArray(windowData)
    ? (windowData as unknown[]).map(normalize)
    : [];

  if (slots.length === 0) {
    return (
      <div className="rounded-[var(--lf-r)] border border-border bg-card p-3">
        <p className="text-sm text-muted-foreground">{t('farmIntel.no_data')}</p>
      </div>
    );
  }

  const startHour = new Date().getHours();
  const bestIdx = slots.findIndex((s) => s === 'good');

  return (
    <div className="space-y-2.5 rounded-[var(--lf-r)] border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary">
            <SprayCan className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="lf-lab text-foreground">{t('farmIntel.spray.title')}</span>
        </div>
        {score != null && (
          <span className="lf-cap shrink-0 rounded-full border border-border bg-muted px-2.5 py-0.5 font-semibold text-muted-foreground">
            {t('farmIntel.spray.score', { value: Math.round(Number(score) * 100) })}
          </span>
        )}
      </div>

      <p className="text-sm font-semibold text-foreground">
        {bestIdx >= 0
          ? t('farmIntel.spray.best_window', { hour: (startHour + bestIdx) % 24 })
          : t('farmIntel.spray.no_window')}
      </p>

      {/* Every hour fits the width; the hour is written under every third bar. */}
      <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}>
        {slots.map((s, i) => (
          <div key={i} className="min-w-0">
            <div className={`h-7 w-full rounded-[3px] ${CLASS_MAP[s]}`} role="img" aria-label={`${(startHour + i) % 24}:00 ${t(`farmIntel.spray.${s}`)}`} />
            <span className="lf-cap block h-4 overflow-visible whitespace-nowrap text-muted-foreground" aria-hidden="true">
              {i % 3 === 0 ? (startHour + i) % 24 : ''}
            </span>
          </div>
        ))}
      </div>

      <div className="lf-cap flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
        {(['good', 'caution', 'avoid'] as Suitability[]).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${CLASS_MAP[s]}`} aria-hidden="true" />
            {t(`farmIntel.spray.${s}`)}
          </span>
        ))}
      </div>
    </div>
  );
}
