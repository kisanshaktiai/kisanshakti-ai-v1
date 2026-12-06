/**
 * AnchorClarificationCard — one-time "we need one date from you" card shown when
 * `check_germination_gate` / `resolve_germination_anchor` reports
 * `needs_farmer_clarification` with reason `ambiguous_nursery_vs_transplant_dates`.
 *
 * Submitting writes lands.last_sowing_date and calls enforce_germination_gate.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CalendarDays } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { formatFarmerDate } from '@/lib/dateFormat';
import { AnchorClarification } from '@/hooks/useAnchorClarification';

interface Props {
  item: AnchorClarification;
  onSubmit: (landId: string, sowingDate: string) => Promise<void>;
}

function fmt(d: string | null, language: string): string {
  if (!d) return '—';
  // The app's own date style in the farmer's language, not the browser's.
  return formatFarmerDate(new Date(`${d.slice(0, 10)}T00:00:00`), language);
}

export function AnchorClarificationCard({ item, onSubmit }: Props) {
  const { t, i18n } = useTranslation();
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!date) return;
    setSaving(true);
    try {
      await onSubmit(item.land_id, date);
      toast({
        description: t('anchor.clarify.saved', {
          defaultValue: 'Thanks — we updated the sowing date.',
        }),
      });
    } catch (e) {
      console.error('[anchor] clarification submit failed', e);
      toast({
        variant: 'destructive',
        description: t('anchor.clarify.failed', {
          defaultValue: 'Could not save the date. Please try again.',
        }),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mb-3 rounded-[var(--lf-r)] border border-warning/40 bg-warning/5 p-3">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-warning/15 text-warning">
          <CalendarDays className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="flex-1 min-w-0">
          {item.land_name && (
            <div className="lf-lab text-foreground">{item.land_name}</div>
          )}
          <p className="text-sm text-muted-foreground">
            {t('anchor.clarify.body', {
              defaultValue:
                'We have your transplanting date as {{transplant}} but your sowing date as {{sowing}}. When did you sow the nursery?',
              transplant: fmt(item.transplant_date, i18n.language),
              sowing: fmt(item.sowing_date, i18n.language),
            })}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={date}
              max={item.transplant_date?.slice(0, 10)}
              onChange={(e) => setDate(e.target.value)}
              className="h-12 min-w-[9rem] flex-1 rounded-2xl text-base"
            />
            <Button className="h-12 rounded-full px-6 text-base font-bold" disabled={!date || saving} onClick={handleSubmit}>
              {t('common.save', { defaultValue: 'Save' })}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
