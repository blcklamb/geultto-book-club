import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

// Never attach browser cookies or expose this credential in client components.
export function createSupabaseAdminClient(errorMessage = "Supabase 서버 설정이 필요합니다.") {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error(errorMessage);
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createTypedSupabaseAdminClient() {
  return createSupabaseAdminClient() as ReturnType<typeof createClient<Database>>;
}
