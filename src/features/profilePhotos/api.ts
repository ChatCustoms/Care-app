import { supabase } from '@/lib/supabase/client';

// Nothing here may log a signed link: anyone holding one can open the photo
// until it expires.

export type PhotoBucket = 'profile-photos' | 'care-recipient-photos';

export const PHOTO_URL_LIFETIME_SECONDS = 60 * 60;

type Result = { error: Error | null };

/** Whose photo it is: where the files go, and how to say which one is in use. */
type PhotoOwner = {
  bucket: PhotoBucket;
  /** The owner's id. Storage's access rules go by it. */
  folder: string;
  setPath: (path: string | null) => PromiseLike<Result>;
};

export function caregiverPhoto(householdId: string, userId: string): PhotoOwner {
  return {
    bucket: 'profile-photos',
    folder: userId,
    setPath: (path) =>
      supabase.rpc('set_my_photo', { target_household_id: householdId, new_photo_path: path }),
  };
}

export function careRecipientPhoto(careRecipientId: string): PhotoOwner {
  return {
    bucket: 'care-recipient-photos',
    folder: careRecipientId,
    setPath: (path) =>
      supabase.rpc('set_care_recipient_photo', {
        target_care_recipient_id: careRecipientId,
        new_photo_path: path,
      }),
  };
}

// Deletes every file in the folder except the one in use, so anything an
// earlier interrupted save left behind goes too. The database refuses to delete
// a photo that is in use, whatever is asked for here. Failing is harmless: the
// files stay private and the next change tries again.
async function deleteUnusedPhotos(
  { bucket, folder }: PhotoOwner,
  currentPath: string | null
): Promise<void> {
  try {
    const { data, error } = await supabase.storage.from(bucket).list(folder);
    if (error) throw error;
    const unused = data.map((file) => `${folder}/${file.name}`).filter((p) => p !== currentPath);
    if (unused.length === 0) return;
    const { error: removeError } = await supabase.storage.from(bucket).remove(unused);
    if (removeError) throw removeError;
  } catch (error) {
    console.warn('Failed to clean up old photos', (error as Error).message);
  }
}

/** Uploads first and only then switches over, so a failure keeps the old photo. */
export async function savePhoto(
  owner: PhotoOwner,
  bytes: ArrayBuffer
): Promise<Result & { path: string | null }> {
  const random = Math.random().toString(36).slice(2, 12).padEnd(10, '0');
  const path = `${owner.folder}/${Date.now()}-${random}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from(owner.bucket)
    .upload(path, bytes, { contentType: 'image/jpeg' });
  if (uploadError) return { path: null, error: uploadError };

  const { error } = await owner.setPath(path);
  if (error) {
    // If the change did go through and only the reply was lost, the photo is
    // in use and the database keeps it.
    await supabase.storage.from(owner.bucket).remove([path]);
    return { path: null, error };
  }

  await deleteUnusedPhotos(owner, path);
  return { path, error: null };
}

export async function removePhoto(owner: PhotoOwner): Promise<Result> {
  const { error } = await owner.setPath(null);
  if (!error) await deleteUnusedPhotos(owner, null);
  return { error };
}

/** Identifies a photo across buckets. */
export function photoKey(bucket: PhotoBucket, path: string): string {
  return `${bucket}/${path}`;
}

/** Temporary links by photoKey. A photo that no longer exists is left out. */
export async function createPhotoUrls(keys: string[]): Promise<Map<string, string>> {
  const pathsByBucket = new Map<string, string[]>();
  for (const key of keys) {
    const slash = key.indexOf('/');
    const bucket = key.slice(0, slash);
    pathsByBucket.set(bucket, [...(pathsByBucket.get(bucket) ?? []), key.slice(slash + 1)]);
  }

  const links = await Promise.all(
    [...pathsByBucket].map(async ([bucket, paths]) => {
      const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrls(paths, PHOTO_URL_LIFETIME_SECONDS);
      if (error) throw error;
      return data.flatMap(({ path, signedUrl }): [string, string][] =>
        path && signedUrl ? [[photoKey(bucket as PhotoBucket, path), signedUrl]] : []
      );
    })
  );
  return new Map(links.flat());
}
