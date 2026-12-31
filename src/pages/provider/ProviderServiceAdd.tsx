import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, ChevronDown, CircleCheck, Pencil, Plus, Search } from 'lucide-react';
import '@/living/living.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  BigNumber, Field, INPUT_CLASS, PrimaryAction, ProviderPage, Question, SaveError, TileGrid,
} from '@/components/provider/ProviderUi';
import { RemoveServiceButton } from '@/components/provider/RemoveServiceButton';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import { useServiceIcons } from '@/hooks/useServiceIcons';
import { providerWorkspaceService, type ServiceCategory } from '@/services/providerWorkspaceService';
import { hapticFeedback } from '@/lib/haptics';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { catalogueLabel, numberOrNull, serviceRateText } from '@/lib/providerText';
import { servicePicture } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

const TITLE_MAX = 80;
/** Units offered as big buttons first; the rest sit under "other". */
const UNITS_FIRST = ['PER_ACRE', 'PER_HOUR', 'PER_DAY', 'PER_JOB'];

/** What he is adding: a work of the list, or (null) one he names himself. */
interface Choice { family: string; code: string | null }

/**
 * "What work do you do?": all kinds of work on one page. A kind opens to show
 * its works as pictures; a tap on a work asks only how he charges and how
 * much, and adds it. The page stays open, so he adds several one after the
 * other. A work he already offers has a tick; a tap on it changes or removes
 * it. Search finds a work by name, and a work that is not in the list can be
 * written in his own words. Everything else about a service (what the rate
 * includes, minimum charge, season, …) is optional and sits in the edit form.
 */
export default function ProviderServiceAdd() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspace, catalogue, loading, loadError, isOnline, saving, saveError, clearSaveError, run, reload } = useProviderWorkspace();
  const iconFor = useServiceIcons();

  const [query, setQuery] = useState('');
  const [openFamily, setOpenFamily] = useState('');
  const [choice, setChoice] = useState<Choice | null>(null);
  const [ownName, setOwnName] = useState('');
  const [unit, setUnit] = useState('');
  const [rate, setRate] = useState('');
  const [otherUnits, setOtherUnits] = useState(false);
  const [added, setAdded] = useState('');

  const categories = useMemo(() => catalogue?.categories ?? [], [catalogue]);
  const families = categories.filter((c) => c.parent_code === null);
  const works = useMemo(() => categories.filter((c) => c.parent_code !== null && !c.is_other), [categories]);
  const canNameOwn = categories.some((c) => c.is_other);
  const label = (c: Pick<ServiceCategory, 'code' | 'label_en'>) => catalogueLabel('category', c.code, c.label_en);
  const mine = workspace?.services ?? [];
  const mineOf = (code: string) => mine.find((s) => s.category_code === code);
  const familyOf = (code: string) => categories.find((c) => c.code === code)?.parent_code;
  const limitReached = !!workspace && mine.length >= workspace.policy.max_services;

  const words = query.trim().toLocaleLowerCase();
  const found = words ? works.filter((c) => `${label(c)} ${c.label_en}`.toLocaleLowerCase().includes(words)) : [];

  const choose = (next: Choice) => {
    hapticFeedback('light');
    clearSaveError();
    setAdded('');
    setChoice(next); setUnit(''); setRate(''); setOtherUnits(false);
    window.scrollTo?.({ top: 0 });
  };
  const nameOwn = () => { setOwnName(query.trim().slice(0, TITLE_MAX)); choose({ family: '', code: null }); };

  const units = catalogue?.pricingUnits ?? [];
  const firstUnits = units.filter((u) => UNITS_FIRST.includes(u.code) || u.is_negotiable);
  const chosenUnit = units.find((u) => u.code === unit);
  const amount = numberOrNull(rate);
  const chosenRow = choice?.code ? categories.find((c) => c.code === choice.code) : undefined;
  const existing = choice?.code ? mineOf(choice.code) : undefined;
  const title = choice?.code ? (chosenRow ? label(chosenRow).slice(0, TITLE_MAX) : '') : ownName.trim();
  const code = choice?.code ?? categories.find((c) => c.is_other && c.parent_code === choice?.family)?.code ?? '';
  const canAdd = !!title && !!code && !!chosenUnit && (chosenUnit.is_negotiable || (amount != null && amount > 0)) && !saving && isOnline && !limitReached;

  const add = async () => {
    if (!canAdd || !chosenUnit) return;
    const ok = await run(() => providerWorkspaceService.saveService({
      category_code: code, title, pricing_unit: chosenUnit.code, base_rate: chosenUnit.is_negotiable ? null : amount,
    }));
    if (ok) { setAdded(title); setChoice(null); setQuery(''); setOwnName(''); }
  };

  const workTiles = (rows: ServiceCategory[]) => (
    <div className="grid grid-cols-3 gap-2">
      {rows.map((c) => {
        const isMine = !!mineOf(c.code);
        const picture = servicePicture(c.code, c.parent_code);
        const Icon = iconFor(c.code, c.parent_code);
        return (
          <button
            key={c.code}
            type="button"
            aria-pressed={isMine}
            onClick={() => choose({ family: c.parent_code ?? '', code: c.code })}
            className={cn(
              'relative flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border px-1 py-2.5 text-center text-foreground active:scale-[0.97]',
              isMine ? 'border-primary bg-primary/10 ring-1 ring-inset ring-primary' : 'border-border bg-card',
            )}
          >
            <span className={cn('absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full', isMine ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}>
              {isMine ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            </span>
            {picture
              ? <img src={picture} alt="" loading="lazy" className="h-16 w-full object-contain" />
              : <Icon className="my-4 h-8 w-8 text-primary" aria-hidden="true" />}
            <span className="lf-cap max-w-full break-words font-semibold leading-tight">{label(c)}</span>
          </button>
        );
      })}
    </div>
  );

  const ownCard = canNameOwn && (
    <button type="button" onClick={nameOwn} className="flex w-full items-center gap-3 rounded-[26px] border-2 border-dashed border-primary/50 bg-card p-3.5 text-left active:scale-[0.99]">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Pencil className="h-5 w-5" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold leading-tight text-foreground">{t('provider.services.ownTitle')}</span>
        <span className="lf-cap block text-muted-foreground">{t('provider.services.ownSub')}</span>
      </span>
    </button>
  );

  const picture = choice ? servicePicture(choice.code, choice.family) : null;
  return (
    <ProviderPage
      title={t('provider.services.pickTitle')}
      backTo={choice ? undefined : PROVIDER_ROUTES.services}
      pending={(loading && !workspace) || !catalogue}
      loadError={loadError}
      onRetry={reload}
      isOnline={isOnline}
      footer={!workspace || !catalogue ? undefined : !choice ? (
        mine.length > 0 ? <PrimaryAction onClick={() => navigate(PROVIDER_ROUTES.services)} icon={Check}>{t('provider.services.finish', { count: mine.length })}</PrimaryAction> : undefined
      ) : existing ? undefined : (
        <PrimaryAction onClick={add} disabled={!canAdd} busy={saving} icon={Plus}>{t('provider.services.addThis')}</PrimaryAction>
      )}
    >
      {workspace && catalogue && !choice && (
        <div className="space-y-3">
          {added && (
            <p role="status" className="flex items-center gap-2.5 rounded-[22px] bg-success-soft p-3.5 text-base font-bold text-foreground">
              <CircleCheck className="h-6 w-6 shrink-0 text-success" aria-hidden="true" />
              <span className="min-w-0">{t('provider.services.addedMore', { name: added })}</span>
            </p>
          )}
          {limitReached && <p className="lf-lab text-foreground">{t('provider.services.limit', { count: workspace.policy.max_services })}</p>}

          <div className="relative">
            <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('provider.services.searchWork')}
              aria-label={t('provider.services.searchWork')}
              className={cn(INPUT_CLASS, 'rounded-full bg-card ps-12')}
            />
          </div>

          {words ? (
            <>
              {found.length > 0 ? workTiles(found.slice(0, 24)) : <p className="lf-lab py-2 text-center text-foreground">{t('provider.services.searchNone')}</p>}
              {ownCard}
            </>
          ) : (
            <>
              <ul className="space-y-2">
                {families.map((f) => {
                  const isOpen = openFamily === f.code;
                  const rows = works.filter((c) => c.parent_code === f.code);
                  const count = mine.filter((s) => familyOf(s.category_code) === f.code).length;
                  const Icon = iconFor(f.code);
                  const image = servicePicture(f.code);
                  return (
                    <li key={f.code} className={cn('overflow-hidden rounded-[24px] border bg-card', isOpen ? 'border-primary' : 'border-border')}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => { hapticFeedback('light'); setOpenFamily(isOpen ? '' : f.code); }}
                        className="flex min-h-[72px] w-full items-center gap-3 py-1.5 pe-4 ps-2 text-left"
                      >
                        {image
                          ? <img src={image} alt="" loading="lazy" className="h-14 w-[72px] shrink-0 object-contain" />
                          : <Icon className="mx-5 h-8 w-8 shrink-0 text-primary" aria-hidden="true" />}
                        <span className="min-w-0 flex-1 text-base font-bold leading-tight text-foreground">{label(f)}</span>
                        {count > 0 && <span className="grid h-7 min-w-7 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-sm font-bold text-primary-foreground" aria-label={t('provider.home.activeCount', { count })}>{count}</span>}
                        <ChevronDown className={cn('h-6 w-6 shrink-0 text-muted-foreground', isOpen && 'rotate-180')} aria-hidden="true" />
                      </button>
                      {isOpen && <div className="border-t border-border p-2">{workTiles(rows)}</div>}
                    </li>
                  );
                })}
              </ul>
              {ownCard}
            </>
          )}
        </div>
      )}

      {workspace && catalogue && choice && (
        <div className="space-y-4">
          <button type="button" onClick={() => setChoice(null)} className="flex min-h-[48px] items-center gap-2 text-base font-semibold text-primary">
            <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />{t('provider.services.otherChoice')}
          </button>

          {choice.code ? (
            <div className="lf-paint lf-paint-leaf flex items-center gap-2 ps-4">
              <p className="lf-big min-w-0 flex-1 py-4 text-foreground">{title}</p>
              {picture && <img src={picture} alt="" className="h-[124px] w-[46%] shrink-0 object-contain" />}
            </div>
          ) : (
            <>
              <Field label={t('provider.services.ownName')} htmlFor="own-name" hint={t('provider.services.titleHint')}>
                <Input id="own-name" value={ownName} maxLength={TITLE_MAX} onChange={(e) => setOwnName(e.target.value)} className={INPUT_CLASS} disabled={saving} />
              </Field>
              <Question>{t('provider.services.ownKind')}</Question>
              <TileGrid
                label={t('provider.services.familyLabel')}
                columns={3}
                options={families.filter((f) => categories.some((c) => c.is_other && c.parent_code === f.code)).map((f) => ({ value: f.code, label: label(f), icon: iconFor(f.code), picture: servicePicture(f.code) }))}
                selected={choice.family ? [choice.family] : []}
                onToggle={(family) => setChoice({ family, code: null })}
                disabled={saving}
              />
            </>
          )}

          {existing ? (
            <div className="space-y-3">
              <SaveError message={saveError} />
              <p className="flex items-center gap-2 text-base font-bold text-foreground">
                <CircleCheck className="h-6 w-6 shrink-0 text-success" aria-hidden="true" />{t('provider.services.already')}
              </p>
              <p className="lf-big text-primary">{serviceRateText(existing, catalogue.pricingUnits)}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button className="h-14 gap-1.5 whitespace-normal rounded-full px-2 text-base leading-tight font-bold" disabled={!isOnline} onClick={() => navigate(PROVIDER_ROUTES.serviceEdit(existing.id))}>
                  <Pencil className="h-5 w-5 shrink-0" aria-hidden="true" />{t('provider.services.changeRate')}
                </Button>
                <RemoveServiceButton title={existing.title} disabled={saving || !isOnline} className="h-14" onRemove={async () => {
                  if (await run(() => providerWorkspaceService.setServiceStatus(existing.id, 'REMOVED'))) setChoice(null);
                }} />
              </div>
            </div>
          ) : (
            <>
              <Question>{t('provider.services.unitQuestion')}</Question>
              <TileGrid
                label={t('provider.services.unitLabel')}
                options={(otherUnits ? units : firstUnits).map((u) => ({ value: u.code, label: catalogueLabel('unit', u.code, u.label_en) }))}
                selected={unit ? [unit] : []}
                onToggle={setUnit}
                disabled={saving}
              />
              {!otherUnits && units.length > firstUnits.length && (
                <button type="button" onClick={() => setOtherUnits(true)} className="flex min-h-[48px] w-full items-center justify-center gap-2 text-base font-semibold text-primary">
                  {t('provider.services.otherUnits')}<ChevronDown className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
              {chosenUnit && !chosenUnit.is_negotiable && (
                <BigNumber id="add-rate" label={t('provider.services.rateQuestion')} value={rate} onChange={setRate} step={50} caption={catalogueLabel('unit', chosenUnit.code, chosenUnit.label_en)} disabled={saving} />
              )}
              {chosenUnit?.is_negotiable && <p className="lf-lab text-foreground">{t('provider.services.negotiableHint')}</p>}
              <SaveError message={saveError} />
            </>
          )}
        </div>
      )}
    </ProviderPage>
  );
}
