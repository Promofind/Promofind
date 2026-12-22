import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';

/** Taux de change officiels de la Banque centrale européenne (1 € = per_eur unités de la devise). */
export type FxRates = { rates: Map<string, number>; asOf: string | null };

async function fetchFx(): Promise<FxRates> {
  const { data, error } = await supabase.from('fx_rates').select('currency, per_eur, as_of');
  if (error) throw error;
  const rates = new Map<string, number>((data ?? []).map((r: { currency: string; per_eur: number }) => [r.currency, Number(r.per_eur)]));
  const asOf = (data ?? []).map((r: { as_of: string }) => r.as_of).sort().pop() ?? null;
  return { rates, asOf };
}

export function useFx() {
  return useQuery({ queryKey: ['fx'], queryFn: fetchFx, staleTime: 6 * 3600_000 });
}

/** Estimation en euros d'un prix affiché dans une autre devise. null si le taux est inconnu. */
export function toEur(amount: number | null | undefined, currency: string | null | undefined, fx: FxRates | undefined): number | null {
  if (amount === null || amount === undefined) return null;
  const cur = (currency || 'EUR').toUpperCase();
  if (cur === 'EUR') return Number(amount);
  const r = fx?.rates.get(cur);
  return r ? Number(amount) / r : null;
}
