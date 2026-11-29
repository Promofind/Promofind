import { supabase } from '../lib/supabase';

/** Convertit une image en WebP (max 1600 px) avant envoi, pour économiser le stockage gratuit. */
async function toWebp(file: File, maxSize = 1600): Promise<Blob> {
  if (file.type === 'image/svg+xml') return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Conversion impossible'))), 'image/webp', 0.82));
}

export interface UploadMeta { alt: string; credit: string; license: string; sourceUrl?: string; brandId?: string | null }

/** Envoie l'image dans le stockage et trace ses droits dans la table media. Retourne le chemin. */
export async function uploadImage(file: File, folder: string, meta: UploadMeta): Promise<string> {
  if (!meta.credit.trim() || !meta.license.trim()) throw new Error("Indiquez l'auteur de la photo et l'autorisation d'utilisation.");
  if (file.size > 15 * 1024 * 1024) throw new Error('Image trop lourde (15 Mo maximum avant compression).');
  const blob = await toWebp(file);
  const ext = file.type === 'image/svg+xml' ? 'svg' : 'webp';
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from('media').upload(path, blob, { contentType: ext === 'svg' ? 'image/svg+xml' : 'image/webp', upsert: false });
  if (error) throw error;
  const { data: u } = await supabase.auth.getUser();
  const { error: e2 } = await supabase.from('media').insert({
    storage_path: path, alt_text: meta.alt || 'Image', credit: meta.credit, license_note: meta.license,
    source_url: meta.sourceUrl || null, brand_id: meta.brandId ?? null, created_by: u.user?.id ?? null,
  });
  if (e2) { await supabase.storage.from('media').remove([path]); throw e2; }
  return path;
}
