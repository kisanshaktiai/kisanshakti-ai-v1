import { useTranslation } from 'react-i18next';
import { Droplets, Bug, TrendingUp } from 'lucide-react';
import { BackButton } from '@/living/BackButton';
import { toneStyle } from '@/living/featureLook';
import type { Tone } from '@/living/featureLook';
import '@/living/living.css';

export default function Advisory() {
  const { t } = useTranslation();

  const advisories = [
    {
      title: t('advisory.irrigation_title'),
      content: t('advisory.irrigation_content'),
      icon: Droplets, tone: 'info' as Tone,
      date: t('advisory.time_2h_ago'),
    },
    {
      title: t('advisory.pest_alert_title'),
      content: t('advisory.pest_alert_content'),
      icon: Bug, tone: 'warning' as Tone,
      date: t('advisory.time_5h_ago'),
    },
    {
      title: t('advisory.market_update_title'),
      content: t('advisory.market_update_content'),
      icon: TrendingUp, tone: 'success' as Tone,
      date: t('advisory.time_1d_ago'),
    },
  ];

  return (
    <div className="flex flex-col gap-4" style={{ padding: '12px var(--lf-gut) 16px' }}>
      <div className="lf-pagebar flex min-h-[var(--lf-tap)] items-center gap-3">
        <BackButton />
        <h1 className="lf-head min-w-0 flex-1 truncate text-foreground">{t('nav.advisory')}</h1>
      </div>

      <ul className="flex flex-col gap-3">
        {advisories.map((advisory, index) => (
          <li key={index} className="flex gap-3 rounded-[20px] border border-border bg-card p-3.5">
            <span className="lf-ico" style={toneStyle(advisory.tone)}><advisory.icon size={22} strokeWidth={1.9} aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <h2 className="lf-lab min-w-0 text-foreground">{advisory.title}</h2>
                <span className="lf-cap shrink-0 text-muted-foreground">{advisory.date}</span>
              </div>
              <p className="lf-cap mt-0.5 text-muted-foreground" style={{ lineHeight: 1.6 }}>{advisory.content}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
