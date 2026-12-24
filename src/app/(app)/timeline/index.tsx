import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipRow } from '@/components/chip-row';
import { LoadError } from '@/components/load-error';
import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, WebContentColumn } from '@/constants/theme';
import { fetchCareNotesSince } from '@/features/careNotes/api';
import { fetchDiapersSince } from '@/features/diapers/api';
import { DIAPER_TYPE_LABEL } from '@/features/diapers/logic';
import { fetchFeedsSince } from '@/features/feeds/api';
import { useHousehold } from '@/features/households/household-provider';
import { useRecordedBy } from '@/features/households/use-caregiver-name';
import {
  fetchAllMedications,
  fetchMedicationEventsSince,
  Medication,
} from '@/features/medications/api';
import { EarlierActivity, fetchEarlierActivity } from '@/features/timeline/api';
import {
  buildTimeline,
  groupEntriesByDay,
  MEDICATION_EVENT_STATUS_LABEL,
  TimelineEntry,
  TimelineEntryType,
} from '@/features/timeline/logic';
import {
  calendarDaysBetween,
  formatDay,
  formatShortDate,
  formatTime,
  startOfRange,
} from '@/lib/dates/format';
import { DiaperType, MedicationEventStatus } from '@/types';

const WINDOW_INCREMENT_DAYS = 7;

const FILTERS: { key: 'all' | TimelineEntryType; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'feed', label: 'Feeds' },
  { key: 'diaper', label: 'Diapers' },
  { key: 'medication', label: 'Medications' },
  { key: 'note', label: 'Notes' },
];

// How each filter reads mid-sentence: "No feeds recorded…".
const FILTER_NOUN: Record<'all' | TimelineEntryType, string> = {
  all: 'care activity',
  feed: 'feeds',
  diaper: 'diaper changes',
  medication: 'medication doses',
  note: 'notes',
};

function entryTitle(entry: TimelineEntry): string {
  switch (entry.type) {
    case 'feed':
      return `Feed · ${entry.feed.amount} ${entry.feed.unit}`;
    case 'diaper':
      return `Diaper · ${DIAPER_TYPE_LABEL[entry.diaper.type as DiaperType]}`;
    case 'medication': {
      const status = entry.event.status as Exclude<MedicationEventStatus, 'missed'>;
      return `Medication · ${entry.medicationName} · ${MEDICATION_EVENT_STATUS_LABEL[status]}`;
    }
    case 'note':
      return `Note · ${entry.note.is_notable ? '★ ' : ''}${entry.note.note}`;
  }
}

function entryAuthorId(entry: TimelineEntry): string {
  switch (entry.type) {
    case 'feed':
      return entry.feed.created_by;
    case 'diaper':
      return entry.diaper.created_by;
    case 'medication':
      return entry.event.created_by;
    case 'note':
      return entry.note.created_by;
  }
}

function EntryRow({ entry }: { entry: TimelineEntry }) {
  const recordedBy = useRecordedBy();
  // The time shown is when the dose was logged, which can be well after it
  // was due, so say which dose the record is for.
  const dose =
    entry.type === 'medication' && entry.event.scheduled_for
      ? `${formatTime(new Date(entry.event.scheduled_for))} dose · `
      : '';

  return (
    <ThemedView style={styles.entryRow}>
      <ThemedText type="default">{entryTitle(entry)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {dose}Recorded {formatTime(entry.timestamp)}
        {recordedBy(entryAuthorId(entry))}
      </ThemedText>
    </ThemedView>
  );
}

export default function TimelineScreen() {
  const { careRecipient } = useHousehold();
  const [windowDays, setWindowDays] = useState(WINDOW_INCREMENT_DAYS);
  const [entries, setEntries] = useState<TimelineEntry[]>([]);
  const [earlier, setEarlier] = useState<EarlierActivity | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | TimelineEntryType>('all');

  // Resolves to whether it worked, so the range on screen only changes once
  // the records for it have actually arrived.
  const refetch = useCallback(
    async (days: number): Promise<boolean> => {
      if (!careRecipient) return false;
      const since = startOfRange(days, new Date());

      try {
        const [feeds, diapers, notes, medications] = await Promise.all([
          fetchFeedsSince(careRecipient.id, since),
          fetchDiapersSince(careRecipient.id, since),
          fetchCareNotesSince(careRecipient.id, since),
          fetchAllMedications(careRecipient.id),
        ]);
        const medicationIds = medications.map((medication) => medication.id);
        const [medicationEvents, earlierActivity] = await Promise.all([
          fetchMedicationEventsSince(medicationIds, since),
          fetchEarlierActivity(careRecipient.id, medicationIds, since),
        ]);

        const medicationsById = new Map<string, Medication>(
          medications.map((medication) => [medication.id, medication])
        );

        setEntries(buildTimeline(feeds, diapers, medicationEvents, medicationsById, notes));
        setEarlier(earlierActivity);
        setLoadFailed(false);
        setIsLoading(false);
        return true;
      } catch (error) {
        console.warn('Failed to load timeline', error);
        setLoadFailed(true);
        return false;
      }
    },
    [careRecipient]
  );

  useFocusEffect(
    useCallback(() => {
      refetch(windowDays);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refetch])
  );

  const filteredEntries = useMemo(
    () =>
      activeFilter === 'all' ? entries : entries.filter((entry) => entry.type === activeFilter),
    [entries, activeFilter]
  );

  const now = new Date();
  const groups = groupEntriesByDay(filteredEntries, now);

  if (!careRecipient) return null;

  const rangeStart = startOfRange(windowDays, now);
  const noun = FILTER_NOUN[activeFilter];

  // The newest record from before this range that the current filter would show.
  const newestEarlier = !earlier
    ? null
    : activeFilter === 'all'
      ? Object.values(earlier).reduce<Date | null>(
          (newest, date) => (date && (!newest || date > newest) ? date : newest),
          null
        )
      : earlier[activeFilter];

  // At least one more week, but always far enough to reveal something: across
  // a long gap, stepping week by week would look like nothing is happening.
  const handleLoadEarlier = async () => {
    if (!newestEarlier) return;
    const nextWindowDays = Math.max(
      windowDays + WINDOW_INCREMENT_DAYS,
      calendarDaysBetween(newestEarlier, now) + 1
    );
    setIsLoadingMore(true);
    if (await refetch(nextWindowDays)) setWindowDays(nextWindowDays);
    setIsLoadingMore(false);
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="title" accessibilityRole="header">
            Timeline
          </ThemedText>

          <ThemedText type="default" themeColor="textSecondary">
            {careRecipient.name} · {formatShortDate(rangeStart, now)} to today
          </ThemedText>

          <ChipRow options={FILTERS} activeKey={activeFilter} onSelect={setActiveFilter} />

          {loadFailed ? (
            <LoadError hasOlderData={!isLoading} onRetry={() => refetch(windowDays)} />
          ) : null}

          {isLoading ? null : groups.length === 0 ? (
            <ThemedView style={styles.emptyState}>
              <ThemedText type="default">
                {newestEarlier
                  ? `No ${noun} recorded in the last ${windowDays} days.`
                  : `No ${noun} recorded yet.`}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {newestEarlier
                  ? `The most recent record is from ${formatDay(newestEarlier, now)}.`
                  : 'Anything logged on Today will appear here.'}
              </ThemedText>
            </ThemedView>
          ) : (
            groups.map((group) => (
              <ThemedView key={group.label} style={styles.daySection}>
                <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header">
                  {group.label}
                </ThemedText>
                {group.entries.map((entry) => (
                  <EntryRow key={`${entry.type}-${entry.id}`} entry={entry} />
                ))}
              </ThemedView>
            ))
          )}

          {isLoading ? null : newestEarlier ? (
            <PrimaryButton
              title={
                groups.length === 0
                  ? `Show records from ${formatShortDate(newestEarlier, now)}`
                  : 'Load earlier'
              }
              onPress={handleLoadEarlier}
              isLoading={isLoadingMore}
              style={styles.loadMoreButton}
            />
          ) : groups.length > 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              There are no earlier {activeFilter === 'all' ? 'records' : noun}.
            </ThemedText>
          ) : (
            <Link href="/today">
              <ThemedText type="linkPrimary">Go to Today</ThemedText>
            </Link>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    ...WebContentColumn,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  emptyState: {
    gap: Spacing.one,
  },
  daySection: {
    gap: Spacing.two,
  },
  entryRow: {
    gap: Spacing.half,
  },
  loadMoreButton: {
    marginTop: Spacing.two,
  },
});
