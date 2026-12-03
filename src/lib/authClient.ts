import { AuditEntry, AuthUser } from '../types/telemetry';
import { isSupabaseConfigured, supabaseClient } from './supabase';

// Session token held in JS memory only (never stored in localStorage/sessionStorage)
let memoryBearerToken: string | null = null;

const isGitHubPages = import.meta.env.VITE_GITHUB_PAGES === 'true';
const pagesAuthSetupMessage =
  'Email and password sign-in is not configured for this GitHub Pages deployment. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY as repository Actions variables, then rerun the Pages deployment.';

function authHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'CausalTwin',
  };
  if (memoryBearerToken) {
    headers.Authorization = `Bearer ${memoryBearerToken}`;
  }
  return headers;
}

export function getAuthBearerToken(): string | null {
  return memoryBearerToken;
}

export async function restoreAuthSession(): Promise<AuthUser | null> {
  if (isSupabaseConfigured && supabaseClient) {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error || !data.session?.user) return null;
    const u = data.session.user;
    return {
      id: u.id,
      email: u.email ?? '',
      name:
        (u.user_metadata?.full_name as string | undefined) ??
        u.email?.split('@')[0] ??
        'Engineer',
      role: (u.user_metadata?.role as string | undefined) ?? 'Reliability Engineer',
      provider: u.app_metadata?.provider === 'google' ? 'google' : 'supabase',
    };
  }

  if (isGitHubPages) return null;

  try {
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'include',
      headers: authHeaders(),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: AuthUser };
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
  rememberMe: boolean
): Promise<{ user: AuthUser; error?: undefined } | { user?: undefined; error: string }> {
  if (isSupabaseConfigured && supabaseClient) {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      return { error: error?.message ?? 'Unable to sign in with Supabase.' };
    }
    return {
      user: {
        id: data.user.id,
        email: data.user.email ?? email,
        name:
          (data.user.user_metadata?.full_name as string | undefined) ?? email.split('@')[0],
        role: (data.user.user_metadata?.role as string | undefined) ?? 'Reliability Engineer',
        provider: 'supabase',
      },
    };
  }

  if (isGitHubPages) return { error: pagesAuthSetupMessage };

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify({ email, password, rememberMe }),
    });
    const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
    if (!res.ok || !data.user) {
      return { error: data.error ?? 'Invalid credentials.' };
    }
    if (data.token) memoryBearerToken = data.token;
    return { user: data.user };
  } catch {
    return { error: 'Network error communicating with authentication server.' };
  }
}

export async function registerWithEmailPassword(
  name: string,
  email: string,
  password: string,
  rememberMe: boolean
): Promise<{ user: AuthUser; message?: string; error?: undefined } | { user?: undefined; error: string }> {
  if (isSupabaseConfigured && supabaseClient) {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name, role: 'Reliability Engineer' },
      },
    });
    if (error) {
      return { error: error.message };
    }
    if (!data.user) {
      return { error: 'Account registration failed.' };
    }
    if (!data.session) {
      return {
        error:
          'Account created! Please check your email inbox to confirm your address before signing in.',
      };
    }
    return {
      user: {
        id: data.user.id,
        email: data.user.email ?? email,
        name,
        role: 'Reliability Engineer',
        provider: 'supabase',
      },
    };
  }

  if (isGitHubPages) return { error: pagesAuthSetupMessage };

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify({ name, email, password, rememberMe }),
    });
    const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
    if (!res.ok || !data.user) {
      return { error: data.error ?? 'Registration failed.' };
    }
    if (data.token) memoryBearerToken = data.token;
    return { user: data.user };
  } catch {
    return { error: 'Network error communicating with authentication server.' };
  }
}

export async function triggerGoogleOAuth(): Promise<{ ok: boolean; needsSetup?: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabaseClient) {
    return {
      ok: false,
      needsSetup: true,
      error:
        isGitHubPages
          ? pagesAuthSetupMessage
          : 'Google OAuth via Supabase is not configured in environment variables yet. Configure VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and Google OAuth credentials in your Supabase project, or sign in with Email & Password below.',
    };
  }

  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function requestPasswordReset(
  email: string
): Promise<{ ok: boolean; message: string }> {
  if (isSupabaseConfigured && supabaseClient) {
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) {
      return { ok: false, message: error.message };
    }
    return {
      ok: true,
      message: 'Password reset link sent via Supabase Auth. Check your email inbox.',
    };
  }

  return {
    ok: false,
    message:
      'Automated email password reset links require Supabase Auth / SMTP credentials (VITE_SUPABASE_URL). When signed in, you can update your password anytime under Settings → Account Settings, or register a new local account.',
  };
}

export async function updateUserProfile(
  name: string,
  role: string
): Promise<{ user?: AuthUser; error?: string }> {
  if (isSupabaseConfigured && supabaseClient) {
    const { data, error } = await supabaseClient.auth.updateUser({
      data: { full_name: name, role },
    });
    if (error || !data.user) {
      return { error: error?.message ?? 'Unable to update profile.' };
    }
    return {
      user: {
        id: data.user.id,
        email: data.user.email ?? '',
        name,
        role,
        provider: data.user.app_metadata?.provider === 'google' ? 'google' : 'supabase',
      },
    };
  }

  try {
    const res = await fetch('/api/auth/profile', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify({ name, role }),
    });
    const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
    if (!res.ok || !data.user) {
      return { error: data.error ?? 'Failed to update profile.' };
    }
    if (data.token) memoryBearerToken = data.token;
    return { user: data.user };
  } catch {
    return { error: 'Network error updating profile.' };
  }
}

export async function changeLocalPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  if (isSupabaseConfigured && supabaseClient) {
    const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) return { ok: false, error: data.error ?? 'Unable to change password.' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error updating password.' };
  }
}

export async function signOutUser(): Promise<void> {
  memoryBearerToken = null;
  if (isSupabaseConfigured && supabaseClient) {
    await supabaseClient.auth.signOut();
  }
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
    });
  } catch {
    // ignore network errors on signout
  }
}

export async function fetchServerAuditHistory(): Promise<AuditEntry[]> {
  if (isSupabaseConfigured) return [];
  try {
    const res = await fetch('/api/audit', {
      method: 'GET',
      credentials: 'include',
      headers: authHeaders(),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: AuditEntry[] };
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function appendServerAuditEntry(
  entry: Omit<AuditEntry, 'id' | 'timestamp'>
): Promise<AuditEntry | null> {
  if (isSupabaseConfigured) return null;
  try {
    const res = await fetch('/api/audit', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify(entry),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { entry?: AuditEntry };
    return data.entry ?? null;
  } catch {
    return null;
  }
}

export async function clearServerAuditHistory(): Promise<void> {
  if (isSupabaseConfigured) return;
  try {
    await fetch('/api/audit', {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeaders(),
    });
  } catch {
    // ignore
  }
}

export async function askOptionalGeminiAssistant(
  question: string,
  context: string
): Promise<{ source: 'gemini' | 'local-fallback'; answer?: string }> {
  try {
    const res = await fetch('/api/assistant', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
      body: JSON.stringify({ question, context }),
    });
    if (!res.ok) return { source: 'local-fallback' };
    const data = (await res.json()) as { source?: string; answer?: string };
    if (data.source === 'gemini' && data.answer) {
      return { source: 'gemini', answer: data.answer };
    }
    return { source: 'local-fallback' };
  } catch {
    return { source: 'local-fallback' };
  }
}
