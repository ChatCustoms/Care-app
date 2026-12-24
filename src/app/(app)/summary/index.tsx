import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardColumns } from '@/components/card-columns';
import { CareCard } from '@/components/care-card';
import { ChipRow } from '@/components/chip-row';
import { EmptyState } from '@/components/empty-state';
import { LoadError } from '@/components/load-error';
import { PrimaryButton } from '@/components/primary-button';
import { ScreenHeader } from '@/components/screen-header';
import { Stat } from '@/components/stat';
import { StatusPill } from '@/components/status-pill';
import { TextButton } from '@/components/text-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { PageMaxWidth, Spacing } from '@/constants/theme';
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
import { useLayout } from '@/hooks/use-layout';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';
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

// The same counts as describeMedicationSummary puts in the shared text.
function MedicationCounts({ summary }: { summary: MedicationSummary }) {
  if (summary.isPrn || summary.givenCount + summary.skippedCount + summary.notRecordedCount === 0) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {describeMedicationSummary(summary)}
      </ThemedText>
    );
  }
  return (
    <View style={styles.pills}>
      <StatusPill kind="recorded" label={`${summary.givenCount} given`} />
      {summary.skippedCount > 0 ? (
        <StatusPill kind="skipped" label={`${summary.skippedCount} skipped`} />
      ) : null}
      {summary.notRecordedCount > 0 ? (
        <StatusPill kind="notRecorded" label={`${summary.notRecordedCount} not recorded`} />
      ) : null}
    </View>
  );
}

export default function SummaryScreen() {
  const { columns, page } = useLayout();
  const theme = useTheme();
  const { controlRadius } = useAppearanceStyle();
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

  // Two columns balance best with this under the medications.
  const notesCard = summary ? (
    <CareCard category="note" title="Notable Notes">
      {summary.notableNotes.length === 0 ? (
        <EmptyState title="No notable notes recorded." />
      ) : (
        summary.notableNotes.map((note) => (
          <ThemedText key={note.id} type="default">
            ★ {note.note}
          </ThemedText>
        ))
      )}
      <ThemedText type="small" themeColor="textSecondary">
        {pluralize(summary.totalNoteCount, 'note')} recorded, {summary.notableNotes.length} notable
      </ThemedText>
    </CareCard>
  ) : null;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView ref={scrollRef} contentContainerStyle={page}>
          <ScreenHeader title="Summary" subtitle={`${careRecipient.name} · ${rangeLabel}`} />

          <ChipRow options={RANGE_OPTIONS} activeKey={rangeDays} onSelect={handleSelectRange} />

          {loadFailed ? (
            <LoadError
              hasOlderData={summary !== null}
              onRetry={() => setLoadAttempt((attempt) => attempt + 1)}
            />
          ) : null}

          {!summary ? null : (
            <>
              <CardColumns
                columns={columns}
                first={
                  <>
                    <CareCard category="feed" title="Feeds">
                      {summary.feedSummary.totalCount === 0 ? (
                        <EmptyState title="No feeds recorded." />
                      ) : (
                        <>
                          <ThemedText type="default">
                            <ThemedText type="figure">{summary.feedSummary.totalCount}</ThemedText>{' '}
                            {summary.feedSummary.totalCount === 1 ? 'feed' : 'feeds'} recorded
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
                    </CareCard>

                    <CareCard category="diaper" title="Diapers">
                      <View style={styles.stats}>
                        {(Object.keys(summary.diaperSummary) as DiaperType[]).map((type) => (
                          <Stat
                            key={type}
                            label={DIAPER_TYPE_LABEL[type]}
                            value={summary.diaperSummary[type]}
                          />
                        ))}
                      </View>
                    </CareCard>
                  </>
                }
                second={
                  <>
                    <CareCard category="medication" title="Medications">
                      {summary.medicationSummaries.length === 0 ? (
                        <EmptyState title="No medications tracked." />
                      ) : (
                        summary.medicationSummaries.map((medication) => (
                          <View key={medication.medicationId} style={styles.medicationRow}>
                            <ThemedText type="default">
                              {medication.name} · {medication.dosage}
                              {medication.isRemoved ? ' (no longer tracked)' : ''}
                            </ThemedText>
                            <MedicationCounts summary={medication} />
                          </View>
                        ))
                      )}
                      {hasUnrecordedDoses(summary.medicationSummaries) ? (
                        <ThemedText type="small" themeColor="textSecondary">
                          {NOT_RECORDED_EXPLANATION}
                        </ThemedText>
                      ) : null}
                    </CareCard>
                    {columns === 2 ? notesCard : null}
                  </>
                }
                third={columns === 2 ? undefined : notesCard}
              />

              {isPreviewing ? (
                <CareCard
                  icon="share"
                  title="Review before sharing"
                  style={columns > 1 && styles.previewWide}
                  onLayout={(event) =>
                    scrollRef.current?.scrollTo({ y: event.nativeEvent.layout.y, animated: true })
                  }
                >
                  <ThemedText type="small" themeColor="textSecondary">
                    This includes: {sensitiveContents.join('; ')}. Share it only with people who
                    should see it.
                  </ThemedText>
                  <View
                    style={[
                      styles.previewText,
                      { backgroundColor: theme.backgroundElement, borderRadius: controlRadius },
                    ]}
                  >
                    <ThemedText type="small" selectable>
                      {shareableText}
                    </ThemedText>
                  </View>
                  <PrimaryButton title="Share This Summary" onPress={handleShare} />
                  <TextButton
                    title="Cancel"
                    onPress={() => setIsPreviewing(false)}
                    accessibilityLabel="Cancel sharing"
                  />
                </CareCard>
              ) : (
                <PrimaryButton
                  title="Share Summary"
                  style={columns > 1 && styles.shareWide}
                  accessibilityHint="Shows a preview before anything is shared"
                  onPress={() => {
                    setShareMessage(null);
                    setIsPreviewing(true);
                  }}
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
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  medicationRow: {
    gap: 6,
  },
  // Beside a wide grid, a full-width button or line of text is hard to use.
  previewWide: {
    width: '100%',
    maxWidth: PageMaxWidth.single,
  },
  shareWide: {
    alignSelf: 'flex-start',
    minWidth: 280,
  },
  previewText: {
    padding: Spacing.three,
  },
});
