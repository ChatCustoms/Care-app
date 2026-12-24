// Browsers have no Home Screen widget to keep in sync, so web skips the
// queries and Realtime channel the native hook uses to build its payload.
export function useSyncWidgetStorage(): void {}
