import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ExternalLink, HandCoins, Landmark, ShieldCheck, TestTubeDiagonal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { BackButton } from '@/living/BackButton';
import { toneStyle } from '@/living/featureLook';
import type { Tone } from '@/living/featureLook';
import '@/living/living.css';

export default function Schemes() {
  const { t } = useTranslation();

  const schemes: Array<{ title: string; description: string; eligibility: string; amount: string; icon: LucideIcon; tone: Tone }> = [
    {
      title: t('schemes.pm_kisan_title'),
      description: t('schemes.pm_kisan_description'),
      eligibility: t('schemes.pm_kisan_eligibility'),
      amount: t('schemes.pm_kisan_amount'),
      icon: HandCoins, tone: 'chart-1',
    },
    {
      title: t('schemes.crop_insurance_title'),
      description: t('schemes.crop_insurance_description'),
      eligibility: t('schemes.crop_insurance_eligibility'),
      amount: t('schemes.crop_insurance_amount'),
      icon: ShieldCheck, tone: 'chart-3',
    },
    {
      title: t('schemes.soil_health_title'),
      description: t('schemes.soil_health_description'),
      eligibility: t('schemes.soil_health_eligibility'),
      amount: t('schemes.soil_health_amount'),
      icon: TestTubeDiagonal, tone: 'chart-5',
    },
  ];

  return (
    <div className="flex flex-col gap-4" style={{ padding: '12px var(--lf-gut) 16px' }}>
      <div className="lf-pagebar flex min-h-[var(--lf-tap)] items-center gap-3">
        <BackButton />
        <h1 className="lf-head min-w-0 flex-1 truncate text-foreground">{t('nav.schemes')}</h1>
        <span className="lf-ico hidden min-[360px]:grid" style={{ ...toneStyle('chart-1'), width: 40, height: 40, borderRadius: 13 }} aria-hidden><Landmark size={20} strokeWidth={1.9} /></span>
      </div>

      <ul className="flex flex-col gap-3">
        {schemes.map((scheme, index) => (
          <li key={index} className="rounded-[20px] border border-border bg-card p-3.5">
            <div className="flex items-start gap-3">
              <span className="lf-ico" style={toneStyle(scheme.tone)}><scheme.icon size={22} strokeWidth={1.9} aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <h2 className="lf-lab text-foreground">{scheme.title}</h2>
                <p className="lf-cap mt-0.5 text-muted-foreground" style={{ lineHeight: 1.6 }}>{scheme.description}</p>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              <div className="min-w-0 rounded-2xl bg-muted/60 px-3 py-2">
                <dt className="lf-cap text-muted-foreground">{t('schemes.eligibility_label')}</dt>
                <dd className="lf-cap font-semibold text-foreground" style={{ overflowWrap: 'anywhere' }}>{scheme.eligibility}</dd>
              </div>
              <div className="min-w-0 rounded-2xl bg-success/10 px-3 py-2">
                <dt className="lf-cap text-muted-foreground">{t('schemes.amount_label')}</dt>
                <dd className="lf-cap font-bold text-foreground" style={{ overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>{scheme.amount}</dd>
              </div>
            </dl>
            <Button className="mt-3 h-11 w-full rounded-full lf-cap font-bold">
              {t('schemes.apply_now')}
              <ExternalLink className="ms-2 h-4 w-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
