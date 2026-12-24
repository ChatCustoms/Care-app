import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

// Tells caregivers plainly that the web app will not alert them, so nobody
// relies on a feed or medication reminder that can never arrive.
export function WebAppNotice(): React.ReactNode {
  return (
    <ThemedView style={{ gap: Spacing.two }}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        Web app
      </ThemedText>
      <ThemedText type="default">
        Feed, medication, and appointment reminders aren&apos;t available in the web app. For
        reminders, use Care App for iPhone or Android.
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        To keep Care App on your home screen, open your browser&apos;s Share or menu button and
        choose “Add to Home Screen” or “Install”.
      </ThemedText>
    </ThemedView>
  );
}
