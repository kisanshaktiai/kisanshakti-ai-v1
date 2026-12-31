import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Clock3, X } from 'lucide-react';
import { PERSON_PICTURE } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

export type SideAnswer = 'yes' | 'wait' | 'no';

interface BothSidesProps {
  farmer: SideAnswer;
  provider: SideAnswer;
  /** Whose phone this is: that side is called "You". */
  me: 'FARMER' | 'SERVICE_PROVIDER';
  /** What the two answers mean together, in one short sentence. */
  children: ReactNode;
}

const RING: Record<SideAnswer, string> = { yes: 'ring-success', wait: 'ring-border', no: 'ring-warning' };
const MARK: Record<SideAnswer, string> = {
  yes: 'bg-success text-success-foreground',
  wait: 'bg-muted text-muted-foreground',
  no: 'bg-warning text-warning-foreground',
};
const ICON = { yes: Check, wait: Clock3, no: X };

/**
 * The two people of a job and what each of them said. A booking, and later the
 * finished work, stands only when both faces carry a tick. The same picture is
 * shown to the farmer and to the provider, so both read the same thing.
 */
export function BothSides({ farmer, provider, me, children }: BothSidesProps) {
  const { t } = useTranslation();
  const both = farmer === 'yes' && provider === 'yes';
  const side = (role: 'FARMER' | 'SERVICE_PROVIDER', answer: SideAnswer) => {
    const Icon = ICON[answer];
    return (
      <div className="flex w-[84px] shrink-0 flex-col items-center text-center">
        <span className={cn('relative block h-14 w-14 rounded-full bg-card ring-[3px]', RING[answer])}>
          <img src={PERSON_PICTURE[role]} alt="" className="h-full w-full rounded-full object-cover" />
          <span className={cn('absolute -bottom-1 -end-1.5 grid h-6 w-6 place-items-center rounded-full ring-2 ring-card', MARK[answer])}>
            <Icon className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
          </span>
        </span>
        <span className="lf-cap pt-2 font-bold leading-tight text-foreground">
          {t(me === role ? 'farmServices.both.you' : role === 'FARMER' ? 'farmServices.both.farmer' : 'farmServices.both.provider')}
        </span>
        <span className="lf-cap leading-tight text-muted-foreground">{t(`farmServices.both.${answer}`)}</span>
      </div>
    );
  };
  return (
    <div className={cn('rounded-[24px] p-3', both ? 'bg-success-soft' : 'bg-muted/60')}>
      <div className="flex items-start justify-center">
        {side('FARMER', farmer)}
        <span className="relative mt-7 h-1 min-w-[24px] max-w-[96px] flex-1 rounded-full bg-border" aria-hidden="true">
          <span className={cn('absolute inset-y-0 start-0 rounded-full', both ? 'w-full bg-success' : farmer === 'yes' ? 'w-1/2 bg-success' : 'w-0')} />
          {!both && provider === 'yes' && <span className="absolute inset-y-0 end-0 w-1/2 rounded-full bg-success" />}
        </span>
        {side('SERVICE_PROVIDER', provider)}
      </div>
      <p className="lf-lab pt-2 text-center leading-snug text-foreground">{children}</p>
    </div>
  );
}
