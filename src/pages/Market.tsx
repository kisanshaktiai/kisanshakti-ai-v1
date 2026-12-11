import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SellerDashboard } from '@/components/marketplace/SellerDashboard';
import { MarketPriceIntelligence } from '@/components/market-intelligence';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  TrendingUp,
  ShoppingBag,
  Package,
  Store,
  ShoppingCart as CartIcon,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { ShopBrowse, type ShopView } from '@/living/shop/ShopBrowse';
import { ShopOrders } from '@/living/shop/ShopOrders';
import { cartCount, useShopCart } from '@/living/shop/shopCart';
import '@/living/living.css';
import { BackButton } from '@/living/BackButton';

export default function Market() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const [params] = useSearchParams();
  // The chat's "View cart" opens the Shop on its cart: /app/market?tab=browse&view=cart
  const [activeTab, setActiveTab] = useState(params.get('tab') === 'browse' || params.get('tab') === 'orders' ? (params.get('tab') as string) : 'prices');
  const [shopView, setShopView] = useState<ShopView>(params.get('view') === 'cart' ? 'cart' : 'list');
  const inCart = useShopCart((s) => cartCount(s.lines));

  const tabs = [
    { id: 'prices', icon: TrendingUp, label: t('market.ui.tab_prices') },
    { id: 'browse', icon: ShoppingBag, label: t('market.ui.tab_shop') },
    { id: 'orders', icon: Package, label: t('market.ui.tab_orders') },
    { id: 'sell', icon: Store, label: t('market.ui.tab_sell') },
  ];
  const openCart = () => { setActiveTab('browse'); setShopView('cart'); };

  return (
    <div className="min-h-full bg-background" style={{ fontSize: 'var(--lf-fs-body)' }}>
      {/* Sticky header: title + cart */}
      <header className="sticky top-0 z-30 border-b border-border bg-background">
        <div className="lf-pagebar mx-auto flex max-w-screen-md items-center gap-2 py-2" style={{ padding: '8px var(--lf-gut)' }}>
          <BackButton />
          <h1 className="lf-head min-w-0 flex-1 truncate">{t('market.ui.title')}</h1>
          <button
            type="button"
            onClick={openCart}
            className="lf-round relative border border-border bg-card text-foreground"
            aria-label={t('market.ui.open_cart')}
          >
            <CartIcon size={22} aria-hidden />
            {inCart > 0 && (
              <span className="lf-cap absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1 font-bold text-primary-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
                {inCart}
              </span>
            )}
          </button>
        </div>

        {/* Four equal tabs on one line: icon beside word (word only on the narrowest phones) */}
        <div className="mx-auto max-w-screen-md" style={{ padding: '0 var(--lf-gut) 8px' }}>
          <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setShopView('list'); }} className="w-full">
            <TabsList data-guide="market-tabs" className="grid h-auto w-full grid-cols-4 gap-1 rounded-[var(--lf-r)] border border-border bg-muted p-1">
              {tabs.map((tab) => (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className="lf-cap flex min-w-0 items-center justify-center gap-1.5 rounded-2xl px-1 py-0 font-bold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                  style={{ minHeight: 'var(--lf-tap)' }}
                >
                  <tab.icon size={17} aria-hidden className="shrink-0 max-[359px]:hidden" />
                  <span className="min-w-0 truncate leading-tight">{tab.label}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </header>

      <div className="mx-auto max-w-screen-md py-3" style={{ padding: '12px var(--lf-gut)' }}>
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsContent value="prices" className="mt-0 focus-visible:outline-none">
            <MarketPriceIntelligence />
          </TabsContent>

          {/* Shop: the tenant's products, product page, cart and order step, all inside this tab */}
          <TabsContent value="browse" className="mt-0 focus-visible:outline-none">
            <ShopBrowse view={shopView} onView={setShopView} onOrdersClick={() => setActiveTab('orders')}
              emptyTitle={t('market.ui.soon_title')} emptyBody={t('market.ui.soon_body')} />
          </TabsContent>

          <TabsContent value="orders" className="mt-0 focus-visible:outline-none">
            {user ? (
              <ShopOrders emptyTitle={t('market.ui.no_orders')} emptyBody={t('market.ui.no_orders_hint')} />
            ) : (
              <EmptyStateCard icon={Package} title={t('market.ui.login_title')} description={t('market.ui.login_orders')} />
            )}
          </TabsContent>

          <TabsContent value="sell" className="mt-0 focus-visible:outline-none">
            {user ? (
              <SellerDashboard sellerId={user.id} />
            ) : (
              <EmptyStateCard icon={Store} title={t('market.ui.seller_title')} description={t('market.ui.login_sell')} />
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function EmptyStateCard({ icon: Icon, title, description }: { icon: React.ElementType; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <span className="grid h-20 w-20 place-items-center rounded-[32%] bg-primary/10 text-primary"><Icon className="h-10 w-10" aria-hidden /></span>
      <h2 className="lf-head mt-2">{title}</h2>
      <p className="lf-lab max-w-xs font-normal text-muted-foreground">{description}</p>
    </div>
  );
}
