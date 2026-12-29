/**
 * The signed-in farmer's plans, usage and payment history.
 *
 * The browser has no grant on these tables (and the plan policies reach into
 * user_tenants), so it reads them here. The farmer comes only from the verified
 * session. Each section fails on its own: null means "could not be read",
 * an empty list means "read, nothing there".
 */

const USAGE_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

export interface SubscriptionOverview {
  plans: Record<string, unknown>[] | null;
  usage: Record<string, unknown>[] | null;
  payments: Record<string, unknown>[] | null;
}

async function section(
  name: string,
  run: () => PromiseLike<{ data: any; error: any }>,
): Promise<Record<string, unknown>[] | null> {
  try {
    const { data, error } = await run();
    if (!error) return data ?? [];
    console.error(`[farmer-subscription] ${name} read failed`, error.message);
  } catch (e) {
    console.error(`[farmer-subscription] ${name} read failed`, e instanceof Error ? e.message : e);
  }
  return null;
}

export async function readSubscriptionOverview(
  admin: any,
  farmer: { id: string; tenant_id: string },
): Promise<SubscriptionOverview> {
  const since = new Date(Date.now() - USAGE_WINDOW_MS).toISOString();
  const [plans, usage, payments] = await Promise.all([
    section("plans", () => admin.rpc("get_farmer_subscription_plans", { p_tenant_id: farmer.tenant_id })),
    section("usage", () => admin.from("subscription_usage_logs")
      .select("*")
      .eq("tenant_id", farmer.tenant_id)
      .eq("farmer_id", farmer.id)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(500)),
    // payment_records has no farmer column: a payment is this farmer's only
    // when its invoice says so. Unlinked tenant payments are never returned.
    section("payments", () => admin.from("payment_records")
      .select("id, tenant_id, invoice_id, amount, currency, status, payment_method, created_at, invoices!inner(farmer_id)")
      .eq("tenant_id", farmer.tenant_id)
      .eq("invoices.farmer_id", farmer.id)
      .order("created_at", { ascending: false })
      .limit(50)),
  ]);

  return {
    plans,
    usage,
    payments: payments?.map(({ invoices: _invoice, ...payment }) => payment) ?? null,
  };
}
