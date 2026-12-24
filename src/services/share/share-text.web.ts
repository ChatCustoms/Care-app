import type { ShareResult } from './share-text';

// Uses the browser's share sheet where there is one. Several desktop browsers
// have none, so those copy the text to the clipboard instead.
export async function shareText(message: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text: message });
      return 'shared';
    } catch (error) {
      // Closing the share sheet rejects with AbortError; that isn't a failure.
      if (error instanceof Error && error.name === 'AbortError') return 'dismissed';
      throw error;
    }
  }
  await navigator.clipboard.writeText(message);
  return 'copied';
}
