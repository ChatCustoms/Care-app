export const FEED_DUE_SOON_MINUTES = 15;
export const FEED_OVERDUE_GRACE_MINUTES = 15;
// Once a feed is this far past due, the likelier explanation is that nobody is
// logging, so screens stop presenting it as an active alert.
export const FEED_STALE_OVERDUE_MINUTES = 24 * 60;
export const MIN_FEED_INTERVAL_MINUTES = 1;
export const MAX_FEED_INTERVAL_MINUTES = 1440;
