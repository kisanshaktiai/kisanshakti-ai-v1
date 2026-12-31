/** Routes of "services near me" in the farmer app (under /app, behind the farmer gates). */
export const FARM_SERVICES_ROUTES = {
  home: '/app/services-near-me',
  /** One kind of work; with a service, that service is chosen when someone offers it. */
  family: (code: string, work?: string) =>
    `/app/services-near-me/${encodeURIComponent(code)}${work ? `?work=${encodeURIComponent(work)}` : ''}`,
  /** What to do with a land between two crops. */
  land: (landId: string) => `/app/services-near-me/land/${encodeURIComponent(landId)}`,
  store: (accountId: string) => `/app/services-near-me/nursery/${accountId}`,
  ask: '/app/services-near-me/ask',
  requests: '/app/services-near-me/requests',
  /** What providers wrote on his account. */
  credit: '/app/services-near-me/credit',
} as const;
