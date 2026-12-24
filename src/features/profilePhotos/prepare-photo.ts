import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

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

// Only ever the app's own temporary copies, never the photo in the library.
function deleteTemporaryFile(uri: string) {
  if (!uri.startsWith(Paths.cache.uri)) return;
  try {
    new File(uri).delete();
  } catch {
    // Already gone. The system clears this folder too.
  }
}

export async function preparePhoto(picked: PickedImage): Promise<PreparedPhoto> {
  let resultUri: string | null = null;
  try {
    checkPickedImage(picked);
    if (picked.width <= 0 || picked.height <= 0) throw unreadablePhoto();

    const context = ImageManipulator.manipulate(picked.uri)
      .crop(centerSquare(picked.width, picked.height))
      .resize({ width: PHOTO_SIZE, height: PHOTO_SIZE });
    try {
      const image = await context.renderAsync();
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: PHOTO_QUALITY });
      resultUri = saved.uri;
      image.release();
    } catch {
      throw unreadablePhoto();
    } finally {
      context.release();
    }

    const bytes = await new File(resultUri).arrayBuffer();
    checkPreparedSize(bytes);
    const previewUri = resultUri;
    return { previewUri, bytes, dispose: () => deleteTemporaryFile(previewUri) };
  } catch (error) {
    if (resultUri) deleteTemporaryFile(resultUri);
    throw error;
  } finally {
    deleteTemporaryFile(picked.uri);
  }
}
