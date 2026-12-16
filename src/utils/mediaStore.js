import { supabase } from '../supabaseClient';

export const FEST_MEDIA_BUCKET = 'fest-media';

export const DEFAULT_GALLERY_ITEMS = [
  { id: 'default-1', title: 'Main Stage', img: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?q=80&w=600&auto=format&fit=crop', height: 400, display_order: 1 },
  { id: 'default-2', title: 'Coding Arena', img: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?q=80&w=600&auto=format&fit=crop', height: 250, display_order: 2 },
  { id: 'default-3', title: 'Cultural Night', img: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?q=80&w=600&auto=format&fit=crop', height: 600, display_order: 3 },
  { id: 'default-4', title: 'Robotics Track', img: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?q=80&w=600&auto=format&fit=crop', height: 350, display_order: 4 },
  { id: 'default-5', title: 'Campus Hunt', img: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=600&auto=format&fit=crop', height: 450, display_order: 5 },
  { id: 'default-6', title: 'Circuit Lab', img: 'https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=600&auto=format&fit=crop', height: 300, display_order: 6 },
  { id: 'default-7', title: 'Digital Art', img: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=600&auto=format&fit=crop', height: 500, display_order: 7 },
  { id: 'default-8', title: 'Keynote Session', img: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?q=80&w=600&auto=format&fit=crop', height: 350, display_order: 8 },
  { id: 'default-9', title: 'Team Synergy', img: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?q=80&w=600&auto=format&fit=crop', height: 550, display_order: 9 },
  { id: 'default-10', title: 'Cyber Grid', img: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?q=80&w=600&auto=format&fit=crop', height: 400, display_order: 10 },
];

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/svg+xml'
]);

/**
 * Uploads an image file from an admin PC to Supabase Storage (fest-media bucket).
 * RLS on storage.objects strictly enforces public.is_srishti_admin().
 */
export async function uploadAdminMediaFile(file, folder = 'gallery') {
  if (!file) throw new Error('No file provided.');
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`"${file.name}" exceeds 8MB limit. Please choose a smaller image.`);
  }
  const type = String(file.type || '').toLowerCase();
  if (type && !ALLOWED_MIME.has(type)) {
    throw new Error(`Unsupported file type "${type}". Use PNG, JPG, WEBP, GIF, or SVG.`);
  }

  const ext = (file.name?.split('.').pop() || 'png').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'png';
  const safeFolder = String(folder || 'gallery').replace(/[^a-zA-Z0-9_-]/g, '');
  const uniqueName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const filePath = `${safeFolder}/${uniqueName}`;

  const { error: uploadErr } = await supabase.storage
    .from(FEST_MEDIA_BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: type || undefined
    });

  if (uploadErr) {
    throw new Error(uploadErr.message || 'Admin permission or storage upload failed.');
  }

  const { data } = supabase.storage.from(FEST_MEDIA_BUCKET).getPublicUrl(filePath);
  if (!data?.publicUrl) {
    throw new Error('Could not resolve uploaded image URL.');
  }
  return data.publicUrl;
}

export async function fetchGalleryItems() {
  const { data, error } = await supabase
    .from('gallery_items')
    .select('*')
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    throw error;
  }
  return Array.isArray(data) ? data : [];
}

export async function createGalleryItem({ img, title = '', height = 380, display_order = 0 }) {
  const { data, error } = await supabase
    .from('gallery_items')
    .insert([{
      img: String(img).trim(),
      title: String(title || '').trim(),
      height: Math.min(800, Math.max(160, Number(height) || 380)),
      display_order: Number(display_order) || 0
    }])
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function updateGalleryItem(id, patch) {
  const { data, error } = await supabase
    .from('gallery_items')
    .update({
      ...patch,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function deleteGalleryItem(id) {
  const { error } = await supabase
    .from('gallery_items')
    .delete()
    .eq('id', id);

  if (error) throw error;
}
