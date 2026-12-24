import { CareCard } from '@/components/care-card';
import { ThemedText } from '@/components/themed-text';

// Tells caregivers plainly that the web app will not alert them, so nobody
// relies on a feed or medication reminder that can never arrive.
export function WebAppNotice(): React.ReactNode {
  return (
    <CareCard icon="phone" title="Web app">
      <ThemedText type="default">
        Feed, medication, and appointment reminders aren&apos;t available in the web app. For
        reminders, use MaddieLog for iPhone or Android.
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        To keep MaddieLog on your home screen, open your browser&apos;s Share or menu button and
        choose “Add to Home Screen” or “Install”.
      </ThemedText>
    </CareCard>
  );
}
