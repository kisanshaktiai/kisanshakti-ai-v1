import { useTranslation } from 'react-i18next';
import { useServiceIcons } from '@/hooks/useServiceIcons';
import { familyLabel } from '@/lib/farmServicesText';
import { servicePicture } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

export interface WorkTile { code: string; label_en: string; count: number }

const WASH = ['bg-primary/10', 'bg-warning/15', 'bg-info/15', 'bg-accent/30'];

/** Kinds of work as picture tiles, two in a row, each with how many people are near. */
export function WorkTiles({ tiles, onOpen, label }: { tiles: WorkTile[]; onOpen: (code: string) => void; label: string }) {
  const { t } = useTranslation();
  const iconFor = useServiceIcons();
  return (
    <div role="group" aria-label={label} className="lf-ptiles">
      {tiles.map((c, i) => {
        const picture = servicePicture(c.code);
        const Icon = iconFor(c.code);
        return (
          <button key={c.code} type="button" onClick={() => onOpen(c.code)} className={cn('lf-ptile text-foreground', WASH[i % WASH.length])}>
            <span>
              <span className="lf-ptile-name block">{familyLabel(c.code, c.label_en)}</span>
              <span className={cn('lf-cap block leading-snug', c.count > 0 ? 'font-bold text-primary' : 'text-muted-foreground')}>
                {c.count > 0 ? t('farmServices.plan.near', { count: c.count }) : t('farmServices.need.nobody')}
              </span>
            </span>
            {picture
              ? <img src={picture} alt="" loading="lazy" />
              : <Icon className="absolute bottom-3 end-3 h-12 w-12 text-foreground/70" strokeWidth={1.25} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
