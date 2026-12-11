import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, CheckCircle } from 'lucide-react';
import { BackButton } from '@/living/BackButton';

export default function Advisory() {
  const { t } = useTranslation();

  const advisories = [
    {
      title: t('advisory.irrigation_title'),
      content: t('advisory.irrigation_content'),
      type: 'info',
      date: t('advisory.time_2h_ago'),
    },
    {
      title: t('advisory.pest_alert_title'),
      content: t('advisory.pest_alert_content'),
      type: 'warning',
      date: t('advisory.time_5h_ago'),
    },
    {
      title: t('advisory.market_update_title'),
      content: t('advisory.market_update_content'),
      type: 'success',
      date: t('advisory.time_1d_ago'),
    },
  ];

  return (
    <div className="p-4 space-y-4">
      <div className="lf-pagebar flex items-center gap-2">
        <BackButton />
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold text-foreground">{t('nav.advisory')}</h1>
      </div>
      
      <div className="space-y-4">
        {advisories.map((advisory, index) => (
          <Card key={index}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  {advisory.type === 'warning' ? (
                    <AlertCircle className="w-5 h-5 text-destructive" />
                  ) : (
                    <CheckCircle className="w-5 h-5 text-success" />
                  )}
                  {advisory.title}
                </CardTitle>
                <span className="text-xs text-muted-foreground">{advisory.date}</span>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{advisory.content}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}