/**
 * ADVISOR CARD — the farmer-facing shape of every decision reply (2026-09-09).
 *
 * Order is the product contract and is fixed:
 *   1. respectful greeting        2. WHAT happened in the field
 *   3. WHY it happened            4. HOW to fix it (product / dose / method / safety / check)
 *   5. other notes (collapsed)    6. products available in the market (collapsed — the farmer taps to open)
 *
 * Rules followed here:
 * - Every colour comes from a theme token (bg-card, text-foreground, border-border, text-success…). No hex, no
 *   inline style, no per-section colour map — a white-label tenant changes the theme and this card follows.
 * - Mobile first: single column, 16px base text, 44px minimum tap targets, no horizontal scroll, safe truncation.
 * - All labels come from i18n (the `chatCards` bundle) — no English string is hard-coded.
 * - Living Farm look: WHAT is the large sentence, HOW is numbered steps; sizes come from src/living/living.css.
 * - The card renders only what the backend sent. An empty field is omitted, never filled with a placeholder.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Sprout, HelpCircle, Wrench, Ban, Package, Info, Leaf, Minus, Plus, ShoppingCart, Banknote, TrendingUp, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import '@/living/living.css';
import { useCropNames } from '@/hooks/useCropNames';

export interface AdvisorProduct {
  name: string; brand?: string | null; company?: string | null;
  pack_sizes?: string | null; image_url?: string | null; product_id?: string | null;
  /** Set only when the farmer's tenant sells this product: the tenant's own product row and its price. */
  tenant_product_id?: string | null; price?: number | null; unit?: string | null;
}

/** The cart the chat adds to. Passed in by the chat screen; without it the catalogue is view-only. */
export interface AdvisorCart {
  /** quantity in the cart per tenant product id */
  quantities: Record<string, number>;
  setQuantity: (product: AdvisorProduct, quantity: number) => void;
  open: () => void;
}

const tapSize = { minHeight: 'var(--lf-tap)', minWidth: 'var(--lf-tap)' } as const;

/** The product catalogue shown inside the chat: two tiles per row with photo, name, company, pack sizes,
 *  and, for products the farmer's tenant sells, the price and an Add to cart button that becomes a − n + stepper. */
function ProductCatalogue({ products, language, cart, note, addLabel, cartLabel }: {
  products: AdvisorProduct[]; language: string; cart?: AdvisorCart; note: string; addLabel: string; cartLabel: string;
}) {
  const money = (() => { try { return new Intl.NumberFormat(`${language || 'en'}-IN-u-nu-latn`, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }); } catch { return null; } })();
  const inCart = cart ? products.reduce((n, p) => n + (p.tenant_product_id ? cart.quantities[p.tenant_product_id] ?? 0 : 0), 0) : 0;
  return (
    <div className="pt-3">
      <ul className="grid grid-cols-2 gap-2">
        {products.map((p, i) => {
          const packs = (p.pack_sizes ?? '').split(/[,;|]/).map((x) => x.trim()).filter(Boolean);
          const canBuy = !!cart && !!p.tenant_product_id;
          const qty = canBuy ? cart.quantities[p.tenant_product_id as string] ?? 0 : 0;
          return (
            <li key={p.product_id ?? i} className="flex min-w-0 flex-col overflow-hidden rounded-[var(--lf-r)] border border-border bg-card">
              {p.image_url ? (
                <img src={p.image_url} alt="" loading="lazy" className="aspect-[4/3] w-full bg-muted object-contain" />
              ) : (
                <span className="grid aspect-[4/3] w-full place-items-center bg-muted" aria-hidden><Package className="h-8 w-8 text-muted-foreground" /></span>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1 p-2.5">
                <span className="lf-lab line-clamp-2 break-words text-foreground">{p.name}</span>
                {p.company && <span className="lf-cap truncate text-muted-foreground">{p.company}</span>}
                {packs.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {packs.slice(0, 3).map((x) => (
                      <span key={x} className="lf-cap rounded-full border border-border bg-background px-2 py-0.5 font-semibold text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>{x}</span>
                    ))}
                    {packs.length > 3 && <span className="lf-cap px-1 py-0.5 text-muted-foreground">+{packs.length - 3}</span>}
                  </span>
                )}
                {canBuy && (
                  <div className="mt-auto pt-1.5">
                    {p.price != null && p.price > 0 && money && (
                      <p className="lf-lab pb-1.5 text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {money.format(p.price)}{p.unit ? <span className="lf-cap font-normal text-muted-foreground"> / {p.unit}</span> : null}
                      </p>
                    )}
                    {qty === 0 ? (
                      <button type="button" onClick={() => cart.setQuantity(p, 1)}
                        className="lf-lab flex w-full items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-primary-foreground active:opacity-90" style={tapSize}>
                        <Plus size={18} aria-hidden />{addLabel}
                      </button>
                    ) : (
                      <div className="flex items-center justify-between rounded-full border border-primary/40 bg-primary/10">
                        <button type="button" aria-label="−" onClick={() => cart.setQuantity(p, qty - 1)} className="grid place-items-center rounded-full text-primary" style={tapSize}><Minus size={18} aria-hidden /></button>
                        <span className="lf-lab text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }} aria-live="polite">{qty}</span>
                        <button type="button" aria-label="+" onClick={() => cart.setQuantity(p, qty + 1)} className="grid place-items-center rounded-full text-primary" style={tapSize}><Plus size={18} aria-hidden /></button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {cart && inCart > 0 && (
        <button type="button" onClick={cart.open}
          className="lf-lab mt-2.5 flex w-full items-center justify-center gap-2 rounded-full bg-foreground px-4 text-background active:opacity-90" style={tapSize}>
          <ShoppingCart size={18} aria-hidden />{cartLabel}
          <span className="lf-cap rounded-full bg-background px-2 py-0.5 font-bold text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>{inCart}</span>
        </button>
      )}
      <p className="lf-cap pt-2.5 text-muted-foreground">{note}</p>
    </div>
  );
}
export interface AdvisorCardData {
  version: number; language: string;
  kind: 'ADVICE' | 'DO_NOT' | 'INFO';
  greeting: string;
  crop?: string | null; stage?: string | null; das?: number | null;
  what_happened: string; why: string; how_to_fix: string;
  how_lines: string[];
  extras: Array<{ title: string; text: string }>;
  options?: Array<{ title: string; text: string }>;
  economics?: { yield_gain_pct?: number | null; cost_min?: number | null; cost_max?: number | null; cost_estimated?: number | null } | null;
  provenance?: {
    rule_id?: string | null; scientific_source?: string | null; scientific_basis?: string | null;
    university_source?: string | null; mode_of_action?: string | null; chemical_class?: string | null;
    resistance_group?: string | null; regulatory_status?: string | null; phi_source?: string | null;
    confidence_score?: number | null;
  } | null;
  products: AdvisorProduct[];
  source?: { rule_id?: string | null; explained_by?: string };
}

function Section({ icon: Icon, label, children, tone = 'default', lead = false }: {
  icon: typeof Sprout; label: string; children: React.ReactNode; tone?: 'default' | 'danger';
  /** the sentence the farmer should read first */
  lead?: boolean;
}) {
  return (
    <section className="flex items-start gap-3 border-t border-border px-4 py-3 first:border-t-0">
      <span className={cn('lf-tile', tone === 'danger' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary')} style={{ width: 'clamp(36px, 10vw, 44px)' }}><Icon className="h-5 w-5" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <h3 className={cn('lf-cap font-bold', tone === 'danger' ? 'text-destructive' : 'text-primary')}>{label}</h3>
        <div className={cn('mt-0.5 break-words text-foreground', lead ? 'lf-head' : 'lf-read')} style={lead ? { lineHeight: 1.5 } : undefined}>{children}</div>
      </div>
    </section>
  );
}

export function AdvisorCard({ data, cart }: { data: AdvisorCardData; cart?: AdvisorCart }) {
  // The bundle is merged into the default namespace under `chatCards`, so the keys are read with that prefix.
  const { t } = useTranslation(undefined, { keyPrefix: 'chatCards' });
  const cropLabel = useCropNames();
  const [showExtras, setShowExtras] = useState(false);
  const [showProducts, setShowProducts] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const prov = data.provenance ?? null;
  const provRows: Array<[string, string]> = prov ? ([
    ['sourceRule', prov.rule_id], ['sourceScience', prov.scientific_source || prov.scientific_basis],
    ['sourceUniversity', prov.university_source], ['sourceMoa', prov.mode_of_action],
    ['sourceResistance', prov.resistance_group], ['sourceRegulatory', prov.regulatory_status],
    ['sourcePhi', prov.phi_source],
  ].filter(([, v]) => !!v) as Array<[string, string]>) : [];
  const isBlock = data.kind === 'DO_NOT';
  const chip = 'lf-cap inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold';
  const rupees = (n: number) => new Intl.NumberFormat(`${(data.language || 'en').split('-')[0]}-IN-u-nu-latn`, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
  const eco = data.economics ?? null;
  const costText = eco && typeof eco.cost_min === 'number' && typeof eco.cost_max === 'number' && eco.cost_max > 0
    ? (eco.cost_min === eco.cost_max ? rupees(eco.cost_max) : `${rupees(eco.cost_min)} – ${rupees(eco.cost_max)}`)
    : eco && typeof eco.cost_estimated === 'number' && eco.cost_estimated > 0 ? rupees(eco.cost_estimated) : null;
  const gainText = eco && typeof eco.yield_gain_pct === 'number' && eco.yield_gain_pct > 0 ? `+${eco.yield_gain_pct}%` : null;
  const confidence = typeof prov?.confidence_score === 'number' ? Math.round(prov.confidence_score * 100) : null;

  return (
    <article className="overflow-hidden rounded-[var(--lf-r)] border border-border bg-card text-card-foreground">
      {/* 1. greeting + context strip */}
      <header className="px-4 pt-4 pb-3">
        <p className="lf-read text-foreground">{data.greeting}</p>
        {/* what the answer is about: crop (in the farmer's language), growth stage and crop age */}
        {(data.crop || data.stage || typeof data.das === 'number') && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {data.crop && <span className={cn(chip, 'bg-primary/10 text-primary')}><Sprout size={14} aria-hidden className="shrink-0" />{cropLabel(data.crop)}</span>}
            {data.stage && <span className={cn(chip, 'bg-muted text-foreground')}>{data.stage}</span>}
            {typeof data.das === 'number' && <span className={cn(chip, 'bg-muted text-foreground')} style={{ fontVariantNumeric: 'tabular-nums' }}>{t('cards.dayN', { count: data.das, defaultValue: '' }) || `${data.das}`}</span>}
          </div>
        )}
      </header>

      {/* 2. WHAT happened */}
      {data.what_happened && (
        <Section lead icon={isBlock ? Ban : Sprout} label={t('cards.whatAsk', { defaultValue: t('cards.what', { defaultValue: 'What' }) })} tone={isBlock ? 'danger' : 'default'}>
          {data.what_happened}
        </Section>
      )}

      {/* 3. WHY */}
      {data.why && (
        <Section icon={HelpCircle} label={t('cards.whyAsk', { defaultValue: t('cards.why', { defaultValue: 'Why' }) })}>{data.why}</Section>
      )}

      {/* 4. HOW to fix */}
      {(data.how_to_fix || data.how_lines?.length > 0) && (
        <Section icon={Wrench} label={t('cards.howAsk', { defaultValue: t('cards.how', { defaultValue: 'How' }) })}>
          {data.how_to_fix && <p>{data.how_to_fix}</p>}
          {data.how_lines?.length > 0 && (
            <ol className="mt-2 space-y-2">
              {data.how_lines.map((line, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground lf-cap font-bold" style={{ fontFamily: 'Inter, system-ui, sans-serif' }} aria-hidden>{i + 1}</span>
                  <span className="min-w-0 flex-1">{line}</span>
                </li>
              ))}
            </ol>
          )}
        </Section>
      )}

      {/* 4a. what it costs and what it gives — only the numbers the answer carries */}
      {(costText || gainText) && (
        <div className="grid grid-cols-2 gap-2 border-t border-border px-4 py-3">
          {costText && (
            <div className="min-w-0 rounded-2xl bg-muted/60 p-2.5">
              <p className="lf-cap flex items-center gap-1 text-muted-foreground"><Banknote size={14} aria-hidden className="shrink-0" />{t('cards.estimatedCost', { defaultValue: 'Estimated cost' })}</p>
              <p className="lf-lab break-words text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>{costText}</p>
            </div>
          )}
          {gainText && (
            <div className="min-w-0 rounded-2xl bg-primary/10 p-2.5">
              <p className="lf-cap flex items-center gap-1 text-muted-foreground"><TrendingUp size={14} aria-hidden className="shrink-0" />{t('cards.expectedYieldGain', { defaultValue: 'Expected yield gain' })}</p>
              <p className="lf-lab break-words text-primary" style={{ fontVariantNumeric: 'tabular-nums' }}>{gainText}</p>
            </div>
          )}
        </div>
      )}

      {/* 4b. other ways to do it — DB alternatives / organic option */}
      {data.options && data.options.length > 0 && (
        <Section icon={Leaf} label={t('cards.otherOptions', { defaultValue: 'Other options' })}>
          <ul className="space-y-1.5">
            {data.options.map((o, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-2 h-1.5 w-1.5 rounded-full bg-muted-foreground/50 shrink-0" aria-hidden />
                <span>{o.title ? <span className="font-medium">{o.title}: </span> : null}{o.text}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 5. other notes — collapsed */}
      {data.extras?.length > 0 && (
        <div className="border-t border-border">
          <button type="button" onClick={() => setShowExtras(v => !v)} aria-expanded={showExtras}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 lf-lab text-muted-foreground hover:text-foreground active:bg-muted/50 transition-colors">
            <span className="flex items-center gap-2"><Info className="h-4 w-4" aria-hidden />{t('cards.moreNotes', { defaultValue: 'Other notes' })} ({data.extras.length})</span>
            <ChevronDown className={cn('h-4 w-4 transition-transform', showExtras && 'rotate-180')} aria-hidden />
          </button>
          {showExtras && (
            <ul className="px-4 pb-3 space-y-3">
              {data.extras.map((e, i) => (
                <li key={i} className="lf-read">
                  {e.title && <p className="font-medium text-foreground">{e.title}</p>}
                  <p className="text-foreground/80 leading-relaxed">{e.text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 6. market products — never shown directly. "Show products" opens the catalogue right here in the chat
          (WhatsApp-catalogue style): a two-column grid of product tiles, no sheet and no sideways scroll. */}
      {data.products?.length > 0 && (
        <div className="border-t border-border px-4 py-3">
          <button type="button" onClick={() => setShowProducts((v) => !v)} aria-expanded={showProducts}
            className="lf-landsel w-full border-primary/40 bg-primary/10 text-primary" style={{ flex: 'none' }}>
            <Package size={20} aria-hidden className="shrink-0" />
            <span>{t('cards.showProducts', { defaultValue: 'Show products' })}</span>
            <span className="lf-cap rounded-full bg-primary px-2 py-0.5 font-bold text-primary-foreground" style={{ flex: 'none', fontVariantNumeric: 'tabular-nums' }}>{data.products.length}</span>
            <ChevronDown size={18} aria-hidden className={cn('shrink-0 transition-transform motion-reduce:transition-none', showProducts && 'rotate-180')} />
          </button>
          {showProducts && (
            <ProductCatalogue products={data.products} language={data.language} cart={cart}
              note={t('cards.productsNote', { defaultValue: 'Shown for reference. Buy from a licensed dealer and read the label.' })}
              addLabel={t('cards.addToCart', { defaultValue: 'Add to cart' })}
              cartLabel={t('cards.viewCart', { defaultValue: 'View cart' })} />
          )}
        </div>
      )}
      {/* 7. source and traceability — collapsed. Every claim above can be traced to this row. */}
      {provRows.length > 0 && (
        <div className="border-t border-border">
          <button type="button" onClick={() => setShowSource(v => !v)} aria-expanded={showSource}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 lf-lab text-muted-foreground hover:text-foreground active:bg-muted/50 transition-colors">
            <span className="flex min-w-0 items-center gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden /><span className="min-w-0 truncate">{t('cards.source', { defaultValue: 'Source of this advice' })}</span></span>
            <span className="flex shrink-0 items-center gap-2">
              {confidence != null && (
                <span className="lf-cap rounded-full bg-primary/10 px-2 py-0.5 font-bold text-primary" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {t('cards.confidence', { defaultValue: 'Confidence' })} {confidence}%
                </span>
              )}
              <ChevronDown className={cn('h-4 w-4 transition-transform', showSource && 'rotate-180')} aria-hidden />
            </span>
          </button>
          {showSource && (
            <dl className="lf-cap px-4 pb-4 space-y-2">
              {provRows.map(([key, value]) => (
                <div key={key} className="flex flex-col gap-0.5">
                  <dt className="text-muted-foreground">{t(`cards.${key}`, { defaultValue: key })}</dt>
                  <dd className="text-foreground/80 break-words">{value}</dd>
                </div>
              ))}
              {typeof prov?.confidence_score === 'number' && (
                <div className="flex flex-col gap-0.5">
                  <dt className="text-muted-foreground">{t('cards.confidence', { defaultValue: 'Confidence' })}</dt>
                  <dd className="text-foreground/80">{Math.round(prov.confidence_score * 100)}%</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      )}
    </article>
  );
}
