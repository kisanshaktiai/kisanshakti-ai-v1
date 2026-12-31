import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import '@/living/living.css';
import { Loader2, Pencil, Plus, Tractor, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { EmptyState } from '@/components/layout/EmptyState';
import {
  Field, INPUT_CLASS, PrimaryAction, ProviderPage, Question, SaveError, SwitchRow, TileGrid,
} from '@/components/provider/ProviderUi';
import { useProviderWorkspace } from '@/hooks/useProviderWorkspace';
import {
  providerWorkspaceService, type EquipmentInput, type ProviderCatalogue, type ProviderEquipment as Equipment,
} from '@/services/providerWorkspaceService';
import { PROVIDER_ROUTES } from '@/lib/providerRoutes';
import { catalogueLabel, numberOrNull } from '@/lib/providerText';
import { equipmentPicture } from '@/lib/servicePictures';
import { cn } from '@/lib/utils';

// Same bounds and choices as the table (20261124140100_provider_workspace_tables.sql).
const TEXT_MAX = 60;
const YEAR_MIN = 1950;
const OWNERSHIPS = ['OWNED', 'LEASED', 'RENTED'] as const;
const CONDITIONS = ['NEW', 'GOOD', 'FAIR'] as const;
/** Grounds of the machine tiles, one after the other. */
const TILE_WASH = ['bg-primary/10', 'bg-warning/15', 'bg-info/15', 'bg-accent/40'];

interface FormState {
  id?: string;
  type: string;
  make: string;
  model: string;
  year: string;
  ownership: string;
  condition: string;
  registration: string;
  attributes: Record<string, string | boolean>;
}

const EMPTY: FormState = {
  type: '', make: '', model: '', year: '', ownership: 'OWNED', condition: '', registration: '', attributes: {},
};

function typeLabel(catalogue: ProviderCatalogue, code: string): string {
  return catalogueLabel('equipmentType', code, catalogue.equipmentTypes.find((e) => e.code === code)?.label_en);
}

/** "Tractor · make · model" for a list row. */
function equipmentTitle(catalogue: ProviderCatalogue, item: Equipment): string {
  return [typeLabel(catalogue, item.equipment_type), item.make, item.model].filter(Boolean).join(' · ');
}

/**
 * Equipment the provider works with, one picture tile per machine; a tap opens
 * it to change or remove. A new machine is picked from picture tiles, and its fields depend on its type (the attribute list comes
 * with the type from the catalogue). Only the last four characters of a
 * registration number are ever kept.
 */
export default function ProviderEquipment() {
  const { t } = useTranslation();
  const {
    workspace, catalogue, loading, loadError, isOnline, saving, saveError, clearSaveError, run, reload,
  } = useProviderWorkspace();
  const [form, setForm] = useState<FormState | null>(null);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  const openNew = () => { clearSaveError(); setForm(EMPTY); };
  const openEdit = (item: Equipment) => {
    clearSaveError();
    const attributes: Record<string, string | boolean> = {};
    for (const [code, value] of Object.entries(item.attributes ?? {})) {
      attributes[code] = typeof value === 'boolean' ? value : String(value);
    }
    setForm({
      id: item.id, type: item.equipment_type, make: item.make ?? '', model: item.model ?? '',
      year: item.year_made != null ? String(item.year_made) : '', ownership: item.ownership,
      condition: item.condition ?? '', registration: '', attributes,
    });
  };

  const definitions = catalogue?.equipmentTypes.find((e) => e.code === form?.type)?.attribute_definitions ?? [];
  const year = numberOrNull(form?.year ?? '');
  const yearValid = year == null || (Number.isInteger(year) && year >= YEAR_MIN && year <= new Date().getFullYear() + 1);
  const canSave = !!form?.type && yearValid && !saving && isOnline;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !canSave) return;
    // Send only the attributes this type defines, each as the kind of value it defines.
    const attributes: Record<string, number | string | boolean> = {};
    for (const definition of definitions) {
      const value = form.attributes[definition.code];
      if (definition.type === 'boolean') {
        if (typeof value === 'boolean') attributes[definition.code] = value;
      } else if (definition.type === 'number') {
        const n = numberOrNull(typeof value === 'string' ? value : '');
        if (n != null) attributes[definition.code] = n;
      } else if (typeof value === 'string' && value.trim()) {
        attributes[definition.code] = value.trim().slice(0, TEXT_MAX);
      }
    }
    const input: EquipmentInput = {
      ...(form.id ? { id: form.id } : {}),
      equipment_type: form.type,
      make: form.make.trim() || null,
      model: form.model.trim() || null,
      year_made: year,
      attributes,
      ownership: form.ownership as EquipmentInput['ownership'],
      condition: (form.condition || null) as EquipmentInput['condition'],
      ...(form.registration.trim() ? { registration: form.registration.trim() } : {}),
    };
    const ok = await run(() => providerWorkspaceService.saveEquipment(input));
    if (ok) setForm(null);
  };

  const equipment = workspace?.equipment ?? [];

  return (
    <ProviderPage
      title={t('provider.equipment.title')}
      backTo={PROVIDER_ROUTES.business}
      pending={(loading && !workspace) || !catalogue}
      loadError={loadError}
      onRetry={reload}
      isOnline={isOnline}
      footer={workspace && catalogue ? <PrimaryAction onClick={openNew} disabled={!isOnline} icon={Plus}>{t('provider.equipment.add')}</PrimaryAction> : undefined}
    >
      {workspace && catalogue && (
        <div className="space-y-3">
          {!form && <SaveError message={saveError} />}

          {equipment.length === 0 && (
            <EmptyState
              icon={Tractor}
              title={t('provider.equipment.emptyTitle')}
              description={t('provider.equipment.emptyDescription')}
            />
          )}

          {equipment.length > 0 && (
            <div className="lf-ptiles">
              {equipment.map((item, i) => (
                <button key={item.id} type="button" disabled={!isOnline} onClick={() => openEdit(item)} className={cn('lf-ptile text-foreground', TILE_WASH[i % TILE_WASH.length])}>
                  <span className="lf-ptile-name">{equipmentTitle(catalogue, item)}</span>
                  <span className="lf-cap text-muted-foreground">
                    {[
                      t(`provider.equipment.ownership.${item.ownership}`),
                      item.year_made != null ? String(item.year_made) : null,
                      item.registration_last4 ? t('provider.equipment.registrationEnding', { last4: item.registration_last4 }) : null,
                    ].filter(Boolean).join(' · ')}
                  </span>
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-card" style={{ position: 'absolute', bottom: 8, insetInlineStart: 8 }}>
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">{t('provider.common.edit')}</span>
                  </span>
                  <img src={equipmentPicture(item.equipment_type)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}

          <Sheet open={!!form} onOpenChange={(open) => { if (!open) setForm(null); }}>
            <SheetContent side="bottom" className="rounded-t-3xl pb-safe max-h-[92vh] overflow-y-auto">
              <SheetHeader className="text-left mb-4">
                <SheetTitle className="text-xl">{t(form?.id ? 'provider.equipment.editTitle' : 'provider.equipment.add')}</SheetTitle>
              </SheetHeader>
              {form && (
                <form onSubmit={handleSave} className="space-y-5">
                  <SaveError message={saveError} />

                  {!form.id && <Question>{t('provider.equipment.typeQuestion')}</Question>}
                  {form.id ? (
                    <Field label={t('provider.equipment.typeLabel')}>
                      <p className="text-lg font-bold text-foreground">{typeLabel(catalogue, form.type)}</p>
                    </Field>
                  ) : (
                    <TileGrid
                      label={t('provider.equipment.typeLabel')}
                      columns={3}
                      options={catalogue.equipmentTypes.map((e) => ({ value: e.code, label: typeLabel(catalogue, e.code), picture: equipmentPicture(e.code) }))}
                      selected={form.type ? [form.type] : []}
                      onToggle={(type) => setForm((f) => (f ? { ...f, type, attributes: {} } : f))}
                      disabled={saving}
                    />
                  )}

                  {form.type && (
                    <>
                      <Field label={t('provider.equipment.makeLabel')} htmlFor="equipment-make">
                        <Input id="equipment-make" value={form.make} onChange={(e) => set('make', e.target.value.slice(0, TEXT_MAX))} maxLength={TEXT_MAX} className={INPUT_CLASS} disabled={saving} />
                      </Field>
                      <Field label={t('provider.equipment.modelLabel')} htmlFor="equipment-model">
                        <Input id="equipment-model" value={form.model} onChange={(e) => set('model', e.target.value.slice(0, TEXT_MAX))} maxLength={TEXT_MAX} className={INPUT_CLASS} disabled={saving} />
                      </Field>
                      <Field
                        label={t('provider.equipment.yearLabel')}
                        htmlFor="equipment-year"
                        hint={yearValid ? undefined : t('provider.equipment.yearInvalid', { min: YEAR_MIN })}
                      >
                        <Input id="equipment-year" type="number" inputMode="numeric" value={form.year} onChange={(e) => set('year', e.target.value)} className={INPUT_CLASS} disabled={saving} />
                      </Field>

                      {definitions.map((definition) => {
                        const fieldLabel = catalogueLabel('attribute', definition.code, definition.label_en);
                        const id = `equipment-attr-${definition.code}`;
                        if (definition.type === 'boolean') {
                          return (
                            <SwitchRow
                              key={definition.code}
                              id={id}
                              label={fieldLabel}
                              checked={form.attributes[definition.code] === true}
                              onCheckedChange={(checked) => set('attributes', { ...form.attributes, [definition.code]: checked })}
                              disabled={saving}
                            />
                          );
                        }
                        return (
                          <Field key={definition.code} label={definition.unit ? `${fieldLabel} (${definition.unit})` : fieldLabel} htmlFor={id}>
                            <Input
                              id={id}
                              type={definition.type === 'number' ? 'number' : 'text'}
                              inputMode={definition.type === 'number' ? 'decimal' : undefined}
                              step={definition.type === 'number' ? 'any' : undefined}
                              value={typeof form.attributes[definition.code] === 'string' ? (form.attributes[definition.code] as string) : ''}
                              onChange={(e) => set('attributes', { ...form.attributes, [definition.code]: e.target.value })}
                              maxLength={definition.type === 'number' ? undefined : TEXT_MAX}
                              className={INPUT_CLASS}
                              disabled={saving}
                            />
                          </Field>
                        );
                      })}

                      <Field label={t('provider.equipment.ownershipLabel')}>
                        <TileGrid
                          label={t('provider.equipment.ownershipLabel')}
                          columns={3}
                          options={OWNERSHIPS.map((code) => ({ value: code, label: t(`provider.equipment.ownership.${code}`) }))}
                          selected={[form.ownership]}
                          onToggle={(value) => set('ownership', value)}
                          disabled={saving}
                        />
                      </Field>
                      <Field label={t('provider.equipment.conditionLabel')}>
                        <TileGrid
                          label={t('provider.equipment.conditionLabel')}
                          columns={3}
                          options={CONDITIONS.map((code) => ({ value: code, label: t(`provider.equipment.condition.${code}`) }))}
                          selected={form.condition ? [form.condition] : []}
                          onToggle={(value) => set('condition', form.condition === value ? '' : value)}
                          disabled={saving}
                        />
                      </Field>
                      <Field label={t('provider.equipment.registrationLabel')} htmlFor="equipment-registration" hint={t('provider.equipment.registrationHint')}>
                        <Input id="equipment-registration" value={form.registration} onChange={(e) => set('registration', e.target.value.slice(0, 20))} maxLength={20} autoCapitalize="characters" className={INPUT_CLASS} disabled={saving} />
                      </Field>
                    </>
                  )}

                  <Button type="submit" disabled={!canSave} className="w-full h-14 rounded-full text-lg font-semibold">
                    {saving && <Loader2 className="w-5 h-5 animate-spin mr-2" aria-hidden="true" />}
                    {t('provider.common.save')}
                  </Button>
                  {form.id && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button type="button" variant="outline" className="h-12 w-full rounded-full text-base font-semibold" disabled={saving || !isOnline}>
                          <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                          {t('provider.common.remove')}
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('provider.equipment.removeTitle')}</AlertDialogTitle>
                          <AlertDialogDescription>{t('provider.equipment.removeDescription')}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="h-12">{t('provider.common.cancel')}</AlertDialogCancel>
                          <AlertDialogAction
                            className="h-12"
                            onClick={async () => { const id = form.id; if (id && await run(() => providerWorkspaceService.removeEquipment(id))) setForm(null); }}
                          >
                            {t('provider.common.remove')}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </form>
              )}
            </SheetContent>
          </Sheet>
        </div>
      )}
    </ProviderPage>
  );
}
