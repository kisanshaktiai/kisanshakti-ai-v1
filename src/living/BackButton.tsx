import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import './living.css';

/**
 * The one back button for inner pages: a round button with an arrow.
 * It goes to the page the farmer came from; when the page was opened
 * directly (a link, a notification) it goes to `fallback` instead.
 */
export function BackButton({ fallback = '/app/all', className }: { fallback?: string; className?: string }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const goBack = () => {
    const index = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (index > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  };
  return (
    <button type="button" onClick={goBack} aria-label={t('common.back')}
      className={cn('lf-round shrink-0 border border-border bg-card text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}>
      <ArrowLeft size={20} aria-hidden className="rtl:rotate-180" />
    </button>
  );
}
