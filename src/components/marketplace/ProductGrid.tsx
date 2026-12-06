import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Heart, ShoppingCart, Star } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  discount_price?: number;
  unit: string;
  images: any[];
  status: string;
  featured: boolean;
  seller?: {
    name: string;
    store_name?: string;
    seller_rating?: number;
    seller_verified?: boolean;
  };
  category?: {
    name: string;
    icon?: string;
  };
}

interface ProductGridProps {
  products: Product[];
  loading: boolean;
  wishlistItems: string[];
  onProductClick: (productId: string) => void;
  onAddToCart: (productId: string) => void;
  onToggleWishlist: (productId: string) => void;
}

export function ProductGrid({
  products,
  loading,
  wishlistItems,
  onProductClick,
  onAddToCart,
  onToggleWishlist
}: ProductGridProps) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-4">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="rounded-[var(--lf-r)] border border-border bg-card p-2.5">
            <Skeleton className="aspect-[4/3] w-full rounded-2xl" />
            <Skeleton className="mt-2 h-4 w-3/4" />
            <Skeleton className="mt-1.5 h-4 w-1/2" />
            <Skeleton className="mt-2.5 h-11 w-full rounded-full" />
          </div>
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-muted-foreground">{t('market.ui.no_products')}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-4">
      {products.map((product) => {
        const wished = wishlistItems.includes(product.id);
        return (
          <article key={product.id} className="flex min-w-0 flex-col overflow-hidden rounded-[var(--lf-r)] border border-border bg-card">
            <div className="relative">
              <button type="button" onClick={() => onProductClick(product.id)} aria-label={product.name} className="block aspect-[4/3] w-full overflow-hidden bg-muted">
                {product.images?.[0] ? (
                  <img src={product.images[0]} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="grid h-full w-full place-items-center"><ShoppingCart className="h-8 w-8 text-muted-foreground" aria-hidden /></span>
                )}
              </button>
              {product.featured && (
                <span className="lf-cap absolute left-2 top-2 rounded-full bg-primary px-2 py-0.5 font-semibold text-primary-foreground">{t('market.ui.featured')}</span>
              )}
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-pressed={wished}
                aria-label={t('market.ui.wishlist')}
                className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full bg-background/90 text-foreground"
              >
                <Heart className={cn('h-5 w-5', wished && 'fill-destructive text-destructive')} aria-hidden />
              </button>
            </div>

            <button type="button" onClick={() => onProductClick(product.id)} className="min-w-0 flex-1 px-2.5 pt-2 text-left">
              <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{product.name}</h3>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-base font-bold text-foreground">₹{product.discount_price || product.price}</span>
                {product.discount_price ? <span className="lf-cap text-muted-foreground line-through">₹{product.price}</span> : null}
                <span className="lf-cap text-muted-foreground">/{product.unit}</span>
              </p>
              {product.seller && (
                <p className="lf-cap mt-0.5 flex min-w-0 items-center gap-1 text-muted-foreground">
                  <span className="truncate">{product.seller.store_name || product.seller.name}</span>
                  {product.seller.seller_rating && product.seller.seller_rating > 0 ? (
                    <span className="flex shrink-0 items-center gap-0.5 text-foreground"><Star className="h-3.5 w-3.5 fill-warning text-warning" aria-hidden />{product.seller.seller_rating.toFixed(1)}</span>
                  ) : null}
                </p>
              )}
            </button>

            <div className="p-2.5">
              <Button className="h-11 w-full rounded-full px-2 text-sm font-semibold" onClick={() => onAddToCart(product.id)}>
                <ShoppingCart className="mr-1.5 h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">{t('market.product.add_to_cart')}</span>
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
