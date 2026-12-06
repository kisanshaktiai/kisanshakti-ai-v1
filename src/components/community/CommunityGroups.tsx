import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { 
  Plus, Users, Loader2, ChevronRight, 
  Search, Sprout, MessageCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCommunityGroups, useJoinGroup, CropGroup, CommunityGroup } from '@/hooks/useCommunityGroups';
import { CreateGroupModal } from './CreateGroupModal';
import { GroupChatSheet } from './GroupChatSheet';

interface CommunityGroupsProps {
  viewLanguage: string;
  onModalStateChange?: (isOpen: boolean) => void;
}

// Emoji icons for crop groups
const CROP_ICONS: Record<string, string> = {
  'wheat': '🌾',
  'rice': '🍚',
  'cotton': '🧶',
  'sugarcane': '🎋',
  'vegetables': '🥬',
  'fruits': '🍎',
  'pulses': '🫘',
  'oilseeds': '🌻',
  'spices': '🌶️',
  'flowers': '🌸',
  'default': '🌱'
};

const getGroupIcon = (groupKey: string, iconField?: string): string => {
  if (iconField) return iconField;
  return CROP_ICONS[groupKey.toLowerCase()] || CROP_ICONS['default'];
};

const getGroupName = (group: CropGroup, language: string): string => {
  if (language === 'hi' && group.group_name_hi) return group.group_name_hi;
  if (language === 'mr' && group.group_name_mr) return group.group_name_mr;
  return group.group_name;
};

export const CommunityGroups: React.FC<CommunityGroupsProps> = ({ viewLanguage, onModalStateChange }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedCropGroup, setSelectedCropGroup] = useState<{
    id: string;
    name: string;
    icon: string;
    memberCount?: number;
  } | null>(null);
  
  const { data, isLoading } = useCommunityGroups();
  const joinGroupMutation = useJoinGroup();

  const handleModalStateChange = (isOpen: boolean) => {
    setIsCreateModalOpen(isOpen);
    onModalStateChange?.(isOpen);
  };

  const handleDiscussCropGroup = (group: CropGroup) => {
    const groupName = getGroupName(group, viewLanguage);
    const groupIcon = getGroupIcon(group.group_key, group.group_icon);
    
    setSelectedCropGroup({
      id: group.id,
      name: groupName,
      icon: groupIcon,
      memberCount: 1250, // Mock for now
    });
  };

  const cropGroups = data?.cropGroups || [];
  const userGroups = data?.userGroups || [];
  const membershipIds = data?.membershipIds || [];

  // Filter groups based on search
  const filteredCropGroups = cropGroups.filter(g => 
    getGroupName(g, viewLanguage).toLowerCase().includes(searchQuery.toLowerCase())
  );
  
  const filteredUserGroups = userGroups.filter(g =>
    g.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleJoinGroup = (groupId: string) => {
    joinGroupMutation.mutate(groupId);
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="px-4 pb-8">
      {/* Search Bar */}
      <div 
        className="relative mb-3"
      >
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t('social.groups.search')}
          className="pl-12 h-12 rounded-full bg-card border-border text-base"
        />
      </div>

      {/* Create Group Button - Big and Prominent */}
      <button
        onClick={() => handleModalStateChange(true)}
        className="mb-5 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-base font-semibold text-primary-foreground"
      >
        <Plus className="h-5 w-5" aria-hidden />
        <span>{t('social.groups.create')}</span>
      </button>

      {/* Crop-Based Groups Section */}
      <div className="mb-5">
        <h2 className="lf-lab mb-2 flex items-center gap-2 text-foreground">
          <Sprout className="w-5 h-5 text-primary" />
          {t('social.groups.crop_groups')}
        </h2>
        
        <div className="grid grid-cols-2 gap-2">
          {filteredCropGroups.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => handleDiscussCropGroup(group)}
              className="flex min-h-[60px] min-w-0 items-center gap-2.5 rounded-2xl border border-border bg-card p-2.5 text-left"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-xl" aria-hidden>
                {getGroupIcon(group.group_key, group.group_icon)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground">{getGroupName(group, viewLanguage)}</span>
                <span className="lf-cap flex items-center gap-1 text-primary">
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{t('social.groups.discuss')}</span>
                </span>
              </span>
            </button>
          ))}
        </div>

        {filteredCropGroups.length === 0 && (
          <p className="text-center text-muted-foreground py-4">
            {t('social.groups.no_crop_groups')}
          </p>
        )}
      </div>

      {/* Community Groups Section */}
      <div>
        <h2 className="lf-lab mb-2 flex items-center gap-2 text-foreground">
          <Users className="w-5 h-5 text-primary" />
          {t('social.groups.community_groups')}
        </h2>

        <div className="space-y-2">
          {filteredUserGroups.map((group, index) => (
            <div
              key={group.id}
              className={cn(
                "bg-card rounded-2xl p-3",
                "border border-border",
                "flex items-center gap-3"
              )}
            >
              {/* Group Avatar */}
              <div className="w-11 h-11 rounded-2xl bg-primary/10 flex items-center justify-center text-xl flex-shrink-0">
                {group.avatar_url || '👥'}
              </div>

              {/* Group Info */}
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-foreground truncate">
                  {group.name}
                </h3>
                {group.description && (
                  <p className="lf-cap text-muted-foreground line-clamp-1">
                    {group.description}
                  </p>
                )}
                <div className="flex items-center gap-2 mt-1">
                  <span className="lf-cap text-muted-foreground flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    {group.member_count} {t('social.groups.members')}
                  </span>
                </div>
              </div>

              {/* Join/View Button */}
              {group.is_member ? (
                <Button 
                  size="sm" 
                  variant="secondary"
                  className="h-11 w-11 shrink-0 rounded-full p-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => handleJoinGroup(group.id)}
                  disabled={joinGroupMutation.isPending}
                  className="h-11 shrink-0 rounded-full px-4"
                >
                  {joinGroupMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    t('social.groups.join')
                  )}
                </Button>
              )}
            </div>
          ))}
        </div>

        {filteredUserGroups.length === 0 && (
          <div
            className="text-center py-8"
          >
            <div className="text-6xl mb-4">👥</div>
            <h3 className="text-lg font-semibold text-foreground mb-2">
              {t('social.groups.no_groups')}
            </h3>
            <p className="text-muted-foreground text-sm mb-4">
              {t('social.groups.be_first')}
            </p>
            <Button
              onClick={() => handleModalStateChange(true)}
              className="rounded-full gap-2"
            >
              <Plus className="w-4 h-4" />
              {t('social.groups.create')}
            </Button>
          </div>
        )}
      </div>

      {/* Create Group Modal */}
      <CreateGroupModal
        isOpen={isCreateModalOpen}
        onClose={() => handleModalStateChange(false)}
      />

      {/* Group Chat Sheet */}
      <GroupChatSheet
        isOpen={!!selectedCropGroup}
        onClose={() => setSelectedCropGroup(null)}
        group={selectedCropGroup || { id: '', name: '', icon: '' }}
        language={viewLanguage}
      />
    </div>
  );
};
