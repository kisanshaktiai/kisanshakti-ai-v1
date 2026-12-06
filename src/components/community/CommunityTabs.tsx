import React from 'react';
import { useTranslation } from 'react-i18next';
import { Home, TrendingUp, Bookmark, User, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CommunityTab } from '@/types/community';

interface CommunityTabsProps {
  activeTab: CommunityTab;
  onTabChange: (tab: CommunityTab) => void;
}

const tabs: { id: CommunityTab; icon: React.ElementType; labelKey: string }[] = [
  { id: 'feed', icon: Home, labelKey: 'social.tabs.feed' },
  { id: 'groups', icon: Users, labelKey: 'social.tabs.groups' },
  { id: 'trending', icon: TrendingUp, labelKey: 'social.tabs.trending' },
  { id: 'saved', icon: Bookmark, labelKey: 'social.tabs.saved' },
  { id: 'my-posts', icon: User, labelKey: 'social.tabs.my_posts' },
];

/** Five equal tabs, each with its icon and its name, so no tab is a bare icon. */
export const CommunityTabs: React.FC<CommunityTabsProps> = ({ activeTab, onTabChange }) => {
  const { t } = useTranslation();

  return (
    <div className="sticky top-14 z-30 border-b border-border bg-background px-3 py-2">
      <div role="tablist" className="grid grid-cols-5 gap-1 rounded-2xl bg-muted p-1">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                'flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 py-1 transition-colors',
                isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
              )}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden />
              <span className="lf-cap line-clamp-2 w-full break-words text-center font-semibold leading-tight">{t(tab.labelKey)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
