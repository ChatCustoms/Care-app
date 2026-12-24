import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChipRow } from '@/components/chip-row';
import { LoadError } from '@/components/load-error';
import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, WebContentColumn } from '@/constants/theme';
import { CareNote, fetchCareNotesSince } from '@/features/careNotes/api';
import { fetchDiapersSince } from '@/features/diapers/api';
import { DIAPER_TYPE_LABEL } from '@/features/diapers/logic';
import { fetchFeedsSince } from '@/features/feeds/api';
import { useHousehold } from '@/features/households/household-provider';
import { fetchAllMedications, fetchMedicationEventsSince } from '@/features/medications/api';
import {
  buildSummaryShareText,
  computeDiaperSummary,
  computeFeedSummary,
  computeMedicationSummaries,
  describeMedicationSummary,
  DiaperSummary,
  FeedSummary,
  hasUnrecordedDoses,
  MedicationSummary,
  NOT_RECORDED_EXPLANATION,
} from '@/features/summary/logic';
import { formatDuration, formatShortDate, pluralize, startOfRange } from '@/lib/dates/format';
import { shareText } from '@/services/share/share-text';
import { useTheme } from '@/hooks/use-theme';
import { DiaperType } from '@/types';

const RANGE_OPTIONS: { key: number; label: string }[] = [
  { key: 7, label: '7 days' },
  { key: 14, label: '14 days' },
  { key: 30, label: '30 days' },
];

// Everything on screen, kept together with the range it was computed for so
// the two can never disagree, on screen or in what gets shared.
type LoadedSummary = {
  rangeStart: Date;
  rangeEnd: Date;
  feedSummary: FeedSummary;
  diaperSummary: DiaperSummary;
  medicationSummaries: MedicationSummary[];
  notableNotes: CareNote[];
  totalNoteCount: number;
};

export default function SummaryScreen() {
  const theme = useTheme();
  const { careRecipient } = useHousehold();
  const [rangeDays, setRangeDays] = useState(7);
  const [summary, setSummary] = useState<LoadedSummary | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  useFocusEffect(
    useCallback(() => {
      if (!careRecipient) return;
      let cancelled = false;

      (async () => {
        const now = new Date();
        const rangeStart = startOfRange(rangeDays, now);

        const [feeds, diapers, notes, medications] = await Promise.all([
          fetchFeedsSince(careRecipient.id, rangeStart),
          fetchDiapersSince(careRecipient.id, rangeStart),
          fetchCareNotesSince(careRecipient.id, rangeStart),
          fetchAllMedications(careRecipient.id),
        ]);
        const medicationEvents = await fetchMedicationEventsSince(
          medications.map((medication) => medication.id),
          rangeStart
        );
        if (cancelled) return;

        setSummary({
          rangeStart,
          rangeEnd: now,
          feedSummary: computeFeedSummary(feeds),
          diaperSummary: computeDiaperSummary(diapers),
          medicationSummaries: computeMedicationSummaries(
            medications,
            medicationEvents,
            rangeStart,
            now
          ),
          notableNotes: notes.filter((note) => note.is_notable),
          totalNoteCount: notes.length,
        });
        setLoadFailed(false);
      })().catch((error) => {
        console.warn('Failed to load summary', error);
        if (!cancelled) setLoadFailed(true);
      });

      return () => {
        cancelled = true;
        // What was reviewed may no longer be what would be shared.
        setIsPreviewing(false);
        setShareMessage(null);
      };
      // loadAttempt isn't read; changing it re-runs the load for "Try again".
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [careRecipient, rangeDays, loadAttempt])
  );

  if (!careRecipient) return null;

  const handleSelectRange = (days: number) => {
    if (days === rangeDays) return;
    setSummary(null);
    setRangeDays(days);
  };

  const rangeLabel = summary
    ? `Last ${rangeDays} days (${formatShortDate(summary.rangeStart, summary.rangeEnd)} to ${formatShortDate(summary.rangeEnd, summary.rangeEnd)})`
    : `Last ${rangeDays} days`;

  // One string for both the preview and the share, so they are identical.
  const shareableText = summary
    ? buildSummaryShareText(
        careRecipient.name,
        rangeLabel,
        summary.feedSummary,
        summary.diaperSummary,
        summary.medicationSummaries,
        summary.notableNotes,
        summary.totalNoteCount
      )
    : '';

  const sensitiveContents = [
    `${careRecipient.name}'s name`,
    ...(summary && summary.medicationSummaries.length > 0 ? ['medication names and doses'] : []),
    ...(summary && summary.notableNotes.length > 0 ? ['the full text of notable notes'] : []),
  ];

  const handleShare = async () => {
    setShareMessage(null);
    try {
      const result = await shareText(shareableText);
      if (result === 'dismissed') return;
      setIsPreviewing(false);
      if (result === 'copied') setShareMessage('Summary copied. You can paste it anywhere.');
    } catch (error) {
      console.warn('Share failed:', error);
      setShareMessage('Something went wrong sharing that summary. Please try again.');
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
          <ThemedText type="title" accessibilityRole="header">
            Summary
          </ThemedText>

          <ThemedText type="default" themeColor="textSecondary">
            {careRecipient.name} · {rangeLabel}
          </ThemedText>

          <ChipRow options={RANGE_OPTIONS} activeKey={rangeDays} onSelect={handleSelectRange} />

          {loadFailed ? (
            <LoadError
              hasOlderData={summary !== null}
              onRetry={() => setLoadAttempt((attempt) => attempt + 1)}
            />
          ) : null}

          {!summary ? null : (
            <>
              <ThemedView style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  Feeds
                </ThemedText>
                {summary.feedSummary.totalCount === 0 ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    No feeds recorded.
                  </ThemedText>
                ) : (
                  <>
                    <ThemedText type="default">
                      {pluralize(summary.feedSummary.totalCount, 'feed')} recorded
                    </ThemedText>
                    {Object.entries(summary.feedSummary.totalsByUnit).map(([unit, totals]) =>
                      totals ? (
                        <ThemedText key={unit} type="small" themeColor="textSecondary">
                          {totals.total} {unit} across {pluralize(totals.count, 'feed')}
                        </ThemedText>
                      ) : null
                    )}
                    {summary.feedSummary.averageIntervalMinutes !== null ? (
                      <ThemedText type="small" themeColor="textSecondary">
                        Average time between recorded feeds:{' '}
                        {formatDuration(summary.feedSummary.averageIntervalMinutes)}
                      </ThemedText>
                    ) : null}
                  </>
                )}
              </ThemedView>

              <ThemedView style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  Diapers
                </ThemedText>
                {(Object.keys(summary.diaperSummary) as DiaperType[]).map((type) => (
                  <ThemedText key={type} type="small" themeColor="textSecondary">
                    {DIAPER_TYPE_LABEL[type]}: {summary.diaperSummary[type]}
                  </ThemedText>
                ))}
              </ThemedView>

              <ThemedView style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  Medications
                </ThemedText>
                {summary.medicationSummaries.length === 0 ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    No medications tracked.
                  </ThemedText>
                ) : (
                  summary.medicationSummaries.map((medication) => (
                    <ThemedView key={medication.medicationId} style={styles.medicationRow}>
                      <ThemedText type="default">
                        {medication.name} · {medication.dosage}
                        {medication.isRemoved ? ' (no longer tracked)' : ''}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {describeMedicationSummary(medication)}
                      </ThemedText>
                    </ThemedView>
                  ))
                )}
                {hasUnrecordedDoses(summary.medicationSummaries) ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {NOT_RECORDED_EXPLANATION}
                  </ThemedText>
                ) : null}
              </ThemedView>

              <ThemedView style={styles.section}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  Notable Notes
                </ThemedText>
                {summary.notableNotes.length === 0 ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    No notable notes recorded.
                  </ThemedText>
                ) : (
                  summary.notableNotes.map((note) => (
                    <ThemedText key={note.id} type="small">
                      ★ {note.note}
                    </ThemedText>
                  ))
                )}
                <ThemedText type="small" themeColor="textSecondary">
                  {pluralize(summary.totalNoteCount, 'note')} recorded,{' '}
                  {summary.notableNotes.length} notable
                </ThemedText>
              </ThemedView>

              {isPreviewing ? (
                <View
                  style={[styles.preview, { borderColor: theme.border }]}
                  onLayout={(event) =>
                    scrollRef.current?.scrollTo({ y: event.nativeEvent.layout.y, animated: true })
                  }
                >
                  <ThemedText type="smallBold" accessibilityRole="header">
                    Review before sharing
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    This includes: {sensitiveContents.join('; ')}. Share it only with people who
                    should see it.
                  </ThemedText>
                  <View style={[styles.previewText, { backgroundColor: theme.backgroundElement }]}>
                    <ThemedText type="small" selectable>
                      {shareableText}
                    </ThemedText>
                  </View>
                  <PrimaryButton title="Share This Summary" onPress={handleShare} />
                  <Pressable
                    onPress={() => setIsPreviewing(false)}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel sharing"
                    style={styles.cancelButton}
                  >
                    <ThemedText type="link">Cancel</ThemedText>
                  </Pressable>
                </View>
              ) : (
                <PrimaryButton
                  title="Share Summary"
                  accessibilityHint="Shows a preview before anything is shared"
                  onPress={() => {
                    setShareMessage(null);
                    setIsPreviewing(true);
                  }}
                  style={styles.shareButton}
                />
              )}
              {shareMessage ? (
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  accessibilityLiveRegion="polite"
                >
                  {shareMessage}
                </ThemedText>
              ) : null}
            </>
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
  section: {
    gap: Spacing.one,
  },
  medicationRow: {
    gap: Spacing.half,
    marginTop: Spacing.one,
  },
  preview: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  previewText: {
    borderRadius: Spacing.two,
    padding: Spacing.three,
  },
  cancelButton: {
    alignSelf: 'center',
    minHeight: Spacing.touchTarget,
    justifyContent: 'center',
  },
  shareButton: {
    marginTop: Spacing.two,
  },
});
