// Checks Supabase Auth access tokens sent by the browser as "Authorization: Bearer <jwt>".
// getClaims() verifies the signature locally against the project's published signing keys
// (asymmetric keys, the default for new projects) and falls back to asking the Auth server
// for projects still on the legacy shared secret.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface Identity { uid: string; email: string; username?: string; provider?: string }

export class SupabaseAuth {
  private client: SupabaseClient;
  private cache = new Map<string, { id: Identity; until: number }>();
  constructor(url: string, publishableKey: string) {
    this.client = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  }
  /** Returns the verified identity, or null for a missing, expired or forged token. */
  async verify(jwt: string | undefined): Promise<Identity | null> {
    if (!jwt) return null;
    const now = Date.now();
    const hit = this.cache.get(jwt);
    if (hit && hit.until > now) return hit.id;
    const { data, error } = await this.client.auth.getClaims(jwt);
    if (error || !data?.claims?.sub) return null;
    const c = data.claims as Record<string, any>;
    if (c.role !== 'authenticated') return null; // anon keys are JWTs too
    const meta = c.user_metadata ?? {};
    const id: Identity = {
      uid: String(c.sub), email: String(c.email ?? ''),
      username: typeof meta.username === 'string' ? meta.username : typeof meta.full_name === 'string' ? meta.full_name : undefined,
      provider: c.app_metadata?.provider,
    };
    // cache until shortly before the token expires, at most 5 minutes
    const until = Math.min(now + 5 * 60000, (Number(c.exp) || 0) * 1000 - 5000);
    if (until > now) {
      if (this.cache.size > 5000) this.cache.clear();
      this.cache.set(jwt, { id, until });
    }
    return id;
  }
}
