import { Share } from 'react-native';

export type ShareResult = 'shared' | 'copied' | 'dismissed';

export async function shareText(message: string): Promise<ShareResult> {
  const { action } = await Share.share({ message });
  return action === Share.dismissedAction ? 'dismissed' : 'shared';
}
