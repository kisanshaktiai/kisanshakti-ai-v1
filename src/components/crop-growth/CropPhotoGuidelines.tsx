import React from 'react';
import { 
  Camera, Sun, Ruler, Leaf, CheckCircle2, XCircle, 
  Image as ImageIcon, Info, Lightbulb
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

interface CropPhotoGuidelinesProps {
  collapsed?: boolean;
  className?: string;
}

export function CropPhotoGuidelines({ collapsed = true, className }: CropPhotoGuidelinesProps) {
  const { t } = useTranslation();

  // Wording lives in the language files (cropGrowth.photoTips), so every language the app adds gets it.
  const tips = [
    { icon: Sun, text: t('cropGrowth.photoTips.tip1') },
    { icon: Ruler, text: t('cropGrowth.photoTips.tip2') },
    { icon: Leaf, text: t('cropGrowth.photoTips.tip3') },
    { icon: Camera, text: t('cropGrowth.photoTips.tip4') },
    { icon: ImageIcon, text: t('cropGrowth.photoTips.tip5') },
  ];
  const content = {
    title: t('cropGrowth.photoTips.title'),
    tips,
    avoid: [1, 2, 3, 4].map((n) => t(`cropGrowth.photoTips.avoid${n}`)),
    proTip: t('cropGrowth.photoTips.proTip'),
  };

  return (
    <Card className={cn("border-primary/20 bg-primary/5", className)}>
      <Accordion type="single" collapsible defaultValue={collapsed ? undefined : "guidelines"}>
        <AccordionItem value="guidelines" className="border-none">
          <AccordionTrigger className="px-4 py-3 hover:no-underline">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Lightbulb className="h-4 w-4 text-primary" />
              {content.title}
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-4 pb-4">
            <div className="space-y-4">
              {/* Good practices */}
              <div className="space-y-2">
                {content.tips.map((tip, idx) => {
                  const Icon = tip.icon;
                  return (
                    <div key={idx} className="flex items-start gap-2 text-sm">
                      <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>{tip.text}</span>
                    </div>
                  );
                })}
              </div>

              {/* What to avoid */}
              <div className="pt-2 border-t border-border/50">
                <p className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1">
                  <XCircle className="h-3 w-3 text-destructive" />
                  {t('cropGrowth.photoTips.avoidLabel')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {content.avoid.map((item, idx) => (
                    <Badge key={idx} variant="outline" className="text-xs font-normal text-destructive/80 border-destructive/30">
                      {item}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Pro tip */}
              <div className="bg-primary/10 rounded-lg p-3 border border-primary/20">
                <div className="flex items-start gap-2">
                  <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <p className="text-xs text-foreground">{content.proTip}</p>
                </div>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </Card>
  );
}
