import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Sprout } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { CropImage } from '@/components/crops/CropImage';
import { useCropNames } from '@/hooks/useCropNames';
import { useLandCropIcons, useLandCropIds } from '@/hooks/useLandCropIcons';
import type { BarLand } from '@/living/LandBar';

/** The land on this page and the list to change it: the same picker the home and land pages use, without their side buttons. */
export function LandPick({ lands, land, onChoose }: { lands: Array<BarLand & { stage_uuid?: string | null }>; land: BarLand | null; onChoose: (id: string) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const cropNameOf = useCropNames();
  const icons = useLandCropIcons(lands);
  const cropIds = useLandCropIds(lands);
  const [open, setOpen] = useState(false);
  const cropOf = (l: BarLand) => (l.current_crop ? cropNameOf(l.current_crop, l.current_crop_id) : null);
  const many = lands.length > 1;
  return (<>
    <button type="button" className="lf-landsel me-2" data-guide="land-picker" aria-haspopup={many ? 'dialog' : undefined} onClick={() => (many ? setOpen(true) : land && navigate(`/app/lands/${land.id}`))}>
      <span>{land ? [land.name || t('home.unnamed_land'), cropOf(land)].filter(Boolean).join(' · ') : t('living.brief.no_land')}</span>
      {many && <ChevronDown size={18} aria-hidden className="shrink-0" />}
    </button>
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerContent>
        <DrawerHeader><DrawerTitle className="lf-head">{t('home.myLand')}</DrawerTitle></DrawerHeader>
        <div className="lf-sheet-scroll flex flex-col gap-2 overflow-y-auto px-4" style={{ paddingBottom: 'calc(1rem + var(--safe-bottom))' }}>
          {lands.map((l) => { const on = l.id === land?.id; return (
            <button key={l.id} type="button" onClick={() => { onChoose(l.id); setOpen(false); }} aria-pressed={on}
              className={`flex items-center gap-3 rounded-2xl border px-4 text-start ${on ? 'border-primary bg-primary/10' : 'border-border bg-card'}`} style={{ minHeight: 'calc(var(--lf-tap) + 12px)' }}>
              <span className="lf-tile overflow-hidden bg-primary/10 text-primary">{cropIds[l.id] ? <CropImage thumbOnly cropId={cropIds[l.id]} cropName={l.name || ''} fallbackIcon={icons[l.id]} className="h-full w-full bg-transparent" /> : (icons[l.id] ?? <Sprout size={22} aria-hidden />)}</span>
              <span className="min-w-0 flex-1"><span className="lf-lab block truncate">{l.name || t('home.unnamed_land')}</span><span className="lf-cap block truncate text-muted-foreground">{cropOf(l) ?? t('home.no_crop')}</span></span>
              {on && <Check size={20} aria-hidden className="shrink-0 text-primary" />}
            </button>); })}
        </div>
      </DrawerContent>
    </Drawer>
  </>);
}
