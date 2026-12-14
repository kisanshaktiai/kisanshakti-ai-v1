/** Expected PIN form outcomes must not masquerade as runtime failures. */
export async function pinFormResponse(body: unknown, response: Response): Promise<Response> {
  if (!body || typeof body !== "object" || !("action" in body) || !("responseMode" in body) ||
    body.action !== "verifyPin" || body.responseMode !== "form") return response;
  if (response.status !== 401 && response.status !== 429) return response;

  let result: Record<string, unknown>;
  try { result = await response.clone().json(); } catch { return response; }
  const expected = (response.status === 401 && result.error === "invalid_credentials") ||
    (response.status === 429 && result.error === "locked_out");
  if (!expected) return response;

  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  headers.set("Content-Type", "application/json");
  const payload: Record<string, unknown> = { success: false, error: result.error };
  if (typeof result.retryAfterSeconds === "number") payload.retryAfterSeconds = result.retryAfterSeconds;
  return new Response(JSON.stringify(payload), { status: 200, headers });
}