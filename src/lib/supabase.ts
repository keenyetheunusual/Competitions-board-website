import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AdminProfile } from '../types/competition';

let clientInstance: SupabaseClient | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;

/**
 * Initializes and returns the browser Supabase client using publishable credentials from /api/auth/config.
 * Sessions are safely persisted in localStorage with auto-refresh tokens enabled.
 */
export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (clientInstance) return clientInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const res = await fetch('/api/auth/config');
      if (!res.ok) {
        console.warn('[Supabase Client] /api/auth/config returned status', res.status);
        return null;
      }
      const data = await res.json();
      if (!data.configured || !data.supabaseUrl || !data.supabaseAnonKey) {
        console.warn('[Supabase Client] Credentials not configured on server');
        return null;
      }

      clientInstance = createClient(data.supabaseUrl, data.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });

      return clientInstance;
    } catch (err) {
      console.error('[Supabase Client] Error initializing client:', err);
      return null;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/**
 * Verifies if an authenticated user exists in public.admin_users and holds an authorized role.
 * Executes through the user's authenticated session so that PostgreSQL RLS is_admin() applies.
 */
export async function verifyAdminProfile(
  client: SupabaseClient,
  userId: string
): Promise<{ verified: boolean; profile: AdminProfile | null; error?: string }> {
  try {
    const { data, error } = await client
      .from('admin_users')
      .select('user_id, email, role, created_at')
      .eq('user_id', userId);

    if (error) {
      return {
        verified: false,
        profile: null,
        error: error.message || 'Database query error during administrator verification.',
      };
    }

    if (!data || data.length === 0) {
      return {
        verified: false,
        profile: null,
        error: 'Access Denied: Your account is authenticated, but is not registered in the Competitions Board administrative roster.',
      };
    }

    const row = data[0];
    if (row.role !== 'admin' && row.role !== 'super_admin') {
      return {
        verified: false,
        profile: null,
        error: `Access Denied: Account role '${row.role}' is not authorized for Competitions Board administrative access.`,
      };
    }

    return {
      verified: true,
      profile: {
        userId: row.user_id,
        email: row.email,
        role: row.role as 'super_admin' | 'admin',
        createdAt: row.created_at,
      },
    };
  } catch (err: any) {
    return {
      verified: false,
      profile: null,
      error: err.message || 'Unexpected failure while verifying administrator privileges.',
    };
  }
}
