/** Routes of the produce sale and the account book. */
export const SALE_ROUTES = {
  /** The Sale tab of the farmer's Market page. */
  home: '/app/market?tab=sell',
  add: '/app/market/sell',
  order: (id: string) => `/app/market/sell/order/${encodeURIComponent(id)}`,
  account: '/app/account-book',
} as const;

export const CUSTOMER_ROUTES = {
  home: '/customer',
  goods: (id: string) => `/customer/goods/${encodeURIComponent(id)}`,
  orders: '/customer/orders',
} as const;
