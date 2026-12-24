import { FormScreen } from '@/components/form-screen';
import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <FormScreen>
      <ThemedText type="subtitle" headingLevel={1}>
        We couldn&apos;t load your household
      </ThemedText>
      <ThemedText type="default" themeColor="textSecondary">
        Your care records are safe. Please check your connection and try again.
      </ThemedText>
      <PrimaryButton title="Try Again" onPress={onRetry} />
    </FormScreen>
  );
}
