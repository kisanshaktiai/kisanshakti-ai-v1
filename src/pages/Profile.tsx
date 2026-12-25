import { useTranslation } from 'react-i18next';
import { useState, useEffect } from 'react';
import type { ElementType } from 'react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/authStore';
import { farmerAuthService, isMultiRoleEnabled } from '@/services/farmerAuthService';
import {
  Phone,
  MapPin,
  LogOut,
  Pencil,
  Droplets,
  Tractor,
  Package,
  Users,
  Bell,
  Sprout,
  LandPlot,
  Check,
  ChevronRight,
} from 'lucide-react';
import { TTSSettingsPanel } from '@/components/tts';
import { PageShell } from '@/components/layout/PageShell';
import { useNavigate } from 'react-router-dom';
import { SyncStatus } from '@/components/sync/SyncStatus';
import { AvatarUpload } from '@/components/profile/AvatarUpload';
import { IconTile, SectionCard, SettingsGroup, SettingsRow, sectionCardClass } from '@/components/profile/SettingsList';
import { cn } from '@/lib/utils';
import { SubscriptionCard } from '@/components/subscription/SubscriptionCard';
import { useLocalizedPlace } from '@/hooks/useLocalizedPlace';
import { useCropNames } from '@/hooks/useCropNames';
import { formatFarmerDate } from '@/lib/dateFormat';
import { BackButton } from '@/living/BackButton';

// Values the Edit Profile selects save; each one already has its label in
// the profile_edit bundle (farmType<Value>, <irrigation value in lower case>).
const FARM_TYPE_VALUES = ['Small', 'Medium', 'Large', 'Commercial'];
const IRRIGATION_VALUES = ['drip', 'sprinkler', 'canal', 'tubewell', 'rainfed'];

/** One large number with its unit and what it counts. */
function BigFact({ value, unit, label }: { value: string | number; unit: string; label: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-primary/10 px-3 py-2.5">
      <p className="flex flex-wrap items-baseline gap-x-1.5 leading-tight">
        <span className="text-2xl font-bold tabular-nums text-primary">{value}</span>
        <span className="text-sm font-semibold text-foreground">{unit}</span>
      </p>
      <p className="mt-0.5 text-sm leading-tight text-muted-foreground">{label}</p>
    </div>
  );
}

/** "Has it / does not have it" at a glance: a filled tile with a tick, or a plain one. */
function HaveTile({ icon: Icon, label, value, has }: { icon: ElementType; label: string; value: string; has: boolean }) {
  return (
    <div className={cn('relative min-w-0 rounded-2xl border px-1 py-2.5 text-center', has ? 'border-primary/50 bg-primary/10' : 'border-border bg-card')}>
      {has && (
        <span className="absolute right-1.5 top-1.5 grid h-4 w-4 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
      )}
      <Icon className={cn('mx-auto h-6 w-6', has ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
      <p className="mt-1 break-words text-sm font-semibold leading-tight text-foreground">{label}</p>
      <p className={cn('mt-0.5 break-words text-sm leading-tight', has ? 'font-semibold text-primary' : 'text-muted-foreground')}>{value}</p>
    </div>
  );
}

export default function Profile() {
  const { t, i18n } = useTranslation();
  const { join: joinPlace } = useLocalizedPlace();
  const cropNameOf = useCropNames();
  const { user, logout } = useAuthStore();
  const setUser = useAuthStore((state) => state.setUser);
  const navigate = useNavigate();
  const [analyticsData, setAnalyticsData] = useState<any>(null);

  // Fetch analytics data
  useEffect(() => {
    const fetchAnalytics = async () => {
      if (!user?.id) return;
      // The farmers table is not readable from the browser; the service
      // returns only the row behind this session.
      try {
        const { farmer } = await farmerAuthService.getFarmerProfile();
        if (farmer) setAnalyticsData(farmer);
      } catch (error) {
        console.warn('Profile analytics unavailable:', error);
      }
    };

    fetchAnalytics();
  }, [user?.id]);

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
  };

  const handleEditProfile = () => {
    navigate('/app/profile/edit');
  };

  // Show the new photo at once, the same way the Edit Profile page does.
  const handleAvatarUpdate = (url: string) => {
    if (user) {
      setUser({ ...user, avatarUrl: url });
    }
  };

  // Format location string
  const getLocation = () => {
    const s = joinPlace({ village: user?.village, taluka: user?.taluka, district: user?.district, state: user?.state });
    return s || t('profile.info.location_not_set');
  };

  // Profile completion, and the names of the fields still empty (each name is the Edit Profile label)
  const completionFields: Array<{ filled: unknown; label: string }> = [
    { filled: user?.fullName, label: t('profile_edit.fullName') },
    { filled: user?.village, label: t('profile_edit.village') },
    { filled: user?.district, label: t('profile_edit.district') },
    { filled: user?.state, label: t('profile_edit.state') },
    { filled: user?.pincode, label: t('profile_edit.pincode') },
    { filled: user?.totalLandAcres, label: t('profile.farm_info.total_land') },
    { filled: user?.primaryCrops?.length, label: t('profile.primary_crops') },
    { filled: user?.farmingExperienceYears, label: t('profile.farm_info.experience') },
    { filled: user?.farmType, label: t('profile.farm_info.farm_type') },
    { filled: user?.dateOfBirth, label: t('profile_edit.dateOfBirth') },
  ];
  const missingFields = completionFields.filter((f) => !f.filled).map((f) => f.label);
  const profileCompletion = Math.round(((completionFields.length - missingFields.length) / completionFields.length) * 100);

  // Dates in the app language (lib/dateFormat), not date-fns English.
  const formatDate = (time: number) => formatFarmerDate(new Date(time), (i18n.language || 'en').split('-')[0]);

  const formatMemberSince = (value: string) => {
    const time = new Date(value).getTime();
    if (Number.isNaN(time)) return t('profile.analytics.unknown');
    return formatDate(time);
  };

  const displayName = user?.farmerName || user?.fullName || user?.name || t('profile.role.farmer');
  const shortLocation =
    joinPlace({ village: user?.village, district: user?.district }, ['village', 'district']) ||
    t('profile.info.location_not_set');
  const crops = user?.primaryCrops && user.primaryCrops.length > 0 ? user.primaryCrops : [];

  const farmTypeLabel = !user?.farmType
    ? t('profile.farm_info.not_specified')
    : FARM_TYPE_VALUES.includes(user.farmType)
    ? t(`profile_edit.farmType${user.farmType}`)
    : t(`profile.farm_type.${user.farmType.toLowerCase()}`, user.farmType);

  const irrigationLabel = !user?.hasIrrigation
    ? t('profile.farm_info.no')
    : !user.irrigationType
    ? t('profile.farm_info.yes')
    : IRRIGATION_VALUES.includes(user.irrigationType.toLowerCase())
    ? t(`profile_edit.${user.irrigationType.toLowerCase()}`)
    : user.irrigationType;

  return (
    <PageShell padding="none" spacing="none">
      {/* The top row sits level with the floating buttons (as on Schemes), so no empty band above it;
          the shell already clears the bottom bar, so nothing is added under the last row. */}
      <div className="mx-auto w-full max-w-2xl animate-fade-in space-y-3 lg:grid lg:max-w-5xl lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0" style={{ padding: '12px var(--lf-gut) 0' }}>
        {/* ── Column 1: who the farmer is ─────────────────────────────── */}
        <div className="space-y-3">
          <div className="lf-pagebar flex min-h-[var(--lf-tap)] items-center gap-3">
            <BackButton />
            <p className="lf-head min-w-0 flex-1 truncate text-foreground">{t('nav.profile')}</p>
          </div>
          {/* Identity: who this is, on the card surface */}
          <section className={cn(sectionCardClass, 'p-4')}>
            <div className="flex items-center gap-3">
              <AvatarUpload
                currentAvatarUrl={user?.avatarUrl}
                onAvatarUpdate={handleAvatarUpdate}
                size="lg"
                editable={true}
              />
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 lf-cap font-semibold text-primary">
                  <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('profile.role.farmer')}
                </span>
                <h1 className="mt-1 line-clamp-2 break-words text-xl font-bold leading-tight text-foreground">{displayName}</h1>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="sr-only">{t('profile.info.phone')}: </span>
                  <span className="font-medium tabular-nums">{user?.phone || t('profile.info.not_set')}</span>
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="sr-only">{t('profile.info.location')}: </span>
                  <span className="min-w-0 truncate font-medium">{shortLocation}</span>
                </p>
              </div>
            </div>

            {/* What is still empty, by name — shown only while something is missing */}
            {profileCompletion < 100 && (
              <button
                type="button"
                onClick={handleEditProfile}
                className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-warning/60 bg-warning/15 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-full"
                  style={{ background: `conic-gradient(hsl(var(--warning)) ${profileCompletion}%, hsl(var(--border)) 0)` }}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={profileCompletion}
                  aria-label={t('profile.completion.label')}
                >
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-card lf-cap font-bold tabular-nums text-foreground">{profileCompletion}%</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold leading-snug text-foreground">{t('profile.completion.to_fill')}</span>
                  <span className="mt-0.5 block break-words text-sm leading-snug text-muted-foreground">
                    {missingFields.slice(0, 3).join(' · ')}
                    {missingFields.length > 3 && <span className="font-semibold tabular-nums text-foreground"> · +{missingFields.length - 3}</span>}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-foreground" aria-hidden="true" />
              </button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={handleEditProfile}
              className="mt-3 h-12 w-full rounded-full border-primary/50 text-base font-semibold text-primary"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              {t('profile_edit.title')}
            </Button>
          </section>

          {/* Farm Details */}
          <SectionCard title={t('profile.farm_info.title')} icon={LandPlot}>
            <div className="grid grid-cols-2 gap-2">
              <BigFact value={user?.totalLandAcres || '—'} unit={user?.totalLandAcres ? t('profile.farm_info.acres') : ''} label={t('profile.farm_info.total_land')} />
              <BigFact value={user?.farmingExperienceYears || '—'} unit={user?.farmingExperienceYears ? t('profile.farm_info.years') : ''} label={t('profile.farm_info.experience')} />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <HaveTile icon={Droplets} label={t('profile.farm_info.irrigation')} value={irrigationLabel} has={!!user?.hasIrrigation} />
              <HaveTile
                icon={Tractor}
                label={t('profile.farm_info.tractor')}
                value={user?.hasTractor ? t('profile.farm_info.available') : t('profile.farm_info.not_available')}
                has={!!user?.hasTractor}
              />
              <HaveTile
                icon={Package}
                label={t('profile.farm_info.storage')}
                value={user?.hasStorage ? t('profile.farm_info.available') : t('profile.farm_info.not_available')}
                has={!!user?.hasStorage}
              />
            </div>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-medium text-muted-foreground">{t('profile.farm_info.farm_type')}</span>
              <span className="min-w-0 break-words text-base font-semibold text-foreground">{farmTypeLabel}</span>
            </p>

            {/* Crops */}
            <div className="mt-4 border-t border-border pt-4">
              <h3 className="text-sm font-medium text-muted-foreground">{t('profile.primary_crops')}</h3>
              {crops.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {crops.map((crop, index) => (
                    <li
                      key={index}
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary"
                    >
                      <Sprout className="h-4 w-4" aria-hidden="true" />
                      {cropNameOf(crop)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-base font-semibold text-foreground">{t('profile.farm_info.not_specified')}</p>
              )}
            </div>

            {/* Location — only when a place is saved; the card above already says when it is not */}
            {(user?.village || user?.taluka || user?.district || user?.state || user?.pincode) && (
            <div className="mt-4 flex items-start gap-3 border-t border-border pt-4">
              <IconTile icon={MapPin} size="sm" />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-medium text-muted-foreground">{t('profile.location_details')}</h3>
                <p className="mt-0.5 break-words text-base font-semibold leading-snug text-foreground">{getLocation()}</p>
                {user?.pincode && (
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {t('profile_edit.pincode')}: {user.pincode}
                  </p>
                )}
              </div>
            </div>
            )}
          </SectionCard>

        </div>

        {/* ── Column 2: plan, settings and account ────────────────────── */}
        <div className="space-y-3">
          {/* Subscription Card — entry point to /app/subscription */}
          <SubscriptionCard />

          <h2 className="px-1 pt-1 text-sm font-bold text-muted-foreground">{t('menu.settings')}</h2>

          <SettingsGroup>
            <SettingsRow
              icon={Bell}
              title={t('menu.notifications')}
              description={t('notification.settingsSubtitle')}
              onClick={() => navigate('/app/notifications/settings')}
            />
            {/* Multi-role identity: the farmer's way to the Roles page, where the same
                person adds the Service Provider or Customer role (no new number, no
                new PIN) and opens that workspace. Shown only while the flag is on. */}
            {isMultiRoleEnabled() && (
              <SettingsRow
                icon={Users}
                title={t('identity.profile.addRoleEntry')}
                onClick={() => navigate('/roles')}
              />
            )}
          </SettingsGroup>

          {/* Voice Settings */}
          <TTSSettingsPanel />

          {/* Sync Status */}
          <SyncStatus />

          {analyticsData?.created_at && (
            <p className="text-center text-sm text-muted-foreground">
              {t('profile.analytics.member_since')}: {formatMemberSince(analyticsData.created_at)}
            </p>
          )}

          <Button
            onClick={handleLogout}
            variant="ghost"
            className="h-12 w-full rounded-full text-base font-semibold text-destructive hover:bg-destructive/5 hover:text-destructive"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {t('auth.logout')}
          </Button>
        </div>
      </div>
    </PageShell>
  );
}
