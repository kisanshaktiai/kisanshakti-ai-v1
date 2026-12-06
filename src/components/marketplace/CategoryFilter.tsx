import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

interface Category {
  id: string;
  name: string;
  slug: string;
  icon?: string;
  description?: string;
}

interface CategoryFilterProps {
  categories: Category[];
  selectedCategory: string | null;
  onCategorySelect: (categoryId: string | null) => void;
}

export function CategoryFilter({
  categories,
  selectedCategory,
  onCategorySelect,
}: CategoryFilterProps) {
  const { t } = useTranslation();
  const chip = (id: string | null, label: string, icon?: string) => {
    const active = selectedCategory === id;
    return (
      <button
        key={id ?? 'all'}
        type="button"
        onClick={() => onCategorySelect(id)}
        className={cn(
          'flex min-w-0 max-w-full items-center gap-1.5 px-3.5 h-11 rounded-full',
          'border touch-manipulation transition-colors text-sm font-medium',
          active
            ? 'bg-primary text-primary-foreground border-primary'
            : 'bg-card text-foreground border-border',
        )}
      >
        {icon && <span className="text-base leading-none">{icon}</span>}
        <span className="truncate">{label}</span>
      </button>
    );
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {chip(null, t('market.ui.all'), '🛒')}
        {categories.map((c) => chip(c.id, c.name, c.icon))}
      </div>
    </div>
  );
}
