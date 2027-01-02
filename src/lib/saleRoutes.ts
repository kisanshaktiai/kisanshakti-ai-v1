/** Routes of the produce sale and the account book. */
export const SALE_ROUTES = {
  /** The Sale tab of the farmer's Market page. */
  home: '/app/market?tab=sell',
  add: '/app/market/sell',
  order: (id: string) => `/app/market/sell/order/${encodeURIComponent(id)}`,
  /** Where and when he sells. */
  place: '/app/market/place',
  rules: '/app/market/rules',
  problem: (id: string) => `/app/market/sell/order/${encodeURIComponent(id)}/problem`,
  record: (id: string) => `/app/market/sell/order/${encodeURIComponent(id)}/record`,
  account: '/app/account-book',
} as const;

export const CUSTOMER_ROUTES = {
  home: '/customer',
  goods: (id: string) => `/customer/goods/${encodeURIComponent(id)}`,
  orders: '/customer/orders',
  rules: '/customer/rules',
  problem: (id: string) => `/customer/orders/${encodeURIComponent(id)}/problem`,
  record: (id: string) => `/customer/orders/${encodeURIComponent(id)}/record`,
} as const;

/** The rules page, and where it goes on to once both are agreed: "sell", "place", or the goods a customer was booking. */
export const rulesThen = (role: 'FARMER' | 'CUSTOMER', then: string) => `${role === 'FARMER' ? SALE_ROUTES.rules : CUSTOMER_ROUTES.rules}?then=${encodeURIComponent(then)}`;
export function afterRules(role: 'FARMER' | 'CUSTOMER', then: string | null): string {
  if (role === 'FARMER') return then === 'sell' ? SALE_ROUTES.add : then === 'place' ? SALE_ROUTES.place : SALE_ROUTES.home;
  return then ? CUSTOMER_ROUTES.goods(then) : CUSTOMER_ROUTES.home;
}
