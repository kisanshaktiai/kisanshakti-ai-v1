import { shouldShowPermissionIntro } from '@/services/permissionLedger';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { RadioGroup } from '@/components/ui/radio-group';
import { useLanguageStore } from '@/stores/languageStore';
import { useTenant } from '@/contexts/TenantContext';
import { useAuthFlowStore } from '@/stores/authFlowStore';
import { Globe } from 'lucide-react';
import { EntryFrame, ENTRY_PRIMARY } from '@/living/EntryFrame';
import { AppHeader } from '@/components/language/AppHeader';
import { LocationDetector } from '@/components/language/LocationDetector';
import { LanguageCard } from '@/components/language/LanguageCard';
import { LanguageConfirmDialog } from '@/components/language/LanguageConfirmDialog';

const stateLanguages: Record<string, string[]> = {
  'Andhra Pradesh': ['te', 'hi', 'en'],
  'Arunachal Pradesh': ['en', 'hi'],
  'Assam': ['as', 'bn', 'hi', 'en'],
  'Bihar': ['hi', 'ur', 'en'],
  'Chhattisgarh': ['hi', 'en'],
  'Goa': ['mr', 'hi', 'en'],
  'Gujarat': ['gu', 'hi', 'en'],
  'Haryana': ['hi', 'pa', 'en'],
  'Himachal Pradesh': ['hi', 'pa', 'en'],
  'Jharkhand': ['hi', 'bn', 'en'],
  'Karnataka': ['kn', 'en', 'hi'],
  'Kerala': ['ml', 'en', 'hi'],
  'Madhya Pradesh': ['hi', 'en'],
  'Maharashtra': ['mr', 'hi', 'en'],
  'Manipur': ['en', 'hi'],
  'Meghalaya': ['en', 'hi'],
  'Mizoram': ['en', 'hi'],
  'Nagaland': ['en', 'hi'],
  'Odisha': ['or', 'hi', 'en'],
  'Punjab': ['pa', 'hi', 'en'],
  'Rajasthan': ['hi', 'en'],
  'Sikkim': ['en', 'hi'],
  'Tamil Nadu': ['ta', 'en', 'hi'],
  'Telangana': ['te', 'en', 'hi'],
  'Tripura': ['bn', 'en', 'hi'],
  'Uttar Pradesh': ['hi', 'ur', 'en'],
  'Uttarakhand': ['hi', 'en'],
  'West Bengal': ['bn', 'hi', 'en'],
  'Delhi': ['hi', 'pa', 'ur', 'en'],
  'default': ['hi', 'en']
};

export default function LanguageSelection() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { availableLanguages, setLanguage, fetchLanguages } = useLanguageStore();
  const { refetch: fetchTenant } = useTenant();
  const [selectedLanguage, setSelectedLanguage] = useState<string>('');
  const [userState, setUserState] = useState<string>('');
  const [sortedLanguages, setSortedLanguages] = useState(availableLanguages);
  const [hasDetectedLocation, setHasDetectedLocation] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      await fetchTenant();
      await fetchLanguages();
    };
    loadData();
  }, []);

  const handleLocationDetected = (state: string, district: string) => {
    setUserState(state);
    setHasDetectedLocation(true);
    sortLanguagesByState(state);
  };

  const sortLanguagesByState = (state: string) => {
    const preferredOrder = stateLanguages[state] || stateLanguages.default;
    const sorted = [...availableLanguages].sort((a, b) => {
      const aIndex = preferredOrder.indexOf(a.code);
      const bIndex = preferredOrder.indexOf(b.code);
      if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;
      return 0;
    });
    setSortedLanguages(sorted);
  };

  const { markLanguageSelected, setStep } = useAuthFlowStore();
  
  const openConfirm = (code?: string) => {
    const target = code ?? selectedLanguage;
    if (target) {
      setSelectedLanguage(target);
      setConfirmOpen(true);
    }
  };

  const handleContinue = () => {
    if (selectedLanguage) {
      setLanguage(selectedLanguage);
      i18n.changeLanguage(selectedLanguage);
      localStorage.setItem('hasSelectedLanguage', 'true');
      markLanguageSelected();
      setStep('mobile');
      setConfirmOpen(false);
      // First-run: send through the standard permission onboarding before auth.
      // Shown once per device, and skipped when the system already holds every answer.
      shouldShowPermissionIntro()
        .catch(() => true)
        .then((show) => navigate(show ? '/permissions' : '/auth'));
    }
  };

  return (
    <>
      <EntryFrame
        icon={Globe}
        title={t('languageSelect.title')}
        subtitle={t('languageSelect.subtitle')}
        brand={<AppHeader />}
        note={<div className="flex"><LocationDetector onLocationDetected={handleLocationDetected} /></div>}
        footer={(
          <Button
            onClick={() => openConfirm()}
            disabled={!selectedLanguage}
            className={ENTRY_PRIMARY}
          >
            {t('languageSelect.continue')}
            {selectedLanguage && (
              <span className="ms-2 text-base font-medium opacity-90">
                ({sortedLanguages.find(l => l.code === selectedLanguage)?.nativeName})
              </span>
            )}
          </Button>
        )}
      >
        <RadioGroup
          value={selectedLanguage}
          onValueChange={(code) => openConfirm(code)}
          className="space-y-3"
          aria-label={t('languageSelect.groupLabel')}
        >
          {sortedLanguages.map((lang, index) => (
            <LanguageCard
              key={lang.code}
              code={lang.code}
              nativeName={lang.nativeName}
              englishName={lang.name}
              isSelected={selectedLanguage === lang.code}
              isRecommended={index === 0 && hasDetectedLocation && userState && userState !== 'default'}
              index={index}
              onSelect={(code) => openConfirm(code)}
            />
          ))}
        </RadioGroup>
      </EntryFrame>

      <LanguageConfirmDialog
        open={confirmOpen && !!selectedLanguage}
        onOpenChange={setConfirmOpen}
        langCode={selectedLanguage}
        nativeName={sortedLanguages.find(l => l.code === selectedLanguage)?.nativeName || ''}
        englishName={sortedLanguages.find(l => l.code === selectedLanguage)?.name || ''}
        onConfirm={handleContinue}
      />
    </>
  );
}