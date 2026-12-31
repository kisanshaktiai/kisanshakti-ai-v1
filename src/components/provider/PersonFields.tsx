import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Field, INPUT_CLASS } from '@/components/provider/ProviderUi';
import type { PersonDraft } from '@/lib/creditText';


/** Name, number and village of a person in the credit book. Only the name is needed. */
export function PersonFields({ value, onChange, disabled }: { value: PersonDraft; onChange: (next: PersonDraft) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <Field label={t('provider.credit.person.name')} htmlFor="credit-name">
        <Input id="credit-name" value={value.name} maxLength={80} autoComplete="off" onChange={(e) => onChange({ ...value, name: e.target.value })} className={INPUT_CLASS} disabled={disabled} />
      </Field>
      <Field label={t('provider.credit.person.mobile')} htmlFor="credit-mobile" hint={t('provider.credit.person.mobileHint')}>
        <Input id="credit-mobile" type="tel" inputMode="tel" value={value.mobile} maxLength={16} autoComplete="off" onChange={(e) => onChange({ ...value, mobile: e.target.value })} className={INPUT_CLASS} disabled={disabled} />
      </Field>
      <Field label={t('provider.credit.person.village')} htmlFor="credit-village">
        <Input id="credit-village" value={value.village} maxLength={80} autoComplete="off" onChange={(e) => onChange({ ...value, village: e.target.value })} className={INPUT_CLASS} disabled={disabled} />
      </Field>
    </div>
  );
}
