import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardColumns } from '@/components/card-columns';
import { CareCard } from '@/components/care-card';
import { EmptyState } from '@/components/empty-state';
import { LoadError } from '@/components/load-error';
import { PrimaryButton } from '@/components/primary-button';
import { ScreenHeader } from '@/components/screen-header';
import { StatusPill, StatusPillKind } from '@/components/status-pill';
import { TextButton, TextLink } from '@/components/text-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ToggleRow } from '@/components/toggle-row';
import { Spacing } from '@/constants/theme';
import { Appointment, fetchUpcomingAppointmentsForReminders } from '@/features/appointments/api';
import { useSession } from '@/features/auth/session-provider';
import {
  CareNote,
  createCareNote,
  deleteCareNote,
  fetchCareNotesSince,
  fetchLatestCareNote,
  updateCareNote,
} from '@/features/careNotes/api';
import { createDiaperChange, Diaper, fetchLatestDiaper } from '@/features/diapers/api';
import { DIAPER_TYPE_LABEL } from '@/features/diapers/logic';
import {
  createFeed,
  Feed,
  FeedPreset,
  fetchFeedPresets,
  fetchLatestFeed,
} from '@/features/feeds/api';
import { calculateNextFeed, getFeedStatus, isFeedRecordStale } from '@/features/feeds/logic';
import { useHousehold } from '@/features/households/household-provider';
import { useRecordedBy } from '@/features/households/use-caregiver-name';
import {
  fetchActiveMedications,
  fetchMedicationEventsSince,
  logMedicationEvent,
  Medication,
  MedicationEvent,
} from '@/features/medications/api';
import { computeTodaysDoseSlots, DoseSlot, DoseSlotStatus } from '@/features/medications/logic';
import { CareRecipientAvatar } from '@/features/profilePhotos/private-avatar';
import { EditableRecord, RecordEditor } from '@/features/records/record-editor';
import { useLayout } from '@/hooks/use-layout';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';
import { formatDayAndTime, formatDuration, formatTime, formatTimeAgo } from '@/lib/dates/format';
import { supabase } from '@/lib/supabase/client';
import { DiaperType, FeedStatus, FeedUnit } from '@/types';

const DIAPER_TYPES: DiaperType[] = ['wet', 'dirty', 'both', 'dry'];

const STATUS_LABEL: Record<FeedStatus, string> = {
  upcoming: 'Next feed in',
  due_soon: 'Feed due soon, in',
  due: 'Feed due now',
  overdue: 'Feed overdue by',
};

const FEED_STATUS_KIND: Record<FeedStatus, StatusPillKind> = {
  upcoming: 'upcoming',
  due_soon: 'soon',
  due: 'due',
  overdue: 'overdue',
};

const DOSE_STATUS_LABEL: Record<DoseSlotStatus, string> = {
  upcoming: 'Upcoming',
  due: 'Due now',
  missed: 'Not recorded',
  given: 'Given',
  skipped: 'Skipped',
};

const DOSE_STATUS_KIND: Record<DoseSlotStatus, StatusPillKind> = {
  upcoming: 'upcoming',
  due: 'due',
  missed: 'notRecorded',
  given: 'recorded',
  skipped: 'skipped',
};

const DAY_MS = 24 * 60 * 60_000;
// How far back an important note, and ahead an appointment, is still worth
// surfacing to whoever is taking over.
const IMPORTANT_NOTE_DAYS = 3;
const APPOINTMENT_LOOKAHEAD_DAYS = 7;
const MAX_IMPORTANT_NOTES = 3;

// Everything still needing someone's attention, plus the next dose coming up.
// A single "next" dose isn't enough: an unrecorded morning dose would hide a
// later one that is due now.
function openDoseSlots(slots: DoseSlot<MedicationEvent>[]): DoseSlot<MedicationEvent>[] {
  const nextUpcoming = slots.find((slot) => slot.status === 'upcoming');
  return slots.filter(
    (slot) => slot.status === 'due' || slot.status === 'missed' || slot === nextUpcoming
  );
}

function getGreeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function TodayScreen() {
  const { columns, page } = useLayout();
  const theme = useTheme();
  const { controlRadius } = useAppearanceStyle();
  const { session } = useSession();
  const { careRecipient, caregivers } = useHousehold();
  const recordedBy = useRecordedBy();
  const [latestFeed, setLatestFeed] = useState<Feed | null>(null);
  const [presets, setPresets] = useState<FeedPreset[]>([]);
  const [latestDiaper, setLatestDiaper] = useState<Diaper | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [medicationEvents, setMedicationEvents] = useState<MedicationEvent[]>([]);
  const [latestNote, setLatestNote] = useState<CareNote | null>(null);
  const [importantNotes, setImportantNotes] = useState<CareNote[]>([]);
  const [nextAppointment, setNextAppointment] = useState<Appointment | null>(null);
  // Only until the first load: later refreshes keep the current data on
  // screen instead of blanking it.
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loggingPresetId, setLoggingPresetId] = useState<string | null>(null);
  const [loggingDiaperType, setLoggingDiaperType] = useState<DiaperType | null>(null);
  const [loggingDoseKey, setLoggingDoseKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [diaperErrorMessage, setDiaperErrorMessage] = useState<string | null>(null);
  const [medicationErrorMessage, setMedicationErrorMessage] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [noteIsNotable, setNoteIsNotable] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteErrorMessage, setNoteErrorMessage] = useState<string | null>(null);
  const [editingRecord, setEditingRecord] = useState<EditableRecord | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const refetch = useCallback(async () => {
    if (!careRecipient) return;
    const fetchedAt = new Date();
    try {
      const [
        fetchedFeed,
        fetchedPresets,
        fetchedDiaper,
        fetchedMedications,
        fetchedNote,
        recentNotes,
        appointments,
      ] = await Promise.all([
        fetchLatestFeed(careRecipient.id),
        fetchFeedPresets(careRecipient.id),
        fetchLatestDiaper(careRecipient.id),
        fetchActiveMedications(careRecipient.id),
        fetchLatestCareNote(careRecipient.id),
        fetchCareNotesSince(
          careRecipient.id,
          new Date(fetchedAt.getTime() - IMPORTANT_NOTE_DAYS * DAY_MS)
        ),
        fetchUpcomingAppointmentsForReminders(careRecipient.id, fetchedAt),
      ]);
      // A full 24 hours rather than since midnight, so an as-needed dose given
      // late last night still shows in the early morning.
      const fetchedEvents = await fetchMedicationEventsSince(
        fetchedMedications.map((medication) => medication.id),
        new Date(fetchedAt.getTime() - DAY_MS)
      );
      setLatestFeed(fetchedFeed);
      setPresets(fetchedPresets);
      setLatestDiaper(fetchedDiaper);
      setMedications(fetchedMedications);
      setMedicationEvents(fetchedEvents);
      setLatestNote(fetchedNote);
      setImportantNotes(recentNotes.filter((note) => note.is_notable));
      setNextAppointment(
        appointments.reduce<Appointment | null>(
          (soonest, appointment) =>
            !soonest || new Date(appointment.scheduled_at) < new Date(soonest.scheduled_at)
              ? appointment
              : soonest,
          null
        )
      );
      setNow(new Date());
      setLoadFailed(false);
      setIsLoading(false);
    } catch (error) {
      console.warn('Failed to load Today', error);
      setLoadFailed(true);
    }
  }, [careRecipient]);

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  // useFocusEffect only fires on navigation focus (mount, tab switch) — it
  // does not fire when the app is merely backgrounded and foregrounded
  // again without a navigation change. Without this, a phone that's left
  // backgrounded (not force-quit) would never notice another caregiver
  // logging a feed on a different device, and would fire a stale
  // notification at the old time.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') refetch();
    });
    return () => subscription.remove();
  }, [refetch]);

  // Makes the common case (another caregiver logs a feed or edits a
  // preset while this screen is open) near-instant. The focus/resume
  // polling above stays as a correctness fallback — a dropped or
  // never-reconnected websocket must not mean permanently stale data.
  useEffect(() => {
    if (!careRecipient?.id) return;

    const channel = supabase
      .channel(`feeds-changes-${careRecipient.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'feeds',
          filter: `care_recipient_id=eq.${careRecipient.id}`,
        },
        () => refetch()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'feed_presets',
          filter: `care_recipient_id=eq.${careRecipient.id}`,
        },
        () => refetch()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'diapers',
          filter: `care_recipient_id=eq.${careRecipient.id}`,
        },
        () => refetch()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'medications',
          filter: `care_recipient_id=eq.${careRecipient.id}`,
        },
        () => refetch()
      )
      .on(
        // medication_events has no care_recipient_id column to filter on
        // directly — RLS already scopes delivered rows to the caller's own
        // household (verified in Milestone 5), so an unfiltered
        // subscription here is still correctly scoped, not a broad listen.
        'postgres_changes',
        { event: '*', schema: 'public', table: 'medication_events' },
        () => refetch()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'care_notes',
          filter: `care_recipient_id=eq.${careRecipient.id}`,
        },
        () => refetch()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [careRecipient?.id, refetch]);

  const lastFeedAt = latestFeed ? new Date(latestFeed.fed_at) : null;
  const nextFeedAt = careRecipient
    ? calculateNextFeed(lastFeedAt, careRecipient.feed_interval_minutes)
    : null;
  const status = getFeedStatus(nextFeedAt, now);
  const isFeedStale = isFeedRecordStale(nextFeedAt, now);

  const scheduledMedications = useMemo(() => medications.filter((m) => !m.is_prn), [medications]);

  const medicationSlotsByMedication = useMemo(
    () =>
      scheduledMedications.map((medication) => ({
        medication,
        slots: computeTodaysDoseSlots<MedicationEvent>(medication, medicationEvents, now),
      })),
    [scheduledMedications, medicationEvents, now]
  );

  if (!careRecipient) return null;

  const handleLogPreset = async (preset: FeedPreset) => {
    setErrorMessage(null);
    setLoggingPresetId(preset.id);
    const { data, error } = await createFeed(
      careRecipient.id,
      preset.amount,
      preset.unit as FeedUnit
    );
    setLoggingPresetId(null);
    if (error) {
      setErrorMessage('Something went wrong logging that feed. Please try again.');
      return;
    }
    if (data) setLatestFeed(data);
  };

  const handleLogDiaper = async (type: DiaperType) => {
    setDiaperErrorMessage(null);
    setLoggingDiaperType(type);
    const { data, error } = await createDiaperChange(careRecipient.id, type);
    setLoggingDiaperType(null);
    if (error) {
      setDiaperErrorMessage('Something went wrong logging that change. Please try again.');
      return;
    }
    if (data) setLatestDiaper(data);
  };

  const handleLogDose = async (
    medicationId: string,
    scheduledFor: Date,
    status: 'given' | 'skipped'
  ) => {
    setMedicationErrorMessage(null);
    const key = `${medicationId}:${scheduledFor.getTime()}:${status}`;
    setLoggingDoseKey(key);
    const { data, error } = await logMedicationEvent(medicationId, status, scheduledFor);
    setLoggingDoseKey(null);
    if (error) {
      setMedicationErrorMessage('Something went wrong logging that dose. Please try again.');
      return;
    }
    if (data) setMedicationEvents((current) => [...current, data]);
  };

  const handleLogPrn = async (medicationId: string) => {
    setMedicationErrorMessage(null);
    const key = `${medicationId}:prn`;
    setLoggingDoseKey(key);
    const { data, error } = await logMedicationEvent(medicationId, 'prn_given', null);
    setLoggingDoseKey(null);
    if (error) {
      setMedicationErrorMessage('Something went wrong logging that dose. Please try again.');
      return;
    }
    if (data) setMedicationEvents((current) => [...current, data]);
  };

  const startEditingNote = (note: CareNote) => {
    setEditingNoteId(note.id);
    setNoteText(note.note);
    setNoteIsNotable(note.is_notable);
    setNoteErrorMessage(null);
  };

  const cancelEditingNote = () => {
    setEditingNoteId(null);
    setNoteText('');
    setNoteIsNotable(false);
    setNoteErrorMessage(null);
  };

  const handleSaveNote = async () => {
    setNoteErrorMessage(null);
    if (noteText.trim().length === 0) {
      setNoteErrorMessage('Please enter a note.');
      return;
    }
    setIsSavingNote(true);
    const { data, error } = editingNoteId
      ? await updateCareNote(editingNoteId, noteText.trim(), noteIsNotable)
      : await createCareNote(careRecipient.id, noteText.trim(), noteIsNotable);
    setIsSavingNote(false);
    if (error) {
      setNoteErrorMessage('Something went wrong saving that note. Please try again.');
      return;
    }
    if (data) {
      setLatestNote(data);
      setImportantNotes((current) => {
        const others = current.filter((note) => note.id !== data.id);
        return data.is_notable ? [data, ...others] : others;
      });
      cancelEditingNote();
    }
  };

  const handleDeleteNote = async (note: CareNote) => {
    setNoteErrorMessage(null);
    const { error } = await deleteCareNote(note.id);
    if (error) {
      setNoteErrorMessage('Something went wrong deleting that note. Please try again.');
      return;
    }
    if (editingNoteId === note.id) cancelEditingNote();
    setImportantNotes((current) => current.filter((other) => other.id !== note.id));
    // The next-most-recent note (if any) needs a fresh fetch — deleting
    // doesn't tell us what it is, only that this one is gone.
    if (latestNote?.id === note.id) {
      setLatestNote(await fetchLatestCareNote(careRecipient.id));
    }
  };

  const needsName =
    caregivers.length > 1 &&
    caregivers.some(
      (caregiver) => caregiver.user_id === session?.user?.id && caregiver.display_name === null
    );

  const isMine = (record: { created_by: string }) => session?.user?.id === record.created_by;
  const recordEditor = editingRecord ? (
    <RecordEditor
      key={editingRecord.record.id}
      target={editingRecord}
      onChanged={() => {
        setEditingRecord(null);
        refetch();
      }}
      onCancel={() => setEditingRecord(null)}
    />
  ) : null;

  // The latest note is always shown in full below, so it isn't repeated here.
  const otherImportantNotes = importantNotes
    .filter((note) => note.id !== latestNote?.id)
    .slice(0, MAX_IMPORTANT_NOTES);
  const nextAppointmentAt = nextAppointment ? new Date(nextAppointment.scheduled_at) : null;
  const showAppointment =
    nextAppointmentAt !== null &&
    nextAppointmentAt > now &&
    nextAppointmentAt.getTime() - now.getTime() <= APPOINTMENT_LOOKAHEAD_DAYS * DAY_MS;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={page}>
          <ScreenHeader
            eyebrow={getGreeting(now)}
            title={`Caring for ${careRecipient.name}`}
            right={<CareRecipientAvatar careRecipient={careRecipient} size={48} />}
          />

          {loadFailed ? <LoadError hasOlderData={!isLoading} onRetry={refetch} /> : null}

          <CardColumns
            columns={columns}
            first={
              <>
                {/* Feeding is the hero card — the next-feed countdown is the
              highest-priority information on this screen. */}
                <CareCard category="feed" title="Feeding" emphasis>
                  {isLoading ? null : isFeedStale ? (
                    // Weeks of "overdue" would bury anything that is truly urgent,
                    // and most likely means feeds just weren't being logged.
                    <EmptyState
                      title="No recent feeds recorded"
                      description="Log a feed to restart the next-feed countdown."
                    />
                  ) : nextFeedAt && status ? (
                    <View style={styles.heroStatusBlock}>
                      {status === 'upcoming' ? (
                        <ThemedText type="default" themeColor="textSecondary">
                          {STATUS_LABEL[status]}
                        </ThemedText>
                      ) : (
                        <StatusPill kind={FEED_STATUS_KIND[status]} label={STATUS_LABEL[status]} />
                      )}
                      {status !== 'due' ? (
                        <ThemedText
                          type="display"
                          themeColor={status === 'overdue' ? 'statusCritical' : 'text'}
                        >
                          {formatDuration(Math.abs(nextFeedAt.getTime() - now.getTime()) / 60_000)}
                        </ThemedText>
                      ) : null}
                    </View>
                  ) : (
                    <EmptyState title="Log your first feed to start tracking." />
                  )}

                  {editingRecord?.type === 'feed' ? (
                    recordEditor
                  ) : latestFeed ? (
                    <View style={styles.recordRow}>
                      <ThemedText type="small" themeColor="textSecondary" style={styles.recordText}>
                        Last recorded feed: {latestFeed.amount} {latestFeed.unit} ·{' '}
                        {formatTimeAgo(new Date(latestFeed.fed_at), now)}
                        {recordedBy(latestFeed.created_by)}
                        {latestFeed.edited_at ? ' · Edited' : ''}
                      </ThemedText>
                      {isMine(latestFeed) ? (
                        <TextButton
                          title="Edit"
                          accessibilityLabel="Edit last recorded feed"
                          onPress={() => setEditingRecord({ type: 'feed', record: latestFeed })}
                        />
                      ) : null}
                    </View>
                  ) : null}

                  {errorMessage ? (
                    <ThemedText type="small" themeColor="statusCritical">
                      {errorMessage}
                    </ThemedText>
                  ) : null}

                  {presets.length > 0 ? (
                    <View style={styles.presetRow}>
                      {presets.map((preset) => (
                        <PrimaryButton
                          key={preset.id}
                          title={`${preset.amount} ${preset.unit}`}
                          onPress={() => handleLogPreset(preset)}
                          isLoading={loggingPresetId === preset.id}
                          disabled={loggingPresetId !== null}
                          style={styles.presetButton}
                        />
                      ))}
                    </View>
                  ) : !isLoading ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      Add quick-log presets in Settings to log feeds with one tap.
                    </ThemedText>
                  ) : null}
                </CareCard>

                <CareCard category="diaper" title="Diapers">
                  {isLoading ? null : editingRecord?.type === 'diaper' ? (
                    recordEditor
                  ) : latestDiaper ? (
                    <View style={styles.recordRow}>
                      <ThemedText type="small" themeColor="textSecondary" style={styles.recordText}>
                        Last recorded change: {DIAPER_TYPE_LABEL[latestDiaper.type as DiaperType]} ·{' '}
                        {formatTimeAgo(new Date(latestDiaper.changed_at), now)}
                        {recordedBy(latestDiaper.created_by)}
                        {latestDiaper.edited_at ? ' · Edited' : ''}
                      </ThemedText>
                      {isMine(latestDiaper) ? (
                        <TextButton
                          title="Edit"
                          accessibilityLabel="Edit last recorded diaper change"
                          onPress={() => setEditingRecord({ type: 'diaper', record: latestDiaper })}
                        />
                      ) : null}
                    </View>
                  ) : (
                    <EmptyState title="No diaper changes recorded yet." />
                  )}

                  {diaperErrorMessage ? (
                    <ThemedText type="small" themeColor="statusCritical">
                      {diaperErrorMessage}
                    </ThemedText>
                  ) : null}

                  <View style={styles.diaperActionsRow}>
                    {DIAPER_TYPES.map((type) => (
                      <Pressable
                        key={type}
                        onPress={() => handleLogDiaper(type)}
                        disabled={loggingDiaperType !== null}
                        accessibilityRole="button"
                        accessibilityLabel={`Log ${DIAPER_TYPE_LABEL[type]} diaper change`}
                        style={[
                          styles.diaperActionButton,
                          { borderColor: theme.borderStrong, borderRadius: controlRadius },
                        ]}
                      >
                        {loggingDiaperType === type ? (
                          <ActivityIndicator color={theme.diaperAccent} />
                        ) : (
                          <ThemedText type="smallBold">{DIAPER_TYPE_LABEL[type]}</ThemedText>
                        )}
                      </Pressable>
                    ))}
                  </View>
                </CareCard>
              </>
            }
            second={
              <>
                <CareCard category="medication" title="Medications">
                  {medicationErrorMessage ? (
                    <ThemedText type="small" themeColor="statusCritical">
                      {medicationErrorMessage}
                    </ThemedText>
                  ) : null}

                  {!isLoading && medications.length === 0 ? (
                    <EmptyState title="No medications tracked yet.">
                      <TextLink href="/settings/medications" title="Add medication" />
                    </EmptyState>
                  ) : null}

                  {medicationSlotsByMedication.map(({ medication, slots }) => (
                    <View key={medication.id} style={styles.medicationRow}>
                      <ThemedText type="default" style={styles.itemTitle}>
                        {medication.name} · {medication.dosage}
                      </ThemedText>

                      {slots.length === 0 ? (
                        <ThemedText type="small" themeColor="textSecondary">
                          No more doses scheduled today.
                        </ThemedText>
                      ) : null}

                      {slots.map(({ scheduledFor, status: slotStatus, event }) =>
                        !event ? null : editingRecord?.record.id === event.id ? (
                          <View key={scheduledFor.getTime()}>{recordEditor}</View>
                        ) : (
                          <View key={scheduledFor.getTime()} style={styles.recordRow}>
                            <StatusPill
                              kind={DOSE_STATUS_KIND[slotStatus]}
                              label={DOSE_STATUS_LABEL[slotStatus]}
                            />
                            <ThemedText
                              type="small"
                              themeColor="textSecondary"
                              style={styles.recordText}
                            >
                              {formatTime(scheduledFor)} dose, recorded{' '}
                              {formatTime(new Date(event.given_at))}
                              {recordedBy(event.created_by)}
                              {event.edited_at ? ' · Edited' : ''}
                            </ThemedText>
                            {isMine(event) ? (
                              <TextButton
                                title="Edit"
                                accessibilityLabel={`Edit ${formatTime(scheduledFor)} ${medication.name} dose`}
                                onPress={() =>
                                  setEditingRecord({ type: 'medication', record: event })
                                }
                              />
                            ) : null}
                          </View>
                        )
                      )}

                      {openDoseSlots(slots).map((slot) => {
                        // A dose that isn't due yet shouldn't invite a quick tap.
                        const isUpcoming = slot.status === 'upcoming';
                        const doseKey = `${medication.id}:${slot.scheduledFor.getTime()}`;
                        const doseTime = formatTime(slot.scheduledFor);
                        return (
                          <View key={doseKey} style={styles.doseRow}>
                            <View style={styles.doseHeader}>
                              <ThemedText type="smallBold">{doseTime} dose</ThemedText>
                              <StatusPill
                                kind={DOSE_STATUS_KIND[slot.status]}
                                label={DOSE_STATUS_LABEL[slot.status]}
                              />
                            </View>
                            <View style={styles.presetRow}>
                              <PrimaryButton
                                title="Given"
                                variant={isUpcoming ? 'secondary' : 'primary'}
                                accessibilityLabel={`Record ${doseTime} ${medication.name} as given`}
                                onPress={() =>
                                  handleLogDose(medication.id, slot.scheduledFor, 'given')
                                }
                                isLoading={loggingDoseKey === `${doseKey}:given`}
                                disabled={loggingDoseKey !== null}
                                style={styles.presetButton}
                              />
                              <PrimaryButton
                                title="Skip"
                                variant="secondary"
                                accessibilityLabel={`Record ${doseTime} ${medication.name} as skipped`}
                                onPress={() =>
                                  handleLogDose(medication.id, slot.scheduledFor, 'skipped')
                                }
                                isLoading={loggingDoseKey === `${doseKey}:skipped`}
                                disabled={loggingDoseKey !== null}
                                style={styles.presetButton}
                              />
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  ))}

                  {medications
                    .filter((medication) => medication.is_prn)
                    .map((medication) => {
                      const lastGiven = medicationEvents
                        .filter((event) => event.medication_id === medication.id)
                        .reduce<MedicationEvent | null>(
                          (latest, event) =>
                            !latest || new Date(event.given_at) > new Date(latest.given_at)
                              ? event
                              : latest,
                          null
                        );
                      return (
                        <View key={medication.id} style={styles.medicationRow}>
                          <ThemedText type="default" style={styles.itemTitle}>
                            {medication.name} · {medication.dosage}
                          </ThemedText>
                          {lastGiven && editingRecord?.record.id === lastGiven.id ? (
                            recordEditor
                          ) : (
                            <View style={styles.recordRow}>
                              <ThemedText
                                type="small"
                                themeColor="textSecondary"
                                style={styles.recordText}
                              >
                                As needed ·{' '}
                                {lastGiven
                                  ? `last recorded ${formatTimeAgo(new Date(lastGiven.given_at), now)}${recordedBy(lastGiven.created_by)}${lastGiven.edited_at ? ' · Edited' : ''}`
                                  : 'none recorded in the last 24 hours'}
                              </ThemedText>
                              {lastGiven && isMine(lastGiven) ? (
                                <TextButton
                                  title="Edit"
                                  accessibilityLabel={`Edit last ${medication.name} dose`}
                                  onPress={() =>
                                    setEditingRecord({ type: 'medication', record: lastGiven })
                                  }
                                />
                              ) : null}
                            </View>
                          )}
                          <PrimaryButton
                            title="Log now"
                            variant="secondary"
                            accessibilityLabel={`Record ${medication.name} as given now`}
                            onPress={() => handleLogPrn(medication.id)}
                            isLoading={loggingDoseKey === `${medication.id}:prn`}
                            disabled={loggingDoseKey !== null}
                            style={styles.presetButton}
                          />
                        </View>
                      );
                    })}
                </CareCard>

                {showAppointment && nextAppointment && nextAppointmentAt ? (
                  <CareCard category="appointment" title="Next appointment">
                    <View style={styles.itemInfo}>
                      <ThemedText type="default" style={styles.itemTitle}>
                        {nextAppointment.title}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {formatDayAndTime(nextAppointmentAt, now)}
                        {nextAppointment.provider ? ` · ${nextAppointment.provider}` : ''}
                        {nextAppointment.location ? ` · ${nextAppointment.location}` : ''}
                      </ThemedText>
                    </View>
                  </CareCard>
                ) : null}
              </>
            }
            third={
              <>
                <CareCard category="note" title="Care Notes">
                  {isLoading ? null : latestNote ? (
                    <View style={styles.itemInfo}>
                      <ThemedText type="default">
                        {latestNote.is_notable ? '★ ' : ''}
                        {latestNote.note}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {latestNote.is_notable ? 'Notable · ' : ''}
                        {formatTimeAgo(new Date(latestNote.created_at), now)}
                        {recordedBy(latestNote.created_by)}
                      </ThemedText>
                      {session?.user?.id === latestNote.created_by ? (
                        <View style={styles.rowActions}>
                          <TextButton
                            title="Edit"
                            onPress={() => startEditingNote(latestNote)}
                            accessibilityLabel="Edit note"
                          />
                          <TextButton
                            title="Delete"
                            destructive
                            onPress={() => handleDeleteNote(latestNote)}
                            accessibilityLabel="Delete note"
                          />
                        </View>
                      ) : null}
                    </View>
                  ) : (
                    <EmptyState title="No notes yet." />
                  )}

                  {otherImportantNotes.length > 0 ? (
                    <View style={[styles.importantNotes, { borderTopColor: theme.border }]}>
                      <ThemedText type="smallBold" themeColor="textSecondary" headingLevel={3}>
                        Earlier notable notes
                      </ThemedText>
                      {otherImportantNotes.map((note) => (
                        <View key={note.id} style={styles.importantNote}>
                          <ThemedText type="default">★ {note.note}</ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {formatTimeAgo(new Date(note.created_at), now)}
                            {recordedBy(note.created_by)}
                          </ThemedText>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  {noteErrorMessage ? (
                    <ThemedText type="small" themeColor="statusCritical">
                      {noteErrorMessage}
                    </ThemedText>
                  ) : null}

                  <View style={styles.noteForm}>
                    <TextField
                      label={editingNoteId ? 'Edit note' : 'Add a note'}
                      value={noteText}
                      onChangeText={setNoteText}
                      multiline
                    />
                    <ToggleRow
                      label="Notable"
                      value={noteIsNotable}
                      onValueChange={setNoteIsNotable}
                    />
                    <View style={styles.presetRow}>
                      <PrimaryButton
                        title={editingNoteId ? 'Save Changes' : 'Add Note'}
                        variant="secondary"
                        onPress={handleSaveNote}
                        isLoading={isSavingNote}
                        style={styles.presetButton}
                      />
                      {editingNoteId ? (
                        <TextButton
                          title="Cancel"
                          onPress={cancelEditingNote}
                          accessibilityLabel="Cancel editing note"
                        />
                      ) : null}
                    </View>
                  </View>
                </CareCard>

                {/* Invited caregivers skip setup, so nothing else asks for a name.
              Kept below the care information. */}
                {needsName ? (
                  <CareCard icon="person" title="Add your name">
                    <ThemedText type="small" themeColor="textSecondary">
                      Other caregivers see part of your email address next to what you log. Add your
                      name in Settings so they know it was you.
                    </ThemedText>
                    <TextLink href="/settings" title="Go to Settings" />
                  </CareCard>
                ) : null}
              </>
            }
          />

          <TextLink href="/timeline" title="See all recent activity" />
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
  heroStatusBlock: {
    gap: Spacing.one,
  },
  itemTitle: {
    fontWeight: 600,
  },
  medicationRow: {
    gap: Spacing.two,
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  recordText: {
    flex: 1,
  },
  doseRow: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  doseHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  diaperActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  // Four across on the narrowest phones, wrapping if text is enlarged.
  diaperActionButton: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 52,
    minHeight: 48,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemInfo: {
    gap: Spacing.one,
  },
  rowActions: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  importantNotes: {
    gap: 12,
    borderTopWidth: 1,
    paddingTop: Spacing.three,
  },
  importantNote: {
    gap: Spacing.half,
  },
  noteForm: {
    gap: Spacing.two,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  presetButton: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 100,
  },
});
