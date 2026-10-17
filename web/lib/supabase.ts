import { createClient } from "@supabase/supabase-js";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable: ${name}`);
  return v;
}

/** Read-only client (RLS lets anon/publishable keys SELECT products and price_history only). */
export function publicClient() {
  return createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false },
  });
}

/** Server-only client with write access. Import only from route handlers / server code. */
export function adminClient() {
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Missing environment variable: SUPABASE_SECRET_KEY");
  return createClient(need("NEXT_PUBLIC_SUPABASE_URL"), key, { auth: { persistSession: false } });
}
