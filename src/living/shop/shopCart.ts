import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

/** One product the farmer can buy: a row of the tenant's own catalogue (public.products). */
export interface ShopProduct {
  id: string;
  name: string;
  company?: string | null;
  price: number | null;
  unit?: string | null;
  image?: string | null;
}
export interface CartLine extends ShopProduct { quantity: number }

/**
 * The farmer's cart, kept on this phone so it survives a weak network and a closed app.
 * The chat's product tiles and the Shop both add to this one cart. Prices here are for display;
 * the order itself is priced by the server from the tenant's catalogue.
 */
interface ShopCartState {
  lines: CartLine[];
  setQuantity: (product: ShopProduct, quantity: number) => void;
  clear: () => void;
}

export const MAX_QUANTITY = 999;

export const useShopCart = create<ShopCartState>()(
  persist(
    (set) => ({
      lines: [],
      setQuantity: (product, quantity) => set((s) => {
        const q = Math.max(0, Math.min(MAX_QUANTITY, Math.floor(quantity)));
        const rest = s.lines.filter((l) => l.id !== product.id);
        if (q === 0) return { lines: rest };
        const at = s.lines.findIndex((l) => l.id === product.id);
        const line: CartLine = { ...product, quantity: q };
        // keep the line where it was, so the cart does not jump while the farmer taps + and −
        return { lines: at < 0 ? [...rest, line] : s.lines.map((l) => (l.id === product.id ? line : l)) };
      }),
      clear: () => set({ lines: [] }),
    }),
    { name: 'ks_shop_cart_v1', storage: createJSONStorage(() => localStorage) },
  ),
);

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
export const cartTotal = (lines: CartLine[]) => lines.reduce((n, l) => n + (l.price ?? 0) * l.quantity, 0);

/** Rupees in the app language's grouping with 0-9 digits. */
export function formatMoney(amount: number, language: string): string {
  try {
    return new Intl.NumberFormat(`${language || 'en'}-IN-u-nu-latn`, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
  } catch { return `₹${Math.round(amount)}`; }
}
