import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Banknote, CheckCircle2, Minus, Package, Plus, Search, ShoppingBag, ShoppingCart, Sprout, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { cartCount, cartTotal, formatMoney, MAX_QUANTITY, useShopCart, type ShopProduct } from './shopCart';
import { useCropNames } from '@/hooks/useCropNames';
import { placeShopOrder, useShopProducts, type ShopItem } from './useShopProducts';

export type ShopView = 'list' | 'cart';
const tap = { minHeight: 'var(--lf-tap)', minWidth: 'var(--lf-tap)' } as const;
const num = { fontVariantNumeric: 'tabular-nums' } as const;
const toProduct = (p: ShopItem): ShopProduct => ({ id: p.id, name: p.name, company: p.company, price: p.price, unit: p.unit, image: p.image });

function Photo({ src, className }: { src: string | null | undefined; className?: string }) {
  return src
    ? <img src={src} alt="" loading="lazy" className={cn('bg-muted object-contain', className)} />
    : <span aria-hidden className={cn('grid place-items-center bg-primary/10', className)}><Package className="h-1/3 w-1/3 max-h-10 max-w-10 text-primary/70" strokeWidth={1.5} /></span>;
}

/** − n + ; at zero it is a single Add button. */
function Stepper({ quantity, onChange, addLabel, compact }: { quantity: number; onChange: (q: number) => void; addLabel: string; compact?: boolean }) {
  if (quantity === 0) {
    return (
      <button type="button" onClick={() => onChange(1)}
        className="lf-lab flex w-full items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-primary-foreground active:opacity-90" style={tap}>
        <Plus size={18} aria-hidden /><span className="truncate">{addLabel}</span>
      </button>
    );
  }
  return (
    <div className={cn('flex items-center justify-between rounded-full border border-primary/40 bg-primary/10', compact ? 'w-[8.5rem] shrink-0' : 'w-full')}>
      <button type="button" aria-label="−" onClick={() => onChange(quantity - 1)} className="grid place-items-center rounded-full text-primary" style={tap}><Minus size={18} aria-hidden /></button>
      <span className="lf-lab text-foreground" style={num} aria-live="polite">{quantity}</span>
      <button type="button" aria-label="+" disabled={quantity >= MAX_QUANTITY} onClick={() => onChange(quantity + 1)} className="grid place-items-center rounded-full text-primary disabled:opacity-40" style={tap}><Plus size={18} aria-hidden /></button>
    </div>
  );
}

/**
 * The Shop: the tenant's products as a two-column grid with search and category chips, a product page,
 * the cart and the order step. Everything stays inside the Market page (no popup, no sideways scroll);
 * a bar at the bottom shows the cart while it has something in it.
 */
export function ShopBrowse({ view, onView, onOrdersClick, emptyTitle, emptyBody }: {
  view: ShopView; onView: (v: ShopView) => void; onOrdersClick: () => void; emptyTitle: string; emptyBody: string;
}) {
  const { t, i18n } = useTranslation();
  const cropLabel = useCropNames();
  // crop names in the farmer's language, without repeats
  const cropsOf = (p: ShopItem) => Array.from(new Set(p.crops.map((c) => cropLabel(c)).filter(Boolean)));
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch, isFetching } = useShopProducts();
  const lines = useShopCart((s) => s.lines);
  const setQuantity = useShopCart((s) => s.setQuantity);
  const clear = useShopCart((s) => s.clear);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [placed, setPlaced] = useState<{ number: string; total: number } | null>(null);
  // one id for one checkout: a repeated tap sends the same id and cannot make a second order
  const requestId = useRef<string>('');

  const money = (n: number) => formatMoney(n, i18n.language);
  const qtyOf = (id: string) => lines.find((l) => l.id === id)?.quantity ?? 0;
  const items = useMemo(() => data?.items ?? [], [data]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((p) => (!category || p.categoryId === category)
      && (!q || [p.name, p.brand, p.company, p.contains].some((x) => (x ?? '').toLowerCase().includes(q))));
  }, [items, query, category]);
  // the tenant's own products first; other companies' products only when the route sends them
  const others = useMemo(() => shown.filter((p) => !p.own), [shown]);
  const mine = useMemo(() => shown.filter((p) => p.own), [shown]);
  const soldBy = (id: string) => { const p = items.find((x) => x.id === id); return p && !p.own && p.seller ? t('market.shop.sold_by', { name: p.seller }) : null; };
  const open = openId ? items.find((p) => p.id === openId) ?? null : null;
  const count = cartCount(lines);
  const total = cartTotal(lines);
  const unpriced = lines.some((l) => l.price == null);

  const place = async () => {
    if (placing || lines.length === 0) return;
    setPlacing(true); setProblem(null);
    if (!requestId.current) requestId.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    try {
      const res = await placeShopOrder(lines.map((l) => ({ id: l.id, quantity: l.quantity })), requestId.current, notes);
      setPlaced({ number: res.order_number, total: Number(res.total_amount) });
      clear(); setNotes(''); requestId.current = '';
      qc.invalidateQueries({ queryKey: ['shop-orders'] });
    } catch (e) {
      setProblem((e as { notReady?: boolean }).notReady ? t('market.shop.not_ready') : t('market.shop.failed'));
    } finally { setPlacing(false); }
  };

  // ── order placed ──────────────────────────────────────────────────────────
  if (placed) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-[32%] bg-success/10 text-success"><CheckCircle2 className="h-10 w-10" aria-hidden /></span>
        <h2 className="lf-head mt-2">{t('market.shop.placed_title')}</h2>
        <p className="lf-lab font-normal text-muted-foreground">{t('market.shop.placed_body')}</p>
        <p className="lf-lab mt-1 rounded-full border border-border bg-card px-4 py-1.5" style={num}>
          {t('market.ui.order_no', { number: placed.number })} · {money(placed.total)}
        </p>
        <div className="mt-4 flex w-full max-w-sm flex-col gap-2">
          <button type="button" onClick={() => { setPlaced(null); onOrdersClick(); }} className="lf-lab rounded-full bg-primary px-4 text-primary-foreground" style={tap}>{t('market.tabs.my_orders')}</button>
          <button type="button" onClick={() => { setPlaced(null); onView('list'); }} className="lf-lab rounded-full border border-border bg-card px-4 text-foreground" style={tap}>{t('market.cart.continue_shopping')}</button>
        </div>
      </div>
    );
  }

  // ── cart and order step ───────────────────────────────────────────────────
  if (view === 'cart') {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => onView('list')} aria-label={t('market.cart.continue_shopping')} className="lf-round border border-border bg-card text-foreground"><ArrowLeft size={20} aria-hidden className="rtl:rotate-180" /></button>
          <h2 className="lf-head min-w-0 flex-1 truncate">{t('market.cart.title')}</h2>
          {count > 0 && <span className="lf-cap rounded-full bg-primary/10 px-2.5 py-1 font-bold text-primary" style={num}>{count}</span>}
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="grid h-20 w-20 place-items-center rounded-[32%] bg-primary/10 text-primary"><ShoppingCart className="h-10 w-10" aria-hidden /></span>
            <p className="lf-lab mt-2 font-normal text-muted-foreground">{t('market.cart.empty')}</p>
            <button type="button" onClick={() => onView('list')} className="lf-lab mt-2 rounded-full bg-primary px-5 text-primary-foreground" style={tap}>{t('market.cart.continue_shopping')}</button>
          </div>
        ) : (
          <>
            <ul className="space-y-2">
              {lines.map((l) => (
                <li key={l.id} className="flex items-center gap-3 rounded-[var(--lf-r)] border border-border bg-card p-2.5">
                  <Photo src={l.image} className="h-16 w-16 shrink-0 rounded-2xl" />
                  <div className="min-w-0 flex-1">
                    <p className="lf-lab line-clamp-2 break-words text-foreground">{l.name}</p>
                    {soldBy(l.id) && <p className="lf-cap truncate text-primary">{soldBy(l.id)}</p>}
                    <p className="lf-cap text-muted-foreground" style={num}>
                      {l.price != null ? <>{money(l.price)}{l.unit ? ` / ${l.unit}` : ''}</> : t('market.shop.no_price')}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <Stepper compact quantity={l.quantity} onChange={(q) => setQuantity(l, q)} addLabel={t('market.product.add_to_cart')} />
                      <button type="button" aria-label={t('market.shop.remove')} onClick={() => setQuantity(l, 0)} className="lf-round text-muted-foreground"><Trash2 size={18} aria-hidden /></button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <section className="rounded-[var(--lf-r)] border border-border bg-card p-3">
              <div className="flex items-center gap-3">
                <span className="lf-tile bg-success/10 text-success" style={{ width: 'var(--lf-tap)' }}><Banknote className="h-5 w-5" aria-hidden /></span>
                <div className="min-w-0">
                  <p className="lf-lab text-foreground">{t('market.shop.cod')}</p>
                  <p className="lf-cap text-muted-foreground">{t('market.shop.cod_note')}</p>
                </div>
              </div>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 500))} rows={2} placeholder={t('market.shop.note_placeholder')}
                className="lf-lab mt-3 w-full resize-none rounded-2xl border border-input bg-background px-3 py-2 font-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </section>

            <section className="rounded-[var(--lf-r)] border border-border bg-card p-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="lf-lab font-normal text-muted-foreground">{t('market.cart.total')}</span>
                <span className="lf-head" style={num}>{money(total)}</span>
              </div>
              {unpriced && <p className="lf-cap pt-1 text-warning">{t('market.shop.unpriced_note')}</p>}
              {problem && <p role="alert" className="lf-cap mt-2 rounded-2xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-destructive">{problem}</p>}
              <button type="button" onClick={place} disabled={placing || unpriced}
                className="lf-lab mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-primary-foreground disabled:opacity-50" style={tap}>
                <ShoppingBag size={18} aria-hidden />{placing ? t('market.shop.placing') : t('market.shop.place_order')}
              </button>
            </section>
          </>
        )}
      </div>
    );
  }

  // ── product page ──────────────────────────────────────────────────────────
  if (open) {
    const q = qtyOf(open.id);
    const facts: Array<[string, string | null]> = [
      [t('market.shop.contains'), open.contains], [t('market.shop.used_on'), cropsOf(open).join(', ') || null], [t('market.shop.how_to_use'), [open.howToUse, open.method].filter(Boolean).join(' · ') || null],
      [t('market.shop.safety'), open.safety], [t('market.product.description'), open.description],
    ];
    return (
      <div className="space-y-3 pb-24">
        <button type="button" onClick={() => setOpenId(null)} aria-label={t('market.cart.continue_shopping')} className="lf-round border border-border bg-card text-foreground"><ArrowLeft size={20} aria-hidden className="rtl:rotate-180" /></button>
        <Photo src={open.image} className="aspect-[4/3] w-full rounded-[var(--lf-r)] border border-border" />
        <div>
          <h2 className="lf-head break-words">{open.name}</h2>
          {(open.company || open.brand) && <p className="lf-lab font-normal text-muted-foreground">{open.company || open.brand}</p>}
          {soldBy(open.id) && <p className="lf-cap mt-1 inline-flex rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">{soldBy(open.id)}</p>}
          {open.packs.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {open.packs.map((x) => <span key={x} className="lf-cap rounded-full border border-border bg-card px-2.5 py-0.5 font-semibold text-foreground" style={num}>{x}</span>)}
            </div>
          )}
        </div>
        {facts.filter(([, v]) => v).map(([label, value]) => (
          <section key={label} className="rounded-[var(--lf-r)] border border-border bg-card p-3">
            <h3 className="lf-cap font-bold text-primary">{label}</h3>
            <p className="lf-lab whitespace-pre-line break-words font-normal text-foreground" style={{ lineHeight: 1.55 }}>{value}</p>
          </section>
        ))}
        {/* price and add: always in reach at the bottom, above the app's bottom bar */}
        <div className="fixed inset-x-0 z-40 px-[var(--lf-gut)]" style={{ bottom: 'calc(var(--lf-dock-h) + var(--safe-bottom) + 6px)' }}>
          <div className="mx-auto flex max-w-screen-md items-center gap-3 rounded-[var(--lf-r)] border border-border bg-card p-2.5 shadow-lg">
            <div className="min-w-0 flex-1">
              <p className="lf-head truncate" style={num}>{open.price != null ? money(open.price) : t('market.shop.no_price')}</p>
              {open.price != null && open.unit && <p className="lf-cap text-muted-foreground">/ {open.unit}</p>}
            </div>
            <div className="w-[9.5rem] shrink-0">
              {open.price != null && open.inStock
                ? <Stepper quantity={q} onChange={(n) => setQuantity(toProduct(open), n)} addLabel={t('market.product.add_to_cart')} />
                : <p className="lf-cap text-center text-muted-foreground">{open.inStock ? t('market.shop.ask_seller') : t('market.product.out_of_stock')}</p>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── product grid ──────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <ul className="grid grid-cols-2 gap-2" aria-busy="true">
        {[0, 1, 2, 3].map((i) => <li key={i} className="aspect-[3/4] rounded-[var(--lf-r)] border border-border bg-muted/60" />)}
      </ul>
    );
  }
  if (isError) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-[32%] bg-warning/10 text-warning"><ShoppingBag className="h-10 w-10" aria-hidden /></span>
        <h2 className="lf-head mt-2">{t('market.shop.load_failed')}</h2>
        <p className="lf-lab max-w-xs font-normal text-muted-foreground">{t('market.shop.load_failed_hint')}</p>
        <button type="button" onClick={() => refetch()} disabled={isFetching} className="lf-lab mt-3 rounded-full bg-primary px-6 text-primary-foreground disabled:opacity-50" style={tap}>{t('common.try_again')}</button>
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-[32%] bg-primary/10 text-primary"><ShoppingBag className="h-10 w-10" aria-hidden /></span>
        <h2 className="lf-head mt-2">{emptyTitle}</h2>
        <p className="lf-lab max-w-xs font-normal text-muted-foreground">{emptyBody}</p>
      </div>
    );
  }
  const cats = data?.categories ?? [];
  return (
    <div className={cn('space-y-3', count > 0 && 'pb-20')}>
      <label className="lf-landsel w-full" style={{ flex: 'none' }}>
        <Search size={20} aria-hidden className="shrink-0 text-muted-foreground" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('market.ui.search_products')} aria-label={t('market.ui.search_products')}
          className="min-w-0 flex-1 bg-transparent font-medium text-foreground outline-none placeholder:text-muted-foreground" />
      </label>
      {cats.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {[{ id: null as string | null, name: t('market.ui.all') }, ...cats].map((c) => (
            <button key={c.id ?? 'all'} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}
              className={cn('lf-cap rounded-full border px-3 font-semibold', category === c.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground')}
              style={{ minHeight: 'var(--lf-tap)' }}>{c.name}</button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="lf-lab py-8 text-center font-normal text-muted-foreground">{t('market.ui.no_products')}</p>
      ) : (
        <div className="space-y-4">
          {[{ key: 'mine', title: others.length ? t('market.shop.your_seller') : null, list: mine }, { key: 'others', title: t('market.shop.other_sellers'), list: others }]
            .filter((g) => g.list.length > 0).map((g) => (
            <section key={g.key} className="space-y-2">
              {g.title && <h3 className="lf-lab text-foreground">{g.title}</h3>}
              <ul className="grid grid-cols-2 gap-2">
                {g.list.map((p) => (
            <li key={p.id} className="flex min-w-0 flex-col overflow-hidden rounded-[var(--lf-r)] border border-border bg-card">
              <button type="button" onClick={() => setOpenId(p.id)} className="flex min-w-0 flex-1 flex-col text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Photo src={p.image} className="aspect-[4/3] w-full" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 px-2.5 pt-2">
                  <span className="lf-lab line-clamp-2 break-words text-foreground">{p.name}</span>
                  {soldBy(p.id)
                    ? <span className="lf-cap truncate text-primary">{soldBy(p.id)}</span>
                    : (p.company || p.brand) && <span className="lf-cap truncate text-muted-foreground">{p.company || p.brand}</span>}
                  {p.crops.length > 0 && (
                    <span className="lf-cap flex min-w-0 items-center gap-1 text-muted-foreground" style={num}>
                      <Sprout size={13} aria-hidden className="shrink-0 text-primary" />
                      <span className="truncate capitalize">{cropsOf(p).slice(0, 2).join(', ')}</span>
                      {cropsOf(p).length > 2 && <span className="shrink-0">+{cropsOf(p).length - 2}</span>}
                    </span>
                  )}
                  <span className="lf-lab mt-auto pt-1 text-foreground" style={num}>
                    {p.price != null ? <>{money(p.price)}{p.unit ? <span className="lf-cap font-normal text-muted-foreground"> / {p.unit}</span> : null}</> : <span className="lf-cap font-normal text-muted-foreground">{t('market.shop.no_price')}</span>}
                  </span>
                </span>
              </button>
              <div className="p-2.5 pt-2">
                {p.price != null && p.inStock
                  ? <Stepper quantity={qtyOf(p.id)} onChange={(n) => setQuantity(toProduct(p), n)} addLabel={t('market.product.add_to_cart')} />
                  : <p className="lf-cap grid place-items-center text-center text-muted-foreground" style={{ minHeight: 'var(--lf-tap)' }}>{p.inStock ? t('market.shop.ask_seller') : t('market.product.out_of_stock')}</p>}
              </div>
            </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {count > 0 && (
        <div className="fixed inset-x-0 z-40 px-[var(--lf-gut)]" style={{ bottom: 'calc(var(--lf-dock-h) + var(--safe-bottom) + 6px)' }}>
          <button type="button" onClick={() => onView('cart')}
            className="lf-lab mx-auto flex w-full max-w-screen-md items-center gap-2 rounded-full bg-foreground px-4 text-background shadow-lg active:opacity-90" style={tap}>
            <ShoppingCart size={18} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-start">{t('market.shop.view_cart')}</span>
            <span className="lf-cap rounded-full bg-background px-2 py-0.5 font-bold text-foreground" style={num}>{count}</span>
            <span style={num}>{money(total)}</span>
          </button>
        </div>
      )}
    </div>
  );
}
