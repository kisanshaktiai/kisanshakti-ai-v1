import { BadgeCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocalizedPlace } from '@/hooks/useLocalizedPlace';
import { relativeTime } from '@/lib/relativeTime';
import type { CommunityAuthor } from '@/types/community';
import { FarmerAvatar } from './FarmerAvatar';

/** Who wrote it, from where, and when. */
export function Byline({ author, at, mine, small }: { author: CommunityAuthor | null; at: string; mine: boolean; small?: boolean }) {
  const { t, i18n } = useTranslation();
  const { join } = useLocalizedPlace();
  const place = join({ district: author?.district, state: author?.state }, ['district', 'state']);
  const name = author?.name?.trim() || t('social.groups.anonymous');
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <FarmerAvatar name={name} seed={author?.id} size={small ? 'sm' : 'md'} className="shrink-0" />
      <div className="min-w-0">
        <p className="lf-lab flex items-center gap-1 text-foreground" style={{ lineHeight: 1.35 }}>
          <span className="truncate">{mine ? t('social.groups.you') : name}</span>
          {author?.verified && <BadgeCheck className="h-4 w-4 shrink-0 text-info" aria-label={t('social.hub.verified')} />}
        </p>
        <p className="lf-cap truncate text-muted-foreground" style={{ lineHeight: 1.35 }}>
          {[place, relativeTime(at, i18n.language)].filter(Boolean).join(' · ')}
        </p>
      </div>
    </div>
  );
}
