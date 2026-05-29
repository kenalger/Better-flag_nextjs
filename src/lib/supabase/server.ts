import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

export class SupabaseNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupabaseNotConfiguredError";
  }
}

let warned = false;
export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const looksReal =
    !!url &&
    !!key &&
    !url.includes("your-project-ref") &&
    !key.startsWith("your-");
  if (!looksReal && !warned) {
    warned = true;
    // eslint-disable-next-line no-console
    console.warn(
      "[supabase] NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are missing or still placeholders. " +
        "Database reads will return empty results. Fill in .env.local with real values from the Supabase dashboard.",
    );
  }
  return looksReal;
}

export function createSupabaseServerClient() {
  if (!isSupabaseConfigured()) {
    throw new SupabaseNotConfiguredError(
      "Supabase env vars are missing or placeholder. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
    );
  }
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false },
    },
  );
}

export function createSupabaseAdminClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. Required for write/sync operations.",
    );
  }
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceKey,
    { auth: { persistSession: false } },
  );
}
