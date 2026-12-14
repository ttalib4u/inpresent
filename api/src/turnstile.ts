const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstile(token: string, ip?: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) throw new Error("TURNSTILE_SECRET_KEY is not set in .env");

  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set("remoteip", ip);

  const res = await fetch(VERIFY_URL, { method: "POST", body: form });
  const data = (await res.json()) as { success: boolean; "error-codes"?: string[] };
  if (!data.success) console.warn("Turnstile check failed:", data["error-codes"]);
  return data.success === true;
}