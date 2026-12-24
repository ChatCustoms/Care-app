import { supabase } from '@/lib/supabase/client';

// Nothing here may log a signed link: anyone holding one can open the photo
// until it expires.

const BUCKET = 'profile-photos';

export const PHOTO_URL_LIFETIME_SECONDS = 60 * 60;

type Result = { error: Error | null };

async function setMyPhotoPath(householdId: string, path: string | null): Promise<Result> {
  const { error } = await supabase.rpc('set_my_photo', {
    target_household_id: householdId,
    new_photo_path: path,
  });
  return { error };
}

// Deletes every file of mine except the one in use, so anything an earlier
// interrupted save left behind goes too. The database refuses to delete a
// photo that is in use, whatever is asked for here. Failing is harmless: the
// files stay private and the next change tries again.
async function deleteUnusedPhotos(userId: string, currentPath: string | null): Promise<void> {
  try {
    const { data, error } = await supabase.storage.from(BUCKET).list(userId);
    if (error) throw error;
    const unused = data.map((file) => `${userId}/${file.name}`).filter((p) => p !== currentPath);
    if (unused.length === 0) return;
    const { error: removeError } = await supabase.storage.from(BUCKET).remove(unused);
    if (removeError) throw removeError;
  } catch (error) {
    console.warn('Failed to clean up old profile photos', (error as Error).message);
  }
}

/** Uploads first and only then switches over, so a failure keeps the old photo. */
export async function savePhoto(
  householdId: string,
  userId: string,
  bytes: ArrayBuffer
): Promise<Result & { path: string | null }> {
  const random = Math.random().toString(36).slice(2, 12).padEnd(10, '0');
  const path = `${userId}/${Date.now()}-${random}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg' });
  if (uploadError) return { path: null, error: uploadError };

  const { error } = await setMyPhotoPath(householdId, path);
  if (error) {
    // If the change did go through and only the reply was lost, the photo is
    // in use and the database keeps it.
    await supabase.storage.from(BUCKET).remove([path]);
    return { path: null, error };
  }

  await deleteUnusedPhotos(userId, path);
  return { path, error: null };
}

export async function removePhoto(householdId: string, userId: string): Promise<Result> {
  const { error } = await setMyPhotoPath(householdId, null);
  if (!error) await deleteUnusedPhotos(userId, null);
  return { error };
}

/** Temporary links by path. A photo that no longer exists is left out. */
export async function createPhotoUrls(paths: string[]): Promise<Map<string, string>> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, PHOTO_URL_LIFETIME_SECONDS);
  if (error) throw error;
  return new Map(
    data.flatMap(({ path, signedUrl }): [string, string][] =>
      path && signedUrl ? [[path, signedUrl]] : []
    )
  );
}
