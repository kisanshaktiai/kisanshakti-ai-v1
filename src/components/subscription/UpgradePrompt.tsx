import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Lock, ArrowRight } from 'lucide-react';

interface UpgradePromptProps {
  feature?: string;
  title?: string;
  description?: string;
}

/**
 * Friendly upgrade prompt shown when a feature is gated by SubscriptionGate.
 * Used as fallback inside <SubscriptionGate fallback={<UpgradePrompt />}>.
 */
export function UpgradePrompt({ feature, title, description }: UpgradePromptProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-4 rounded-3xl border border-border bg-card p-5 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <Lock className="h-6 w-6" aria-hidden />
        </span>

        <div className="space-y-1">
          <h3 className="text-lg font-bold text-foreground">{title ?? t('profile.subscription.locked_title')}</h3>
          <p className="text-sm text-muted-foreground">{description ?? t('profile.subscription.locked_body')}</p>
          {feature && <p className="lf-cap pt-1 font-mono text-muted-foreground">{feature}</p>}
        </div>

        <Button className="h-12 w-full gap-2 rounded-full text-base font-semibold" onClick={() => navigate('/app/subscription')}>
          {t('profile.subscription.view_plans')}
          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
