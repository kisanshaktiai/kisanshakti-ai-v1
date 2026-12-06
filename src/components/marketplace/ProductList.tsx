import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Edit, Trash2 } from 'lucide-react';

interface ProductListProps {
  products: any[];
  onRefresh: () => void;
}

export function ProductList({ products, onRefresh }: ProductListProps) {
  const { t } = useTranslation();
  if (products.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">{t('market.ui.no_products_seller')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {products.map((product) => (
        <article key={product.id} className="rounded-[var(--lf-r)] border border-border bg-card p-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 truncate text-base font-semibold text-foreground">{product.name}</h3>
            <Badge variant={product.status === 'active' ? 'default' : 'secondary'} className="shrink-0">{product.status}</Badge>
          </div>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="text-lg font-bold text-foreground">₹{product.price}/{product.unit}</span>
            <span className="lf-cap text-muted-foreground">{t('market.ui.stock', { count: product.quantity_available })}</span>
          </p>
          <div className="mt-2.5 flex gap-2">
            <Button variant="outline" className="h-11 flex-1 rounded-full">
              <Edit className="mr-1.5 h-4 w-4" aria-hidden />
              {t('common.edit')}
            </Button>
            <Button variant="outline" className="h-11 flex-1 rounded-full">
              <Trash2 className="mr-1.5 h-4 w-4" aria-hidden />
              {t('common.delete')}
            </Button>
          </div>
        </article>
      ))}
    </div>
  );
}