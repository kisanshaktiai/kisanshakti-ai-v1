import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { formatFarmerDate } from '@/lib/dateFormat';
import { cn } from '@/lib/utils';

interface DateFieldProps {
  value?: Date;
  onChange: (date: Date) => void;
  /** Shown in the field when no date is chosen yet. */
  placeholder: string;
  /** Title of the sheet the calendar opens in (what the date is for). */
  title: string;
  /** The caller's own rule for which days can be picked; unchanged by this field. */
  disabled?: (date: Date) => boolean;
  /** Month the calendar opens on when no date is chosen. */
  defaultMonth?: Date;
  /** Warning edge, e.g. a back-dated sowing. */
  warn?: boolean;
  id?: string;
  className?: string;
}

/**
 * The Living Farm date field: a round pill like the land picker that shows the date in the farmer's language
 * (Latin digits), and a bottom sheet with the calendar, like the land picker sheet. Choosing a day closes the sheet.
 * Month and weekday names follow the app language through Intl, the same way formatFarmerDate does.
 */
export function DateField({ value, onChange, placeholder, title, disabled, defaultMonth, warn, id, className }: DateFieldProps) {
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const lang = (i18n.language || 'en').toLowerCase();
  const formatters = useMemo(() => {
    const locale = `${lang}-IN-u-nu-latn`;
    const month = (() => { try { return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }); } catch { return null; } })();
    const week = (() => { try { return new Intl.DateTimeFormat(locale, { weekday: 'narrow' }); } catch { return null; } })();
    return {
      formatCaption: (d: Date) => month?.format(d) ?? d.toLocaleDateString(),
      formatWeekdayName: (d: Date) => week?.format(d) ?? '',
    };
  }, [lang]);

  return (
    <>
      <button
        type="button"
        id={id}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={cn('lf-landsel w-full', warn && 'border-warning/60', className)}
        style={{ flex: 'none' }}
      >
        <CalendarDays size={20} aria-hidden className="shrink-0 text-primary" />
        <span className={cn(!value && 'font-medium text-muted-foreground')} style={{ fontVariantNumeric: 'tabular-nums' }}>
          {value ? formatFarmerDate(value, lang) : placeholder}
        </span>
        <ChevronDown size={18} aria-hidden className="shrink-0 text-muted-foreground" />
      </button>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader><DrawerTitle className="lf-head">{title}</DrawerTitle></DrawerHeader>
          <div className="flex justify-center px-4" style={{ paddingBottom: 'calc(1rem + var(--safe-bottom))' }}>
            <div className="rounded-[var(--lf-r)] border border-border bg-card">
              <Calendar
                mode="single"
                selected={value}
                defaultMonth={value ?? defaultMonth}
                formatters={formatters}
                onSelect={(d) => { if (!d) return; onChange(d); setOpen(false); }}
                disabled={disabled}
                initialFocus
              />
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
