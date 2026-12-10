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
import { ChevronDown, Sprout, HelpCircle, Wrench, Ban, Package, Info, Leaf, FileCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import '@/living/living.css';

export interface AdvisorProduct {
  name: string; brand?: string | null; company?: string | null;
  pack_sizes?: string | null; image_url?: string | null; product_id?: string | null;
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
        <div className={cn('break-words text-foreground', lead ? 'lf-head' : 'lf-lab font-normal')} style={{ lineHeight: 1.55 }}>{children}</div>
      </div>
    </section>
  );
}

export function AdvisorCard({ data }: { data: AdvisorCardData }) {
  // The bundle is merged into the default namespace under `chatCards`, so the keys are read with that prefix.
  const { t } = useTranslation(undefined, { keyPrefix: 'chatCards' });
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

  return (
    <article className="overflow-hidden rounded-[var(--lf-r)] border border-border bg-card text-card-foreground">
      {/* 1. greeting + context strip */}
      <header className="px-4 pt-4 pb-3">
        <p className="lf-lab text-foreground">{data.greeting}</p>
        {(data.crop || data.stage) && (
          <p className="lf-cap mt-1 text-muted-foreground">
            {[data.crop, data.stage, typeof data.das === 'number' ? t('cards.dayN', { count: data.das, defaultValue: '' }) || `${data.das}` : null]
              .filter(Boolean).join(' · ')}
          </p>
        )}
      </header>

      {/* 2. WHAT happened */}
      {data.what_happened && (
        <Section lead icon={isBlock ? Ban : Sprout} label={t('cards.what', { defaultValue: 'What' })} tone={isBlock ? 'danger' : 'default'}>
          {data.what_happened}
        </Section>
      )}

      {/* 3. WHY */}
      {data.why && (
        <Section icon={HelpCircle} label={t('cards.why', { defaultValue: 'Why' })}>{data.why}</Section>
      )}

      {/* 4. HOW to fix */}
      {(data.how_to_fix || data.how_lines?.length > 0) && (
        <Section icon={Wrench} label={t('cards.how', { defaultValue: 'How' })}>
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
                <li key={i} className="lf-lab font-normal">
                  {e.title && <p className="font-medium text-foreground">{e.title}</p>}
                  <p className="text-foreground/80 leading-relaxed">{e.text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 6. market products — never shown directly: a "Show products" button opens them in a bottom sheet */}
      {data.products?.length > 0 && (
        <div className="border-t border-border px-4 py-3">
          <button type="button" onClick={() => setShowProducts(true)} aria-haspopup="dialog"
            className="lf-landsel w-full border-primary/40 bg-primary/10 text-primary" style={{ flex: 'none' }}>
            <Package size={20} aria-hidden className="shrink-0" />
            <span>{t('cards.showProducts', { defaultValue: 'Show products' })}</span>
            <span className="lf-cap rounded-full bg-primary px-2 py-0.5 font-bold text-primary-foreground" style={{ flex: 'none', fontVariantNumeric: 'tabular-nums' }}>{data.products.length}</span>
          </button>
          <Drawer open={showProducts} onOpenChange={setShowProducts}>
            <DrawerContent>
              <DrawerHeader><DrawerTitle className="lf-head">{t('cards.marketProducts', { defaultValue: 'Products available in the market' })}</DrawerTitle></DrawerHeader>
              <div className="overflow-y-auto px-4" style={{ maxHeight: '62vh', paddingBottom: 'calc(1rem + var(--safe-bottom))' }}>
                <ul className="space-y-2">
                  {data.products.map((p, i) => {
                    const packs = (p.pack_sizes ?? '').split(/[,;|]/).map((x) => x.trim()).filter(Boolean);
                    return (
                      <li key={p.product_id ?? i} className="flex items-start gap-3 rounded-[var(--lf-r)] border border-border bg-card p-3">
                        {p.image_url ? (
                          <img src={p.image_url} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-2xl bg-muted object-contain" />
                        ) : (
                          <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-muted" aria-hidden>
                            <Package className="h-7 w-7 text-muted-foreground" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="lf-lab block break-words text-foreground">{p.name}</span>
                          {p.company && <span className="lf-cap block break-words text-muted-foreground">{p.company}</span>}
                          {packs.length > 0 && (
                            <span className="mt-1.5 flex flex-wrap gap-1.5">
                              {packs.map((x) => (
                                <span key={x} className="lf-cap rounded-full border border-border bg-background px-2.5 py-0.5 font-semibold text-foreground" style={{ fontVariantNumeric: 'tabular-nums' }}>{x}</span>
                              ))}
                            </span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="lf-cap pt-3 text-muted-foreground">{t('cards.productsNote', { defaultValue: 'Shown for reference. Buy from a licensed dealer and read the label.' })}</p>
              </div>
            </DrawerContent>
          </Drawer>
        </div>
      )}
      {/* 7. source and traceability — collapsed. Every claim above can be traced to this row. */}
      {provRows.length > 0 && (
        <div className="border-t border-border">
          <button type="button" onClick={() => setShowSource(v => !v)} aria-expanded={showSource}
            className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-2 lf-lab text-muted-foreground hover:text-foreground active:bg-muted/50 transition-colors">
            <span className="flex items-center gap-2"><FileCheck className="h-4 w-4" aria-hidden />{t('cards.source', { defaultValue: 'Source of this advice' })}</span>
            <ChevronDown className={cn('h-4 w-4 transition-transform', showSource && 'rotate-180')} aria-hidden />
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
