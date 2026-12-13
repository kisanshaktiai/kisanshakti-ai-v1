import { useTranslation } from 'react-i18next';
import { Bug, CalendarClock, type LucideIcon, SprayCan, Sprout } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatRange, perAcre, type DoseUnit, type LabelUse, type Range } from './labelUses';

const num = { fontVariantNumeric: 'tabular-nums' } as const;

function Row({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex gap-2.5">
      <span aria-hidden className="mt-0.5 shrink-0 text-primary"><Icon size={18} /></span>
      <div className="min-w-0 flex-1">
        <p className="lf-cap font-bold text-muted-foreground">{label}</p>
        <p className="lf-lab break-words font-normal text-foreground" style={{ lineHeight: 1.55, ...num }}>{value}</p>
      </div>
    </div>
  );
}

/**
 * One card per crop of a product's label uses: what it works against, how much per hectare and per acre,
 * and how long to wait before harvest. The figures come from `parseLabelUses` and are not translated;
 * the words around them come from the app's own language files, so any language that has the Market
 * bundle shows its own words. `nameOf` gives the crop and the pest/problem names in the farmer's language.
 */
export function LabelUseCards({ uses, asOf, language, cropName, nameOf, isMine }: {
  uses: LabelUse[];
  asOf: string | null;
  language: string;
  cropName: (crop: string) => string;
  nameOf: (text: string) => string;
  isMine: (crop: string) => boolean;
}) {
  const { t } = useTranslation();
  const dose = (amount: Range, unit: DoseUnit, water: Range | null) => {
    const product = `${formatRange(amount, language)} ${t(`market.shop.unit.${unit}`)}`;
    return water ? t('market.shop.use.dose_water', { dose: product, water: `${formatRange(water, language)} ${t('market.shop.unit.l')}` }) : product;
  };
  const acres = uses.map(perAcre);
  return (
    <section className="space-y-2">
      <h3 className="lf-cap font-bold text-muted-foreground">{t('market.shop.use.title')}</h3>
      <ul className="space-y-2">
        {uses.map((u, i) => {
          const acre = acres[i];
          const mine = isMine(u.crop);
          return (
            <li key={`${u.crop}-${i}`} className={cn('space-y-2.5 rounded-[var(--lf-r)] border bg-card p-3', mine ? 'border-primary/50' : 'border-border')}>
              <div className="flex items-center gap-2">
                <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Sprout size={16} /></span>
                <h4 className="lf-lab min-w-0 flex-1 break-words text-foreground">{cropName(u.crop)}</h4>
                {mine && <span className="lf-cap shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">{t('market.shop.use.yours')}</span>}
              </div>
              <Row icon={Bug} label={t('market.shop.works_against')} value={u.pests.map(nameOf).join(', ')} />
              <Row icon={SprayCan} label={t('market.shop.use.per_ha')} value={dose(u.amount, u.unit, u.water)} />
              {acre && <Row icon={SprayCan} label={t('market.shop.use.per_acre')} value={dose(acre.amount, acre.unit, acre.water)} />}
              {u.waitDays != null && <Row icon={CalendarClock} label={t('market.shop.wait_before_harvest')} value={t('market.shop.wait_days', { count: u.waitDays })} />}
              {u.note && <p className="lf-cap text-muted-foreground">{nameOf(u.note)}</p>}
            </li>
          );
        })}
      </ul>
      {acres.some(Boolean) && <p className="lf-cap text-muted-foreground">{t('market.shop.use.acre_note')}</p>}
      {asOf && <p className="lf-cap text-muted-foreground">{t('market.shop.use.source', { date: asOf })}</p>}
    </section>
  );
}
