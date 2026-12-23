import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Droplets, Gauge, Pencil, Plus, TriangleAlert } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import '@/living/living.css';
import { useToast } from '@/hooks/use-toast';
import { useLandIrrigationSetup } from '@/hooks/useLandIrrigationSetup';
import {
  formFromRow, MODE_FIELDS, patchFromForm, PUMP_FIELDS,
  type DeliveryMode, type FormField, type IrrigationForm,
} from '@/lib/irrigationSetupForm';

const MODES: readonly DeliveryMode[] = ['emitters', 'rain_pipe', 'open'];
const WHOLE_NUMBER_FIELDS: readonly FormField[] = ['emitterCount', 'sections'];

/**
 * The farmer's own irrigation system for this land. What he enters here is
 * what turns "litres needed" into "how long to run it"; with nothing entered
 * the app shows litres only and never an assumed run time.
 */
export function IrrigationSystemCard({ landId }: { landId: string }) {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const { query, save } = useLandIrrigationSetup(landId);
  const [form, setForm] = useState<IrrigationForm | null>(null);
  const [badFields, setBadFields] = useState<FormField[]>([]);

  const output = query.data?.output;
  // Indian grouping, with the same digits the farmer types into the boxes below.
  const number = (n: number) => n.toLocaleString(`${i18n.language || 'en'}-IN-u-nu-latn`);
  // A reason the server gives is shown only when this screen has words for it.
  const notes = (output?.reasons ?? [])
    .map((reason) => t(`lands.irrigation_system.reasons.${reason}`, { defaultValue: '' }))
    .filter(Boolean);
  const startEdit = () => { setBadFields([]); setForm(formFromRow(query.data?.setup ?? null)); };
  const setField = (field: FormField, value: string) => {
    setForm((f) => (f ? { ...f, [field]: value } : f));
    setBadFields((b) => b.filter((x) => x !== field));
  };
  const submit = () => {
    if (!form) return;
    const result = patchFromForm(form);
    if ('badFields' in result) { setBadFields(result.badFields); return; }
    save.mutate(result.patch, {
      onSuccess: () => { setForm(null); toast({ title: t('lands.irrigation_system.saved') }); },
      onError: () => toast({ title: t('lands.irrigation_system.save_failed'), variant: 'destructive' }),
    });
  };

  // The same surfaces, text sizes and touch height as the rest of the land page.
  const tap = { minHeight: 'var(--lf-tap)' } as const;
  const solid = 'lf-lab flex items-center justify-center gap-2 rounded-full bg-primary px-4 text-primary-foreground disabled:opacity-60';
  const quiet = 'lf-lab flex items-center justify-center gap-2 rounded-full border border-border bg-card px-4 text-foreground disabled:opacity-60';

  const field = (name: FormField) => {
    const bad = badFields.includes(name);
    return (
      <div key={name}>
        <Label htmlFor={`irrigation-${name}`} className="lf-cap text-muted-foreground">
          {t(`lands.irrigation_system.fields.${name}`)}
        </Label>
        <Input
          id={`irrigation-${name}`}
          value={form?.[name] ?? ''}
          onChange={(e) => setField(name, e.target.value)}
          inputMode={WHOLE_NUMBER_FIELDS.includes(name) ? 'numeric' : 'decimal'}
          aria-invalid={bad}
          className={cn('mt-1 h-12 rounded-2xl lf-lab', bad && 'border-destructive focus-visible:ring-destructive')}
        />
        {bad && <p className="lf-cap mt-1 text-destructive">{t('lands.irrigation_system.error_number')}</p>}
      </div>
    );
  };

  return (
    <section className="rounded-[var(--lf-r)] border border-border bg-card" style={{ padding: 'clamp(12px, 3.6vw, 18px)' }}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="lf-head flex min-w-0 items-center gap-2">
          <Droplets size={20} className="shrink-0 text-primary" aria-hidden />
          <span className="min-w-0" style={{ overflowWrap: 'anywhere' }}>{t('lands.irrigation_system.title')}</span>
        </h2>
        {!form && query.data && (
          <button type="button" onClick={startEdit} className={cn(query.data.setup ? quiet : solid, 'shrink-0')} style={tap}>
            {query.data.setup ? <Pencil size={18} aria-hidden /> : <Plus size={20} aria-hidden />}
            {t(query.data.setup ? 'lands.irrigation_system.edit' : 'lands.irrigation_system.add')}
          </button>
        )}
      </div>

      <div className="mt-2 flex flex-col gap-3">
        {query.isLoading && <Skeleton className="h-20 w-full rounded-2xl" />}
        {query.isError && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-3 py-2">
            <p className="lf-cap text-muted-foreground">{t('lands.irrigation_system.load_failed')}</p>
            <button type="button" onClick={() => query.refetch()} className={cn(quiet, 'shrink-0')} style={tap}>
              {t('lands.irrigation_system.retry')}
            </button>
          </div>
        )}

        {!form && output && (
          output.flowLph !== null ? (
            <div className="rounded-2xl bg-muted px-3 py-3">
              <p className="lf-cap flex items-center gap-1.5 text-muted-foreground">
                <Gauge size={16} className="shrink-0 text-primary" aria-hidden />{t('lands.irrigation_system.output_label')}
              </p>
              <p className="lf-head mt-1" style={{ overflowWrap: 'anywhere' }}>
                {t('lands.irrigation_system.output_value', { litres: number(output.flowLph) })}
              </p>
              {output.basis && <p className="lf-cap mt-1 text-muted-foreground">{t(`lands.irrigation_system.basis.${output.basis}`)}</p>}
              {output.emitterCount !== null && (
                <p className="lf-cap text-muted-foreground">{t('lands.irrigation_system.output_emitters', { count: number(output.emitterCount) })}</p>
              )}
              {output.sections > 1 && (
                <p className="lf-cap text-muted-foreground">{t('lands.irrigation_system.output_sections', { count: number(output.sections) })}</p>
              )}
            </div>
          ) : (
            <p className="lf-lab font-normal text-muted-foreground">{t('lands.irrigation_system.intro')}</p>
          )
        )}
        {!form && notes.map((note) => (
          <p key={note} className="lf-cap flex items-start gap-2 rounded-2xl bg-warning/10 px-3 py-2 text-foreground">
            <TriangleAlert size={16} className="mt-1 shrink-0 text-warning" aria-hidden />
            <span>{note}</span>
          </p>
        ))}

        {form && (
          <div className="flex flex-col gap-4">
            <fieldset>
              <legend className="lf-lab">{t('lands.irrigation_system.mode_question')}</legend>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {MODES.map((mode) => (
                  <button
                    key={mode} type="button" aria-pressed={form.mode === mode}
                    onClick={() => { setBadFields([]); setForm({ ...form, mode }); }}
                    className={cn(
                      'lf-lab rounded-2xl border px-4 py-2 text-start',
                      form.mode === mode ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-background font-normal text-muted-foreground',
                    )}
                    style={tap}
                  >
                    {t(`lands.irrigation_system.modes.${mode}`)}
                  </button>
                ))}
              </div>
            </fieldset>

            {MODE_FIELDS[form.mode].length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{MODE_FIELDS[form.mode].map(field)}</div>
            )}
            {form.mode === 'emitters' && <p className="lf-cap text-muted-foreground">{t('lands.irrigation_system.count_hint')}</p>}

            <div className="flex flex-col gap-3 rounded-2xl bg-muted px-3 py-3">
              <p className="lf-lab">{t('lands.irrigation_system.pump_title')}</p>
              <p className="lf-cap text-muted-foreground">{t('lands.irrigation_system.pump_hint')}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{PUMP_FIELDS.map(field)}</div>
            </div>

            <p className="lf-cap text-muted-foreground">{t('lands.irrigation_system.optional_note')}</p>
            <div className="flex gap-2">
              <button type="button" disabled={save.isPending} onClick={() => setForm(null)} className={cn(quiet, 'flex-1')} style={tap}>
                {t('lands.irrigation_system.cancel')}
              </button>
              <button type="button" disabled={save.isPending} onClick={submit} className={cn(solid, 'flex-1')} style={tap}>
                {t(save.isPending ? 'lands.irrigation_system.saving' : 'lands.irrigation_system.save')}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
