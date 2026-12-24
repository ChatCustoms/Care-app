import {
  centerSquare,
  checkPickedImage,
  checkPreparedSize,
  PHOTO_QUALITY,
  PHOTO_SIZE,
  PickedImage,
  PreparedPhoto,
  unreadablePhoto,
} from './photo-rules';

function loadImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(unreadablePhoto());
    image.src = uri;
  });
}

// Draws straight to the final size. expo-image-manipulator would first draw the
// whole original, and phone photos can be larger than the biggest canvas that
// iPhone browsers allow.
export async function preparePhoto(picked: PickedImage): Promise<PreparedPhoto> {
  try {
    checkPickedImage(picked);
    const image = await loadImage(picked.uri);
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO_SIZE;
    canvas.height = PHOTO_SIZE;
    const context = canvas.getContext('2d');
    if (!context || image.naturalWidth === 0) throw unreadablePhoto();

    // JPEG has no transparency; without this, see-through areas turn black.
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
    context.imageSmoothingQuality = 'high';
    const square = centerSquare(image.naturalWidth, image.naturalHeight);
    context.drawImage(
      image,
      square.originX,
      square.originY,
      square.width,
      square.height,
      0,
      0,
      PHOTO_SIZE,
      PHOTO_SIZE
    );

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', PHOTO_QUALITY)
    );
    if (!blob) throw unreadablePhoto();
    const bytes = await blob.arrayBuffer();
    checkPreparedSize(bytes);
    const previewUri = URL.createObjectURL(blob);
    return { previewUri, bytes, dispose: () => URL.revokeObjectURL(previewUri) };
  } finally {
    URL.revokeObjectURL(picked.uri);
  }
}
