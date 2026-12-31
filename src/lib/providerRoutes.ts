import { WORKSPACE_HOME } from '@/lib/accountRoles';

/** Routes of the Provider Workspace (children of the provider layout). */
const HOME = WORKSPACE_HOME.SERVICE_PROVIDER;
const BUSINESS = `${HOME}/business`;

export const PROVIDER_ROUTES = {
  home: HOME,
  requests: `${HOME}/requests`,
  card: `${HOME}/card`,
  business: BUSINESS,
  profile: `${BUSINESS}/profile`,
  services: `${BUSINESS}/services`,
  serviceNew: `${BUSINESS}/services/new`,
  serviceEdit: (id: string) => `${BUSINESS}/services/${id}`,
  hours: `${BUSINESS}/hours`,
  daysOff: `${BUSINESS}/days-off`,
  equipment: `${BUSINESS}/equipment`,
  nursery: `${BUSINESS}/nursery`,
  /** The credit book: who owes, who paid. */
  credit: `${HOME}/credit`,
  creditNew: `${HOME}/credit/new`,
  creditPerson: (id: string) => `${HOME}/credit/${id}`,
  creditEntry: (id: string, kind: 'work' | 'payment') => `${HOME}/credit/${id}/${kind}`,
  creditJob: (requestId: string) => `${HOME}/credit/job/${requestId}`,
} as const;
