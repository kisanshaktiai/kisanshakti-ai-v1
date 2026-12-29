import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { readSubscriptionOverview } from "../../../supabase/functions/_shared/farmer-subscription.ts";

const farmer = { id: "farmer-1", tenant_id: "tenant-1" };

function fakeAdmin(failing: string[] = []) {
  const filters: Record<string, [string, unknown][]> = {};
  const rows: Record<string, unknown[]> = {
    subscription_usage_logs: [{ id: "u1" }],
    payment_records: [{ id: "p1", invoices: { farmer_id: "farmer-1" } }],
  };
  const result = (name: string, data: unknown[]) =>
    failing.includes(name) ? { data: null, error: { message: "boom" } } : { data, error: null };
  return {
    filters,
    rpc: (name: string, args: Record<string, unknown>) => {
      filters[name] = Object.entries(args);
      return Promise.resolve(result(name, [{ id: "plan-1" }]));
    },
    from: (table: string) => {
      filters[table] = [];
      const query: any = {
        select: () => query,
        eq: (column: string, value: unknown) => (filters[table].push([column, value]), query),
        gte: () => query,
        order: () => query,
        limit: () => Promise.resolve(result(table, rows[table])),
      };
      return query;
    },
  };
}

Deno.test("usage and payments are read only for the session's farmer and tenant", async () => {
  const admin = fakeAdmin();
  const overview = await readSubscriptionOverview(admin, farmer);
  assertEquals(admin.filters.subscription_usage_logs, [["tenant_id", "tenant-1"], ["farmer_id", "farmer-1"]]);
  assertEquals(admin.filters.payment_records, [["tenant_id", "tenant-1"], ["invoices.farmer_id", "farmer-1"]]);
  assertEquals(overview.payments, [{ id: "p1" }]);
});

Deno.test("one failed section does not erase the others", async () => {
  const overview = await readSubscriptionOverview(fakeAdmin(["subscription_usage_logs"]), farmer);
  assertEquals(overview.usage, null);
  assertEquals(overview.plans, [{ id: "plan-1" }]);
  assertEquals(overview.payments, [{ id: "p1" }]);
});
