import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** A product of the farmer's tenant as the Shop shows it. */
export interface ShopItem {
  id: string;
  name: string;
  brand: string | null;
  company: string | null;
  description: string | null;
  price: number | null;
  unit: string | null;
  image: string | null;
  packs: string[];
  categoryId: string | null;
  inStock: boolean;
  contains: string | null;
  howToUse: string | null;
  method: string | null;
  safety: string | null;
  /** crop names as stored; the screen shows them in the farmer's language */
  crops: string[];
  /** pesticide, fungicide, herbicide, fertilizer … as stored */
  type: string | null;
  organic: boolean;
  /** what the label says it works against, as stored */
  pests: string[];
  diseases: string[];
  weeds: string[];
  /** days to wait between the last application and harvest, from the product label data */
  waitDays: number | null;
  /** stored translations of the name and dose, by language code */
  translations: Record<string, { name?: string; dosage?: string }>;
  /** false when another company sells it (the tenant chose to show products it does not keep) */
  own: boolean;
  /** who receives the order, when the route names it */
  seller: string | null;
}

type Json = Record<string, unknown>;
const str = (v: unknown): string => (v == null ? '' : String(v));

const text = (v: unknown): string | null => {
  if (v == null) return null;
  if (typeof v === 'string') return v.trim() || null;
  if (Array.isArray(v)) {
    const parts = v.map((x: unknown) => {
      if (typeof x === 'string') return x;
      if (!x || typeof x !== 'object') return '';
      const o = x as Json;
      return [o.name, o.percentage != null ? `${str(o.percentage)}%` : null, o.formulation].filter(Boolean).map(str).join(' ');
    }).filter(Boolean);
    return parts.length ? parts.join(' + ') : null;
  }
  return null;
};
const cropList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string' && c.trim() !== '').map((c) => c.trim()) : []);

const translationsOf = (v: unknown): ShopItem['translations'] => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: ShopItem['translations'] = {};
  for (const [lang, entry] of Object.entries(v as Json)) {
    // the catalogue stores a plain string for some products: that is the product's name in the language
    if (typeof entry === 'string') { if (entry.trim()) out[lang] = { name: entry.trim() }; continue; }
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Json;
    out[lang] = { name: typeof e.name === 'string' ? e.name : undefined, dosage: typeof e.dosage === 'string' ? e.dosage : undefined };
  }
  return out;
};
const days = (v: unknown): number | null => { const n = Number(v); return v != null && Number.isFinite(n) && n >= 0 ? n : null; };

const firstImage = (own: unknown, master: unknown): string | null => {
  if (Array.isArray(own) && typeof own[0] === 'string' && own[0]) return own[0];
  const list: unknown[] = Array.isArray(master) ? master : [];
  const pick = list.find((i) => !!(i as Json | null)?.is_primary) ?? list[0];
  if (typeof pick === 'string') return pick;
  const url = (pick as Json | undefined)?.url;
  return typeof url === 'string' ? url : null;
};

type RpcResult = { data: unknown; error: { code?: string; message: string } | null };
/** Database routes newer than the generated types are called by name. */
const callRoute = (fn: string, args?: Json): Promise<RpcResult> =>
  (supabase.rpc as unknown as (f: string, a?: Json) => Promise<RpcResult>).call(supabase, fn, args);
/** PGRST202 / 42883: the route is not in the database yet. */
const routeMissing = (e: { code?: string } | null) => e?.code === 'PGRST202' || e?.code === '42883';
const packList = (v: unknown): string[] => (Array.isArray(v)
  ? v.map((x) => (typeof x === 'string' ? x : str((x as Json | null)?.size ?? (x as Json | null)?.label))).filter(Boolean) : []);

/** One row of the route `farmer_shop_products` as a Shop item. */
function fromRoute(r: Json): ShopItem {
  const price = Number(r.price_per_unit);
  return {
    id: str(r.id), name: str(r.name), brand: r.brand ? str(r.brand) : null, company: r.company_name ? str(r.company_name) : null,
    description: text(r.description), price: Number.isFinite(price) && price > 0 ? price : null, unit: r.unit_type ? str(r.unit_type) : null,
    image: firstImage(r.images, r.master_images), packs: packList(r.pack_sizes), categoryId: r.category_id ? str(r.category_id) : null,
    inStock: r.availability_status !== 'out_of_stock',
    contains: text(r.active_ingredients), howToUse: text(r.dosage_instructions), method: text(r.application_method), safety: text(r.safety_precautions),
    crops: cropList(r.suitable_crops),
    type: r.product_type ? str(r.product_type).toLowerCase() : null, organic: r.is_organic === true,
    pests: cropList(r.pest_targets), diseases: cropList(r.disease_targets), weeds: cropList(r.weed_targets),
    waitDays: days(r.waiting_period_days), translations: translationsOf(r.translations),
    own: r.is_own !== false, seller: r.seller_name ? str(r.seller_name) : null,
  };
}

const COLUMNS = 'id, name, brand, description, images, price_per_unit, unit_type, category_id, availability_status, active_ingredients, dosage_instructions, application_method, safety_precautions, master_product_id, company_id, suitable_crops, product_type, is_organic, target_pests, target_diseases, waiting_period_days';

/**
 * The tenant's active products (the database only returns the farmer's own tenant) and their categories.
 * Photos and pack sizes come from the linked master product when the tenant row has none.
 * The master and company lookups are extras: when they are refused the products still show.
 */
export function useShopProducts() {
  return useQuery({
    queryKey: ['shop-products'],
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<{ items: ShopItem[]; categories: Array<{ id: string; name: string }> }> => {
      // The farmer route first (it reads with the verified PIN session); the direct table read is the
      // fallback for a database that does not have the route yet.
      const route = await callRoute('farmer_shop_products');
      if (!route.error && Array.isArray(route.data)) {
        const rowsR = route.data as Json[];
        const seen = new Map<string, string>();
        for (const r of rowsR) if (r.category_id && r.category_name) seen.set(str(r.category_id), str(r.category_name));
        return { items: rowsR.map(fromRoute).filter((p) => p.name), categories: Array.from(seen, ([id, name]) => ({ id, name })) };
      }
      if (route.error && !routeMissing(route.error)) throw new Error(route.error.message);
      const { data, error } = await supabase.from('products').select(COLUMNS).eq('is_active', true).order('name').limit(500);
      if (error) throw error;
      const rows = (data ?? []) as unknown as Json[];
      const ids = (key: string) => Array.from(new Set(rows.map((r) => r[key]).filter(Boolean).map(str)));
      const masterIds = ids('master_product_id');
      const companyIds = ids('company_id');
      const categoryIds = ids('category_id');
      const none = Promise.resolve({ data: [] as Json[] });
      const [masters, companies, cats] = await Promise.all([
        masterIds.length ? supabase.from('master_products').select('id, images, available_pack_sizes').in('id', masterIds) : none,
        companyIds.length ? supabase.from('master_companies').select('id, name').in('id', companyIds) : none,
        categoryIds.length ? supabase.from('product_categories').select('id, name').in('id', categoryIds) : none,
      ]);
      const list = (res: { data: unknown }) => (Array.isArray(res.data) ? (res.data as Json[]) : []);
      const master = new Map(list(masters).map((m) => [str(m.id), m]));
      const company = new Map(list(companies).map((c) => [str(c.id), str(c.name)]));
      const items: ShopItem[] = rows.map((r) => {
        const m = master.get(str(r.master_product_id));
        const packs = packList(m?.available_pack_sizes);
        const price = Number(r.price_per_unit);
        return {
          id: str(r.id), name: str(r.name), brand: r.brand ? str(r.brand) : null,
          company: company.get(str(r.company_id)) || null, description: text(r.description),
          price: Number.isFinite(price) && price > 0 ? price : null, unit: r.unit_type ? str(r.unit_type) : null,
          image: firstImage(r.images, m?.images), packs, categoryId: r.category_id ? str(r.category_id) : null,
          inStock: r.availability_status !== 'out_of_stock',
          contains: text(r.active_ingredients), howToUse: text(r.dosage_instructions), method: text(r.application_method), safety: text(r.safety_precautions),
          crops: cropList(r.suitable_crops),
          type: r.product_type ? str(r.product_type).toLowerCase() : null, organic: r.is_organic === true,
          pests: cropList(r.target_pests), diseases: cropList(r.target_diseases), weeds: [],
          waitDays: days(r.waiting_period_days), translations: {},
          own: true, seller: null,
        };
      }).filter((p) => p.name);
      const categories = list(cats).map((c) => ({ id: str(c.id), name: str(c.name) })).filter((c) => c.name);
      return { items, categories };
    },
  });
}

export interface ShopOrder { id: string; order_number: string; order_status: string; payment_status: string; payment_method: string | null; total_amount: number; created_at: string }

/** The farmer's own orders, newest first. */
export function useShopOrders(enabled: boolean) {
  return useQuery({
    queryKey: ['shop-orders'],
    enabled,
    staleTime: 60 * 1000,
    queryFn: async (): Promise<ShopOrder[]> => {
      const route = await callRoute('farmer_my_orders');
      if (!route.error && Array.isArray(route.data)) return route.data as ShopOrder[];
      if (route.error && !routeMissing(route.error)) throw new Error(route.error.message);
      const { data, error } = await supabase.from('sales_orders')
        .select('id, order_number, order_status, payment_status, payment_method, total_amount, created_at')
        .order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as ShopOrder[];
    },
  });
}

/**
 * Places the order through the database route `farmer_place_order` (prices and names are set by the server).
 * `requestId` is the same for one checkout, so a repeated tap on a weak network cannot make two orders.
 */
export async function placeShopOrder(lines: Array<{ id: string; quantity: number }>, requestId: string, notes: string) {
  const { data, error } = await callRoute('farmer_place_order', {
    p_items: lines.map((l) => ({ product_id: l.id, quantity: l.quantity })),
    p_request_id: requestId,
    p_delivery_address: null,
    p_notes: notes.trim() || null,
  });
  if (error) {
    // PGRST202 / 42883: the route is not in the database yet
    throw Object.assign(new Error(error.message), { notReady: routeMissing(error) });
  }
  return data as { order_id: string; order_number: string; total_amount: number };
}
