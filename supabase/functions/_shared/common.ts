// Outils partagés par les Edge Functions PromoFind
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('SITE_URL') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

/** Client serveur : utilise la clé secrète, qui ne quitte jamais Supabase. */
export function serviceClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
}

export type Caller = { kind: 'cron' } | { kind: 'user'; userId: string; isAdmin: boolean; isStaff: boolean };

/** Identifie l'appelant : tâche programmée (clé serveur) ou membre de l'équipe connecté. */
export async function identify(req: Request, db: SupabaseClient): Promise<Caller | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  if (token === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return { kind: 'cron' };
  // Clé serveur : la signature a déjà été vérifiée par Supabase (verify_jwt), on lit son rôle.
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (payload?.role === 'service_role' && payload?.iss === 'supabase') return { kind: 'cron' };
  } catch { /* jeton non lisible : traité comme un utilisateur */ }
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  const [{ data: roles }, { data: profile }] = await Promise.all([
    db.from('user_roles').select('role').eq('user_id', data.user.id),
    db.from('profiles').select('is_active').eq('id', data.user.id).single(),
  ]);
  if (!profile?.is_active) return null;
  const list = (roles ?? []).map((r: { role: string }) => r.role);
  return { kind: 'user', userId: data.user.id, isAdmin: list.includes('admin'), isStaff: list.includes('admin') || list.includes('editor') };
}

export async function logError(db: SupabaseClient, source: string, message: string, context?: Record<string, unknown>) {
  try { await db.from('error_logs').insert({ source, message: message.slice(0, 2000), context: context ?? null }); } catch { /* ne jamais bloquer */ }
}

/** Requête HTTP avec délai maximum, pour ne jamais rester bloqué sur une source lente. */
export async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 15000): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctrl.signal, headers: { 'User-Agent': 'PromoFind price check (contact via site)', ...(init.headers ?? {}) } }); }
  finally { clearTimeout(t); }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function parsePrice(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).replace(/[^0-9.,-]/g, '').trim();
  if (!s) return null;
  // « 1.299,90 » ou « 1,299.90 » ou « 29,90 »
  const normalized = s.includes(',') && s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

export function parseStock(raw: unknown): 'in_stock' | 'out_of_stock' | 'unknown' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (['1', 'yes', 'y', 'true', 'in stock', 'instock', 'in_stock', 'oui', 'disponible', 'en stock'].includes(s)) return 'in_stock';
  if (['0', 'no', 'n', 'false', 'out of stock', 'outofstock', 'out_of_stock', 'non', 'épuisé', 'epuise'].includes(s)) return 'out_of_stock';
  return 'unknown';
}

/**
 * Lit un flux CSV (éventuellement compressé gzip) ligne à ligne, sans le charger en entier en mémoire.
 * Appelle onRow pour chaque ligne ; onRow peut renvoyer true pour arrêter la lecture.
 */
export async function streamCsv(url: string, delimiter: string | undefined, onRow: (row: Record<string, string>) => boolean | void): Promise<void> {
  const res = await fetchWithTimeout(url, {}, 60000);
  if (!res.ok || !res.body) throw new Error(`Flux inaccessible (HTTP ${res.status})`);
  let stream: ReadableStream<Uint8Array> = res.body;
  const gz = url.split('?')[0].endsWith('.gz') || (res.headers.get('content-type') ?? '').includes('gzip') || (res.headers.get('content-encoding') ?? '') === 'x-gzip';
  if (gz) stream = stream.pipeThrough(new DecompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  let header: string[] | null = null;
  let sep = delimiter ?? '';
  let field = ''; let row: string[] = []; let quoted = false; let pendingQuote = false;
  const emit = (): boolean => {
    row.push(field); field = '';
    const r = row; row = [];
    if (!header) { header = r.map((h) => h.trim().replace(/^﻿/, '')); return false; }
    if (r.length === 1 && r[0] === '') return false;
    const obj: Record<string, string> = {};
    header.forEach((h, i) => { obj[h] = (r[i] ?? '').trim(); });
    return onRow(obj) === true;
  };
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const chunk = value;
    if (!sep) { const first = chunk.split('\n')[0]; const counts = [',', ';', '\t', '|'].map((d) => [d, first.split(d).length] as const); sep = counts.sort((a, b) => b[1] - a[1])[0][0]; }
    for (let i = 0; i < chunk.length; i++) {
      const ch = chunk[i];
      if (pendingQuote) { pendingQuote = false; if (ch === '"') { field += '"'; continue; } quoted = false; }
      if (quoted) { if (ch === '"') pendingQuote = true; else field += ch; continue; }
      if (ch === '"' && field === '') { quoted = true; continue; }
      if (ch === sep) { row.push(field); field = ''; continue; }
      if (ch === '\r') continue;
      if (ch === '\n') { if (emit()) { await reader.cancel(); return; } continue; }
      field += ch;
    }
  }
  if (field || row.length) emit();
}
