// expo-notifications supports Android and iOS only, so the web app schedules
// no reminders. A separate file (rather than a Platform check) keeps the
// module out of the web bundle and skips the queries and Realtime channel
// that exist only to feed it. Settings tells web users reminders are
// unavailable — see components/web-app-notice.web.tsx.
export function useReconcileNotifications(): void {}
