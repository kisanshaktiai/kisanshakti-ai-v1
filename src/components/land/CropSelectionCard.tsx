import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  ChevronRight, 
  ChevronLeft, 
  Check, 
  Search, 
  Sparkles, 
  Wheat, 
  TreePine,
  X,
  Loader2
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { CropImage } from '@/components/crops/CropImage';
import { useTranslation } from 'react-i18next';

interface CropGroup {
  id: string;
  group_name: string;
  group_name_hi?: string;
  group_name_mr?: string;
  group_icon: string;
  display_order: number;
}

interface Crop {
  id: string;
  label: string;
  label_local?: string;
  label_hi?: string;
  label_mr?: string;
  icon?: string;
  season?: string;
  crop_group_id: string;
  is_popular?: boolean;
}

interface CropSelectionCardProps {
  label: string;
  value?: string;
  cropId?: string;
  onSelect: (cropId: string, cropName: string) => void;
  icon?: React.ReactNode;
  variant?: 'current' | 'previous';
  className?: string;
}

export function CropSelectionCard({ 
  label, 
  value, 
  cropId,
  onSelect, 
  icon,
  variant = 'current',
  className 
}: CropSelectionCardProps) {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<'groups' | 'crops'>('groups');
  const [groups, setGroups] = useState<CropGroup[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<CropGroup | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Helper to display localized crop name
  const displayCropName = (crop: Crop) => {
    if (i18n.language === 'hi' && crop.label_hi) return crop.label_hi;
    if (i18n.language === 'mr' && crop.label_mr) return crop.label_mr;
    return crop.label;
  };

  // Helper to display localized group name
  const displayGroupName = (group: CropGroup) => {
    if (i18n.language === 'hi' && group.group_name_hi) return group.group_name_hi;
    if (i18n.language === 'mr' && group.group_name_mr) return group.group_name_mr;
    return group.group_name;
  };

  useEffect(() => {
    if (isOpen && groups.length === 0) {
      loadCropGroups();
    }
  }, [isOpen]);

  const loadCropGroups = async () => {
    setLoading(true);
    try {
      const { data } = await supabase
        .from('crop_groups')
        .select('id, group_name, group_name_hi, group_name_mr, group_icon, display_order')
        .eq('is_active', true)
        .order('display_order');
      
      setGroups(data || []);
    } catch (err) {
      console.error('Error loading crop groups:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadCrops = async (group: CropGroup) => {
    setLoading(true);
    setCrops([]);
    
    try {
      const { data } = await supabase
        .from('crops')
        .select('id, label, label_hi, label_mr, icon, season, crop_group_id, display_order')
        .eq('crop_group_id', group.id)
        .eq('is_active', true)
        .order('display_order');
      
      const processedCrops = (data || []).map(crop => ({
        ...crop,
        is_popular: ['rice', 'wheat', 'cotton', 'sugarcane'].includes(crop.label.toLowerCase())
      }));
      
      setCrops(processedCrops);
      setStep('crops');
    } catch (err) {
      console.error('Error loading crops:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGroupSelect = (group: CropGroup) => {
    setSelectedGroup(group);
    loadCrops(group);
  };

  const handleCropSelect = (crop: Crop) => {
    const localizedName = displayCropName(crop);
    onSelect(crop.id, localizedName);
    handleClose();
  };

  const handleBack = () => {
    setStep('groups');
    setSelectedGroup(null);
    setCrops([]);
    setSearchQuery('');
  };

  const handleClose = () => {
    setIsOpen(false);
    setStep('groups');
    setSelectedGroup(null);
    setCrops([]);
    setSearchQuery('');
  };

  const filteredCrops = crops.filter(crop => 
    crop.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (crop.label_hi && crop.label_hi.toLowerCase().includes(searchQuery.toLowerCase())) ||
    (crop.label_mr && crop.label_mr.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <>
      {/* Selection row: opens the full-screen crop chooser */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={cn(
          "flex min-h-[64px] w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left transition-colors",
          value ? "border-primary bg-primary/10" : "border-border",
          className
        )}
      >
        <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", value ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>
          {icon || (variant === 'current' ? <Wheat className="h-5 w-5" aria-hidden /> : <TreePine className="h-5 w-5" aria-hidden />)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="lf-cap block text-muted-foreground">{label}</span>
          <span className={cn("block truncate text-base", value ? "font-bold text-foreground" : "text-muted-foreground")}>
            {value || t('lands.wizard.tap_to_select')}
          </span>
        </span>
        {value ? <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden /> : <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden />}
      </button>

      {/* Full Screen Crop Selector Overlay */}
      <>
        {isOpen && (
          <div
            className="fixed inset-0 z-50 bg-background"
          >
            {/* Header */}
            <div className="sticky top-0 z-10 bg-background border-b border-border/50 px-4 py-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {step === 'crops' ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleBack}
                      className="h-10 w-10 rounded-2xl"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleClose}
                      className="h-10 w-10 rounded-2xl"
                    >
                      <X className="h-5 w-5" />
                    </Button>
                  )}
                  <div>
                    <h2 className="text-lg font-bold">
                      {step === 'groups' ? label : (
                        <span className="flex items-center gap-2">
                          <span className="text-xl">{selectedGroup?.group_icon}</span>
                          {selectedGroup && displayGroupName(selectedGroup)}
                        </span>
                      )}
                    </h2>
                    <p className="lf-cap text-muted-foreground">
                      {step === 'groups' 
                        ? t('lands.wizard.select_crop_category')
                        : t('lands.wizard.select_crop')
                      }
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Search (only in crops step) */}
            {step === 'crops' && (
              <div className="px-4 py-3 border-b border-border/30">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={t('lands.wizard.search_crops')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 h-12 rounded-2xl bg-muted/30 border-border/50"
                  />
                </div>
              </div>
            )}

            {/* Content */}
            <ScrollArea className="h-[calc(100dvh-120px)]">
              {loading && (groups.length === 0 || crops.length === 0) ? (
                <div className="flex items-center justify-center py-20">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              ) : step === 'groups' ? (
                /* Group Selection Grid */
                <div 
                  className="grid grid-cols-3 gap-3 p-4"
                >
                  {groups.map((group, index) => (
                    <button
                      type="button"
                      key={group.id}
                      onClick={() => handleGroupSelect(group)}
                      className={cn(
                        "relative aspect-square",
                        "bg-background",
                        "rounded-2xl border border-border",
                        "transition-colors",
                        "flex flex-col items-center justify-center gap-2",
                        "p-3 group"
                      )}
                    >
                      <span 
                        className="text-3xl sm:text-4xl"
                      >
                        {group.group_icon}
                      </span>
                      <span className="lf-cap font-semibold text-center text-foreground/80 group-hover:text-foreground leading-tight">
                        {displayGroupName(group)}
                      </span>
                      <ChevronRight className="absolute bottom-2 right-2 w-4 h-4 text-muted-foreground/50 group-hover:text-primary transition-colors" />
                    </button>
                  ))}
                </div>
              ) : (
                /* Crop Selection Grid */
                <div 
                  className="grid grid-cols-3 gap-3 p-4"
                >
                  {filteredCrops.map((crop, index) => {
                    const isSelected = cropId === crop.id;
                    
                    return (
                      <button
                        type="button"
                        key={crop.id}
                        onClick={() => handleCropSelect(crop)}
                        className={cn(
                          "relative p-3",
                          "bg-background",
                          isSelected 
                            ? "border-primary bg-primary/10" 
                            : "border-border",
                          "rounded-2xl border",
                          "transition-colors",
                          "flex flex-col items-center gap-2",
                          "min-h-[110px] group"
                        )}
                      >
                        {/* Selection indicator */}
                        {isSelected && (
                          <div
                            className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary flex items-center justify-center"
                          >
                            <Check className="w-3 h-3 text-primary-foreground" />
                          </div>
                        )}
                        
                        <CropImage thumbOnly cropId={crop.id} cropName={crop.label} fallbackIcon={crop.icon} className="h-11 w-11 sm:h-14 sm:w-14 text-lg sm:text-xl border border-border/60" />
                        
                        <div className="text-center space-y-0.5">
                          <p className={cn(
                            "lf-cap font-semibold leading-tight",
                            isSelected ? "text-primary" : "text-foreground/80"
                          )}>
                            {displayCropName(crop)}
                          </p>
                          {crop.label !== displayCropName(crop) && (
                            <p className="lf-cap text-muted-foreground leading-tight">
                              {crop.label}
                            </p>
                          )}
                        </div>
                        
                        {/* Badges */}
                        {crop.is_popular && (
                          <Badge variant="secondary" className="lf-cap px-1.5 py-0 bg-warning/20 text-foreground border-warning/30">
                            <Sparkles className="w-2 h-2 mr-0.5" />
                            {t('lands.wizard.popular')}
                          </Badge>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>
        )}
      </>
    </>
  );
}
