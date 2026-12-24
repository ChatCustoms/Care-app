/** Photos are shown small, so this is sharp enough everywhere and quick to load. */
export const PHOTO_SIZE = 512;
export const PHOTO_QUALITY = 0.8;
/** The bucket's own limit, set in 0010_profile_photos.sql. */
export const MAX_UPLOAD_BYTES = 512 * 1024;

const MAX_ORIGINAL_MB = 25;
const SUPPORTED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const UNSUPPORTED = "That file can't be used. Please choose a JPG, PNG, WebP or HEIC photo.";

/** An error whose message is written for the person choosing the photo. */
export class PhotoError extends Error {}

export type PickedImage = {
  uri: string;
  width: number;
  height: number;
  /** Not every device reports these two. */
  mimeType?: string | null;
  fileSize?: number;
};

export type PreparedPhoto = {
  previewUri: string;
  /** A small square JPEG without the original's location or camera details. */
  bytes: ArrayBuffer;
  /** Lets go of the preview. Call once the photo is saved or cancelled. */
  dispose: () => void;
};

export function checkPickedImage({ mimeType, fileSize }: PickedImage): void {
  if (mimeType && !SUPPORTED_TYPES.has(mimeType.toLowerCase())) throw new PhotoError(UNSUPPORTED);
  if (fileSize && fileSize > MAX_ORIGINAL_MB * 1024 * 1024) {
    throw new PhotoError(
      `That photo is too large. Please choose one smaller than ${MAX_ORIGINAL_MB} MB.`
    );
  }
}

export function checkPreparedSize(bytes: ArrayBuffer): void {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD_BYTES) throw unreadablePhoto();
}

/** For a damaged file, or a format this device can't open. */
export function unreadablePhoto(): PhotoError {
  return new PhotoError(
    "That photo couldn't be opened. Please try a different one, such as a JPG."
  );
}

/** The largest centered square. */
export function centerSquare(width: number, height: number) {
  const side = Math.min(width, height);
  return {
    originX: Math.floor((width - side) / 2),
    originY: Math.floor((height - side) / 2),
    width: side,
    height: side,
  };
}
