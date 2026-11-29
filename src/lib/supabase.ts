import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && anonKey);

// Seule la clé publique (anon) est utilisée dans le navigateur. Aucune clé secrète ici.
export const supabase = createClient(url ?? 'https://configuration-manquante.supabase.co', anonKey ?? 'configuration-manquante', {
  auth: { persistSession: true, autoRefreshToken: true },
});

export const functionsUrl = `${url ?? ''}/functions/v1`;

export function mediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('https://')) return path;
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl;
}

export function errorMessage(e: unknown): string {
  if (!e) return 'Erreur inconnue';
  if (typeof e === 'string') return e;
  const m = (e as { message?: string }).message ?? String(e);
  if (m.includes('duplicate key')) return 'Cette valeur existe déjà (identifiant ou adresse déjà utilisé).';
  if (m.includes('row-level security') || m.includes('permission denied')) return "Vous n'avez pas les droits pour cette action.";
  if (m.includes('violates check constraint')) return 'Une valeur ne respecte pas le format attendu (lien en https, couleur, dates...).';
  if (m.includes('violates foreign key')) return 'Cet élément est lié à d’autres données.';
  return m;
}

export async function reportError(message: string, context?: Record<string, unknown>) {
  if (!supabaseConfigured) return;
  try {
    await supabase.from('error_logs').insert({ source: 'frontend', message: message.slice(0, 2000), context: context ?? null });
  } catch {
    /* le signalement d'erreur ne doit jamais bloquer le site */
  }
}
