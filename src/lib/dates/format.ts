export function formatDuration(minutes: number): string {
  const totalMinutes = Math.round(Math.abs(minutes));
  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;

  if (hours === 0) return `${remainingMinutes}m`;
  // Past two days, hours stop being readable ("2,700h").
  if (hours >= 48) {
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    return remainingHours === 0 ? `${days} days` : `${days} days ${remainingHours}h`;
  }
  if (remainingMinutes === 0) return `${hours}h`;
  return `${hours}h ${remainingMinutes}m`;
}

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

// Calendar days, not 24-hour periods: 11 PM to 1 AM is one day apart. Rounded
// because a day is 23 or 25 hours long when the clocks change.
export function calendarDaysBetween(earlier: Date, later: Date): number {
  return Math.round(
    (startOfDay(later).getTime() - startOfDay(earlier).getTime()) / (24 * 60 * 60_000)
  );
}

// First moment of a range covering `days` calendar days, today included.
export function startOfRange(days: number, now: Date): Date {
  const start = startOfDay(now);
  start.setDate(start.getDate() - (days - 1));
  return start;
}

export function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

// "Aug 30", with the year only when it isn't this year.
export function formatShortDate(date: Date, now: Date): string {
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

export function formatDay(date: Date, now: Date): string {
  const daysAgo = calendarDaysBetween(date, now);
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  if (daysAgo === -1) return 'Tomorrow';
  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

export function formatDayAndTime(date: Date, now: Date): string {
  return `${formatDay(date, now)} · ${formatTime(date)}`;
}

// When a past event was recorded. Recent events read as elapsed time; older
// ones lead with a date, which is what someone actually needs to place them.
export function formatTimeAgo(date: Date, now: Date): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 24 * 60) return `${formatDuration(minutes)} ago`;

  const daysAgo = calendarDaysBetween(date, now);
  if (daysAgo === 1) return `yesterday at ${formatTime(date)}`;
  return `${formatShortDate(date, now)} (${daysAgo} days ago)`;
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
