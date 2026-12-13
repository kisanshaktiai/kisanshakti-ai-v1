import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Banknote, Bug, CalendarClock, CheckCircle2, FlaskConical, Info, Languages, Leaf, type LucideIcon, Minus, Package, Plus, Search, ShieldAlert, ShoppingBag, ShoppingCart, SlidersHorizontal, SprayCan, Sprout, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { cartCount, cartTotal, formatMoney, MAX_QUANTITY, useShopCart, type ShopProduct } from './shopCart';
import { useCropNames } from '@/hooks/useCropNames';
import { useLands } from '@/hooks/useLands';
import { cropIndexLoaded, resolveCrop } from '@/lib/cropNames';
import { useShopTranslation } from './useShopTranslation';
import { LabelUseCards } from './LabelUseCards';
import { isLoaderNote, parseLabelUses } from './labelUses';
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
  const [type, setType] = useState<string | null>(null);
  const [mineOnly, setMineOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const { lands } = useLands();
  const [openId, setOpenId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [placed, setPlaced] = useState<{ number: string; total: number } | null>(null);
  // one id for one checkout: a repeated tap sends the same id and cannot make a second order
  const requestId = useRef<string>('');

  const money = (n: number) => formatMoney(n, i18n.language);
  const lang = i18n.language.split('-')[0];
  /** the stored name in the farmer's language when the catalogue has one */
  const nameOf = (p: ShopItem) => p.translations[lang]?.name || p.name;
  // the crops growing on this farmer's lands, as crop-table keys; `cropLabel` changes once the crop table has loaded
  const myCrops = useMemo(() => {
    const keys = new Set<string>();
    for (const land of (lands ?? []) as Array<{ current_crop?: string | null; current_crop_id?: string | null }>) {
      const row = land.current_crop || land.current_crop_id ? resolveCrop(land.current_crop, land.current_crop_id) : null;
      if (row?.value) keys.add(String(row.value));
    }
    return keys;
  }, [lands, cropLabel]); // eslint-disable-line react-hooks/exhaustive-deps
  const forMyCrops = (p: ShopItem) => p.crops.some((c) => { const row = resolveCrop(c); return !!row?.value && myCrops.has(String(row.value)); });
  const qtyOf = (id: string) => lines.find((l) => l.id === id)?.quantity ?? 0;
  const items = useMemo(() => data?.items ?? [], [data]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((p) => (!category || p.categoryId === category)
      && (!type || p.type === type)
      && (!mineOnly || forMyCrops(p))
      && (!q || [p.name, p.brand, p.company, p.contains, nameOf(p), ...p.pests, ...p.diseases, ...p.weeds, ...cropsOf(p)].some((x) => (x ?? '').toLowerCase().includes(q))));
    // the helpers read `myCrops`, `lang` and the crop table through `cropLabel`
  }, [items, query, category, type, mineOnly, myCrops, lang, cropLabel]); // eslint-disable-line react-hooks/exhaustive-deps
  // the tenant's own products first; other companies' products only when the route sends them
  const others = useMemo(() => shown.filter((p) => !p.own), [shown]);
  const mine = useMemo(() => shown.filter((p) => p.own), [shown]);
  const soldBy = (id: string) => { const p = items.find((x) => x.id === id); return p && !p.own && p.seller ? t('market.shop.sold_by', { name: p.seller }) : null; };
  const open = openId ? items.find((p) => p.id === openId) ?? null : null;
  // product text is stored in English: the product page asks the app's translate service for the farmer's language.
  // A dose text in the catalogue's per-crop shape is shown as one card per crop: the figures are read from the text and
  // never translated, and only the short names in it (pest, crop the crop table lacks, caution) are translated, one by one.
  // A stored translation of the dose (written for the product) still wins, as before.
  const openTexts = open ? [open.description, [open.howToUse, open.method].filter(Boolean).join(' · '), open.safety, [...open.pests, ...open.diseases, ...open.weeds].join(', ')].map((x) => x ?? '') : [];
  const storedDose = open?.translations[lang]?.dosage;
  const labelUses = useMemo(() => (open && !storedDose ? parseLabelUses(open.howToUse) : null), [open, storedDose]);
  const cardNames = useMemo(() => {
    const names = new Set<string>();
    for (const u of labelUses?.uses ?? []) {
      u.pests.forEach((x) => names.add(x));
      if (u.note) names.add(u.note);
      if (cropIndexLoaded() && !resolveCrop(u.crop)) names.add(u.crop);
    }
    return Array.from(names);
    // `cropLabel` changes once the crop table has loaded
  }, [labelUses, cropLabel]); // eslint-disable-line react-hooks/exhaustive-deps
  const translatable = open ? [
    isLoaderNote(open.description) ? '' : openTexts[0],
    labelUses ? [...labelUses.other, open.method].filter(Boolean).join('\n') : openTexts[1],
    openTexts[2],
    labelUses ? '' : openTexts[3],
    ...cardNames,
  ] : [];
  const said = useShopTranslation(translatable, i18n.language, !!open);
  const types = useMemo(() => Array.from(new Set(items.map((p) => p.type).filter((x): x is string => !!x))), [items]);
  const typeLabel = (x: string) => t(`market.shop.type.${x}`, { defaultValue: x.charAt(0).toUpperCase() + x.slice(1) });
  const anyForMe = useMemo(() => myCrops.size > 0 && items.some(forMyCrops), [items, myCrops]); // eslint-disable-line react-hooks/exhaustive-deps
  const cats = data?.categories ?? [];
  const filterChoices = (anyForMe ? 1 : 0) + (types.length > 1 ? types.length : cats.length > 1 ? cats.length : 0);
  const clearFilters = () => { setType(null); setCategory(null); setMineOnly(false); };
  const activeList = [
    mineOnly ? { key: 'mine', label: t('market.shop.for_my_crops'), clear: () => setMineOnly(false) } : null,
    type ? { key: 'type', label: typeLabel(type), clear: () => setType(null) } : null,
    category ? { key: 'cat', label: cats.find((c) => c.id === category)?.name ?? '', clear: () => setCategory(null) } : null,
  ].filter((f): f is { key: string; label: string; clear: () => void } => !!f);
  const activeFilters = activeList.length;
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
    const [description, usage, safety, against] = showOriginal ? openTexts : said.texts;
    const dose = !showOriginal && open.translations[lang]?.dosage ? open.translations[lang]?.dosage ?? null : null;
    const showCards = !!labelUses && !showOriginal;
    // the names of the cards in the farmer's language; they come after the four texts in the translated list
    const nameAt = (text: string) => { const i = cardNames.indexOf(text); return i < 0 ? text : said.texts[translatable.length - cardNames.length + i] ?? text; };
    const isMineCrop = (c: string) => { const row = resolveCrop(c); return !!row?.value && myCrops.has(String(row.value)); };
    const cardCrop = (c: string) => (resolveCrop(c) ? cropLabel(c) : nameAt(c));
    // the farmer's own crops first
    const orderedUses = labelUses ? [...labelUses.uses].sort((a, b) => Number(isMineCrop(b.crop)) - Number(isMineCrop(a.crop))) : [];
    const facts: Array<{ icon: LucideIcon; label: string; value: string | null }> = [
      { icon: Sprout, label: t('market.shop.used_on'), value: showCards ? null : cropsOf(open).join(', ') || null },
      { icon: Bug, label: t('market.shop.works_against'), value: against || null },
      { icon: FlaskConical, label: t('market.shop.contains'), value: open.contains },
      { icon: SprayCan, label: t('market.shop.how_to_use'), value: dose || usage || null },
      { icon: CalendarClock, label: t('market.shop.wait_before_harvest'), value: open.waitDays != null ? t('market.shop.wait_days', { count: open.waitDays }) : null },
      { icon: ShieldAlert, label: t('market.shop.safety'), value: safety || null },
      { icon: Info, label: t('market.product.description'), value: description || null },
    ];
    return (
      <div className="space-y-3 pb-24">
        <button type="button" onClick={() => setOpenId(null)} aria-label={t('market.cart.continue_shopping')} className="lf-round border border-border bg-card text-foreground"><ArrowLeft size={20} aria-hidden className="rtl:rotate-180" /></button>
        <Photo src={open.image} className="aspect-[4/3] w-full rounded-[var(--lf-r)] border border-border" />
        <div>
          <h2 className="lf-head break-words">{nameOf(open)}</h2>
          {nameOf(open) !== open.name && <p className="lf-cap break-words text-muted-foreground">{open.name}</p>}
          {(open.company || open.brand) && <p className="lf-lab font-normal text-muted-foreground">{open.company || open.brand}</p>}
          {soldBy(open.id) && <p className="lf-cap mt-1 inline-flex rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">{soldBy(open.id)}</p>}
          {(open.type || open.organic) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {open.type && <span className="lf-cap rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">{typeLabel(open.type)}</span>}
              {open.organic && <span className="lf-cap inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary"><Leaf size={13} aria-hidden />{t('market.categories.organic')}</span>}
            </div>
          )}
          {open.packs.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {open.packs.map((x) => <span key={x} className="lf-cap rounded-full border border-border bg-card px-2.5 py-0.5 font-semibold text-foreground" style={num}>{x}</span>)}
            </div>
          )}
        </div>
        {(said.translated || said.working) && (
          <button type="button" onClick={() => setShowOriginal((v) => !v)} aria-pressed={showOriginal} disabled={said.working && !said.translated}
            className="lf-cap inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 font-semibold text-foreground disabled:text-muted-foreground" style={{ minHeight: 'var(--lf-tap)' }}>
            <Languages size={16} aria-hidden className="text-primary" />
            {said.working && !said.translated ? t('market.shop.translating') : showOriginal ? t('market.shop.show_translated') : t('market.shop.show_original')}
          </button>
        )}
        {showCards && labelUses && (
          <LabelUseCards uses={orderedUses} asOf={labelUses.asOf} language={lang} cropName={cardCrop} nameOf={nameAt} isMine={isMineCrop} />
        )}
        {facts.some((f) => f.value) && (
          <div className="overflow-hidden rounded-[var(--lf-r)] border border-border bg-card">
            {facts.filter((f) => f.value).map((f, i) => (
              <section key={f.label} className={cn('flex gap-3 p-3', i > 0 && 'border-t border-border')}>
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><f.icon size={18} /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="lf-cap font-bold text-muted-foreground">{f.label}</h3>
                  <p className="lf-lab whitespace-pre-line break-words font-normal text-foreground" style={{ lineHeight: 1.55, ...num }}>{f.value}</p>
                </div>
              </section>
            ))}
          </div>
        )}
        {said.translated && !showOriginal && <p className="lf-cap text-muted-foreground">{t('market.shop.auto_translated')}</p>}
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
  return (
    <div className={cn('space-y-3', count > 0 && 'pb-20')}>
      {/* one row: search and the filter button; the choices open in place only when asked for */}
      <div className="flex items-center gap-2">
        <label className="lf-landsel min-w-0 flex-1">
          <Search size={20} aria-hidden className="shrink-0 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('market.ui.search_products')} aria-label={t('market.ui.search_products')}
            className="min-w-0 flex-1 bg-transparent font-medium text-foreground outline-none placeholder:text-muted-foreground" />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label={t('market.shop.clear')} className="-me-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground"><X size={18} aria-hidden /></button>
          )}
        </label>
        {filterChoices > 0 && (
          <button type="button" onClick={() => setFiltersOpen((v) => !v)} aria-expanded={filtersOpen} aria-label={t('market.shop.filter')}
            className={cn('lf-round relative shrink-0 border', filtersOpen || activeFilters > 0 ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground')}>
            <SlidersHorizontal size={20} aria-hidden />
            {activeFilters > 0 && (
              <span className="lf-cap absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border border-background bg-foreground px-1 font-bold text-background" style={num}>{activeFilters}</span>
            )}
          </button>
        )}
      </div>
      {filtersOpen && filterChoices > 0 && (
        <div className="space-y-2 rounded-[var(--lf-r)] border border-border bg-card p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {anyForMe && (
              <button type="button" aria-pressed={mineOnly} onClick={() => setMineOnly((v) => !v)}
                className={cn('lf-cap inline-flex items-center gap-1.5 rounded-full border px-3 font-semibold', mineOnly ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground')}
                style={{ minHeight: 'var(--lf-tap)' }}><Sprout size={15} aria-hidden />{t('market.shop.for_my_crops')}</button>
            )}
            {types.length > 1 ? types.map((x) => (
              <button key={x} type="button" aria-pressed={type === x} onClick={() => setType(type === x ? null : x)}
                className={cn('lf-cap inline-flex items-center gap-1.5 rounded-full border px-3 font-semibold', type === x ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground')}
                style={{ minHeight: 'var(--lf-tap)' }}>{typeLabel(x)}</button>
            )) : cats.map((c) => (
              <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(category === c.id ? null : c.id)}
                className={cn('lf-cap inline-flex items-center gap-1.5 rounded-full border px-3 font-semibold', category === c.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground')}
                style={{ minHeight: 'var(--lf-tap)' }}>{c.name}</button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="lf-cap text-muted-foreground" style={num}>{t('market.shop.results', { count: shown.length })}</p>
            <div className="flex gap-1.5">
              {activeFilters > 0 && (
                <button type="button" onClick={clearFilters} className="lf-cap rounded-full px-3 font-semibold text-foreground underline underline-offset-4" style={{ minHeight: 'var(--lf-tap)' }}>{t('market.shop.clear')}</button>
              )}
              <button type="button" onClick={() => setFiltersOpen(false)} className="lf-cap rounded-full bg-primary px-4 font-bold text-primary-foreground" style={{ minHeight: 'var(--lf-tap)' }}>{t('market.shop.show_results')}</button>
            </div>
          </div>
        </div>
      )}
      {!filtersOpen && activeFilters > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeList.map((f) => (
            <button key={f.key} type="button" onClick={f.clear} aria-label={`${t('market.shop.clear')}: ${f.label}`}
              className="lf-cap inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pe-2 ps-3 font-semibold text-primary">
              <span className="max-w-[10rem] truncate">{f.label}</span><X size={15} aria-hidden />
            </button>
          ))}
          <span className="lf-cap text-muted-foreground" style={num}>{t('market.shop.results', { count: shown.length })}</span>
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
                  <span className="lf-lab line-clamp-2 break-words text-foreground">{nameOf(p)}</span>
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
