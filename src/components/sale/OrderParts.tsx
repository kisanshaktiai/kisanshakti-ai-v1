import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Clock3, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RatingWordList, RatingWordPicker } from '@/components/services/RatingWords';
import { PERSON_PICTURE } from '@/lib/servicePictures';
import { farmServicesService, type RatingDirection, type RatingTag } from '@/services/farmServicesService';
import type { ProduceOrder } from '@/services/produceService';
import { scoreText } from '@/lib/saleText';
import { cn } from '@/lib/utils';

/** Small star with the average, or "new" while there are too few ratings. */
export function ScoreMark({ average, className }: { average: number | null | undefined; className?: string }) {
  const { t } = useTranslation();
  const text = scoreText(average);
  return (
    <span className={cn('lf-cap inline-flex items-center gap-1 font-bold text-foreground', className)}>
      <Star className={cn('h-4 w-4 shrink-0 text-warning', text && 'fill-current')} aria-hidden="true" />
      {text ?? t('sale.rating.new')}
    </span>
  );
}

/** One fact both people must say: a face and a tick, or a clock, for each side. */
function TwoWords({ label, farmer, customer, me }: { label: string; farmer: boolean; customer: boolean; me: 'FARMER' | 'CUSTOMER' }) {
  const { t } = useTranslation();
  const side = (role: 'FARMER' | 'CUSTOMER', said: boolean) => {
    const Icon = said ? Check : Clock3;
    return (
      <span className="flex min-w-0 items-center gap-2">
        <span className={cn('relative block h-10 w-10 shrink-0 rounded-full bg-card ring-2', said ? 'ring-success' : 'ring-border')}>
          <img src={PERSON_PICTURE[role]} alt="" className="h-full w-full rounded-full object-cover" />
          <span className={cn('absolute -bottom-1 -end-1.5 grid h-5 w-5 place-items-center rounded-full ring-2 ring-card', said ? 'bg-success text-success-foreground' : 'bg-muted text-muted-foreground')}>
            <Icon className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
          </span>
        </span>
        <span className="lf-cap min-w-0 leading-tight">
          <span className="block font-bold text-foreground">{t(me === role ? 'sale.both.you' : role === 'FARMER' ? 'sale.both.farmer' : 'sale.both.customer')}</span>
          <span className="block text-muted-foreground">{t(said ? 'sale.both.said' : 'sale.both.waits')}</span>
        </span>
      </span>
    );
  };
  return (
    <div className={cn('rounded-[24px] p-3', farmer && customer ? 'bg-success-soft' : 'bg-muted/60')}>
      <p className="lf-lab pb-2 text-foreground">{label}</p>
      <div className="grid grid-cols-2 gap-2">{side('FARMER', farmer)}{side('CUSTOMER', customer)}</div>
    </div>
  );
}

/** Goods given and got, money received and paid: the order is complete when all four are said. */
export function BothSay({ order, me }: { order: ProduceOrder; me: 'FARMER' | 'CUSTOMER' }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <TwoWords me={me} label={t('sale.both.goods')} farmer={!!order.farmer_given_at} customer={!!order.customer_got_at} />
      <TwoWords me={me} label={t('sale.both.money')} farmer={!!order.farmer_paid_at} customer={!!order.customer_paid_at} />
    </div>
  );
}

export function StarRow({ value, onPick, label, disabled }: { value: number; onPick?: (n: number) => void; label: string; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex justify-center gap-1" role={onPick ? 'group' : 'img'} aria-label={onPick ? label : `${label}: ${value}`}>
      {[1, 2, 3, 4, 5].map((n) => onPick ? (
        <button key={n} type="button" aria-label={t('sale.rating.stars', { count: n })} aria-pressed={n <= value} disabled={disabled} onClick={() => onPick(n)} className="grid h-12 w-12 place-items-center rounded-full active:scale-95">
          <Star className={cn('h-9 w-9', n <= value ? 'fill-current text-warning' : 'text-muted-foreground/50')} aria-hidden="true" />
        </button>
      ) : <Star key={n} className={cn('h-6 w-6', n <= value ? 'fill-current text-warning' : 'text-muted-foreground/40')} aria-hidden="true" />)}
    </div>
  );
}

/**
 * Stars after the goods changed hands. A customer rates the goods, with
 * picture words, and the farmer; a farmer rates the customer. Given once.
 */
export function RateForm({ side, busy, onSend }: { side: 'FARMER' | 'CUSTOMER'; busy: boolean; onSend: (p: { stars: number; tags: string[]; farmer_stars?: number }) => void }) {
  const { t } = useTranslation();
  const direction: RatingDirection = side === 'CUSTOMER' ? 'CUSTOMER_TO_GOODS' : 'FARMER_TO_CUSTOMER';
  const [stars, setStars] = useState(0);
  const [person, setPerson] = useState(0);
  const [words, setWords] = useState<string[]>([]);
  const [tags, setTags] = useState<RatingTag[]>([]);
  useEffect(() => {
    let live = true;
    farmServicesService.ratingTags(direction).then((list) => { if (live) setTags(list); }).catch(() => { /* the stars alone can still be sent */ });
    return () => { live = false; };
  }, [direction]);
  const ready = stars > 0 && (side === 'FARMER' || person > 0);
  return (
    <section className="space-y-3 rounded-[26px] border-2 border-primary bg-card p-3">
      <div>
        <h2 className="lf-head pb-1 text-center text-foreground">{t(side === 'CUSTOMER' ? 'sale.rating.goodsQuestion' : 'sale.rating.customerQuestion')}</h2>
        <StarRow value={stars} onPick={setStars} label={t(side === 'CUSTOMER' ? 'sale.rating.goodsQuestion' : 'sale.rating.customerQuestion')} disabled={busy} />
      </div>
      {stars > 0 && (
        <RatingWordPicker direction={direction} tags={tags} chosen={words} label={t('sale.rating.words')} disabled={busy}
          onToggle={(code) => setWords((w) => (w.includes(code) ? w.filter((c) => c !== code) : [...w, code]))} />
      )}
      {side === 'CUSTOMER' && stars > 0 && (
        <div>
          <h3 className="lf-head pb-1 text-center text-foreground">{t('sale.rating.farmerQuestion')}</h3>
          <StarRow value={person} onPick={setPerson} label={t('sale.rating.farmerQuestion')} disabled={busy} />
        </div>
      )}
      <Button className="h-12 w-full rounded-full text-base font-bold" disabled={!ready || busy} onClick={() => onSend({ stars, tags: words, ...(side === 'CUSTOMER' ? { farmer_stars: person } : {}) })}>{t('sale.rating.send')}</Button>
      <p className="lf-cap text-center text-muted-foreground">{t('sale.rating.blind')}</p>
    </section>
  );
}

/** What was given and, once it may be shown, what came back. */
export function RatingsGiven({ order, side }: { order: ProduceOrder; side: 'FARMER' | 'CUSTOMER' }) {
  const { t } = useTranslation();
  const mine = side === 'CUSTOMER' ? order.my_goods_stars : order.my_stars;
  const got = side === 'FARMER' ? order.got_goods_stars : order.got_stars;
  if (mine == null && got == null) return null;
  return (
    <div className="space-y-3 rounded-[24px] border border-border bg-card p-3 text-center">
      {mine != null && (
        <div className="space-y-1.5"><p className="lf-cap text-muted-foreground">{t('sale.rating.youGave')}</p><StarRow value={mine} label={t('sale.rating.youGave')} /></div>
      )}
      {got != null && (
        <div className="space-y-1.5">
          <p className="lf-cap text-muted-foreground">{t(side === 'FARMER' ? 'sale.rating.goodsGot' : 'sale.rating.youGot')}</p>
          <StarRow value={got} label={t('sale.rating.youGot')} />
          <div className="flex justify-center"><RatingWordList direction={side === 'FARMER' ? 'CUSTOMER_TO_GOODS' : 'FARMER_TO_CUSTOMER'} codes={order.got_tags ?? []} /></div>
        </div>
      )}
      {mine != null && got == null && <p className="lf-cap text-muted-foreground">{t('sale.rating.blind')}</p>}
    </div>
  );
}
