import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { CareCard } from '@/components/care-card';
import { Icon } from '@/components/icon';
import { LoadError } from '@/components/load-error';
import { PrimaryButton } from '@/components/primary-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, WebContentColumn } from '@/constants/theme';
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
import { useTheme } from '@/hooks/use-theme';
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

const DOSE_STATUS_LABEL: Partial<Record<DoseSlotStatus, string>> = {
  upcoming: 'Upcoming',
  due: 'Due now',
  missed: 'Not recorded',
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
  const theme = useTheme();
  const { session } = useSession();
  const { careRecipient } = useHousehold();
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
          event: 'INSERT',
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
          event: 'INSERT',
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
        { event: 'INSERT', schema: 'public', table: 'medication_events' },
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

  // Urgency colors are looked up by render (not module-level constants)
  // since they come from the active theme/palette — status-color and its
  // paired text label (STATUS_LABEL/DOSE_STATUS_LABEL) are shown together
  // everywhere below, never color alone.
  const statusColor: Record<FeedStatus, string | undefined> = {
    upcoming: undefined,
    due_soon: theme.statusWarning,
    due: theme.statusUrgent,
    overdue: theme.statusCritical,
  };
  const doseStatusColor: Partial<Record<DoseSlotStatus, string>> = {
    due: theme.statusUrgent,
    missed: theme.statusWarning,
  };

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
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <ThemedText type="small" themeColor="textSecondary">
                {getGreeting(now)}
              </ThemedText>
              <ThemedText type="subtitle" accessibilityRole="header">
                Caring for {careRecipient.name}
              </ThemedText>
            </View>
            <Avatar name={careRecipient.name} size={48} />
          </View>

          {loadFailed ? <LoadError hasOlderData={!isLoading} onRetry={refetch} /> : null}

          {/* Feeding is the hero card — the next-feed countdown is the
              highest-priority information on this screen. */}
          <View
            style={[
              styles.heroCard,
              { backgroundColor: theme.feedAccentSoft, borderColor: theme.border },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <Icon name="feed" size={22} color={theme.feedAccent} />
              <ThemedText type="smallBold" style={{ color: theme.feedAccent }}>
                Feeding
              </ThemedText>
            </View>

            {isLoading ? null : isFeedStale ? (
              // Weeks of "overdue" would bury anything that is truly urgent,
              // and most likely means feeds just weren't being logged.
              <View style={styles.heroStatusBlock}>
                <ThemedText type="default">No recent feeds recorded</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Log a feed to restart the next-feed countdown.
                </ThemedText>
              </View>
            ) : nextFeedAt && status ? (
              <View style={styles.heroStatusBlock}>
                <View style={styles.heroStatusLabelRow}>
                  {status !== 'upcoming' ? (
                    <Icon
                      name="warning"
                      size={16}
                      color={statusColor[status] ?? theme.textSecondary}
                    />
                  ) : null}
                  <ThemedText type="default" themeColor="textSecondary">
                    {STATUS_LABEL[status]}
                  </ThemedText>
                </View>
                {status !== 'due' ? (
                  <ThemedText
                    type="title"
                    style={statusColor[status] ? { color: statusColor[status] } : undefined}
                  >
                    {formatDuration(Math.abs(nextFeedAt.getTime() - now.getTime()) / 60_000)}
                  </ThemedText>
                ) : null}
              </View>
            ) : (
              <ThemedText type="default" themeColor="textSecondary">
                Log your first feed to start tracking.
              </ThemedText>
            )}

            {latestFeed ? (
              <ThemedText type="small" themeColor="textSecondary">
                Last recorded feed: {latestFeed.amount} {latestFeed.unit} ·{' '}
                {formatTimeAgo(new Date(latestFeed.fed_at), now)}
                {recordedBy(latestFeed.created_by)}
              </ThemedText>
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
          </View>

          <CareCard category="diaper" title="Diapers">
            {isLoading ? null : latestDiaper ? (
              <ThemedText type="small" themeColor="textSecondary">
                Last recorded change: {DIAPER_TYPE_LABEL[latestDiaper.type as DiaperType]} ·{' '}
                {formatTimeAgo(new Date(latestDiaper.changed_at), now)}
                {recordedBy(latestDiaper.created_by)}
              </ThemedText>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                No diaper changes recorded yet.
              </ThemedText>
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
                  style={[styles.diaperActionButton, { backgroundColor: theme.backgroundElement }]}
                >
                  {loggingDiaperType === type ? (
                    <ActivityIndicator color={theme.diaperAccent} />
                  ) : (
                    <>
                      <Icon name="diaper" size={22} color={theme.diaperAccent} />
                      <ThemedText type="small" style={{ color: theme.diaperAccent }}>
                        {DIAPER_TYPE_LABEL[type]}
                      </ThemedText>
                    </>
                  )}
                </Pressable>
              ))}
            </View>
          </CareCard>

          <CareCard category="medication" title="Medications">
            {medicationErrorMessage ? (
              <ThemedText type="small" themeColor="statusCritical">
                {medicationErrorMessage}
              </ThemedText>
            ) : null}

            {!isLoading && medications.length === 0 ? (
              <View style={styles.emptyStateRow}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.emptyStateText}>
                  No medications tracked yet.
                </ThemedText>
                <Link href="/settings/medications" asChild>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add a medication"
                    style={styles.addMedicationButton}
                  >
                    <Icon name="add" size={18} color={theme.medicationAccent} />
                    <ThemedText type="smallBold" style={{ color: theme.medicationAccent }}>
                      Add medication
                    </ThemedText>
                  </Pressable>
                </Link>
              </View>
            ) : null}

            {medicationSlotsByMedication.map(({ medication, slots }) => (
              <View key={medication.id} style={styles.medicationRow}>
                <ThemedText type="default">
                  {medication.name} · {medication.dosage}
                </ThemedText>

                {slots.length === 0 ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    No more doses scheduled today.
                  </ThemedText>
                ) : null}

                {slots.map((slot) =>
                  slot.event ? (
                    <ThemedText
                      key={slot.scheduledFor.getTime()}
                      type="small"
                      themeColor="textSecondary"
                    >
                      {formatTime(slot.scheduledFor)} dose ·{' '}
                      {slot.status === 'given' ? 'Given' : 'Skipped'}, recorded{' '}
                      {formatTime(new Date(slot.event.given_at))}
                      {recordedBy(slot.event.created_by)}
                    </ThemedText>
                  ) : null
                )}

                {openDoseSlots(slots).map((slot) => {
                  const doseKey = `${medication.id}:${slot.scheduledFor.getTime()}`;
                  const doseTime = formatTime(slot.scheduledFor);
                  return (
                    <View key={doseKey} style={styles.doseRow}>
                      <View style={styles.doseStatusLabelRow}>
                        {slot.status !== 'upcoming' ? (
                          <Icon
                            name="warning"
                            size={14}
                            color={doseStatusColor[slot.status] ?? theme.textSecondary}
                          />
                        ) : null}
                        <ThemedText
                          type="small"
                          style={slot.status === 'due' ? { color: doseStatusColor.due } : undefined}
                        >
                          {doseTime} dose · {DOSE_STATUS_LABEL[slot.status]}
                        </ThemedText>
                      </View>
                      <View style={styles.presetRow}>
                        <PrimaryButton
                          title="Given"
                          accessibilityLabel={`Record ${doseTime} ${medication.name} as given`}
                          onPress={() => handleLogDose(medication.id, slot.scheduledFor, 'given')}
                          isLoading={loggingDoseKey === `${doseKey}:given`}
                          disabled={loggingDoseKey !== null}
                          style={styles.presetButton}
                        />
                        <PrimaryButton
                          title="Skip"
                          accessibilityLabel={`Record ${doseTime} ${medication.name} as skipped`}
                          onPress={() => handleLogDose(medication.id, slot.scheduledFor, 'skipped')}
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
                    <ThemedText type="default">
                      {medication.name} · {medication.dosage}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      As needed ·{' '}
                      {lastGiven
                        ? `last recorded ${formatTimeAgo(new Date(lastGiven.given_at), now)}${recordedBy(lastGiven.created_by)}`
                        : 'none recorded in the last 24 hours'}
                    </ThemedText>
                    <PrimaryButton
                      title="Log now"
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
              <ThemedText type="default">{nextAppointment.title}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {formatDayAndTime(nextAppointmentAt, now)}
                {nextAppointment.provider ? ` · ${nextAppointment.provider}` : ''}
                {nextAppointment.location ? ` · ${nextAppointment.location}` : ''}
              </ThemedText>
            </CareCard>
          ) : null}

          <CareCard category="note" title="Care Notes">
            {isLoading ? null : latestNote ? (
              <View style={styles.noteRow}>
                <View style={styles.noteInfo}>
                  <ThemedText type="default">
                    {latestNote.is_notable ? '★ ' : ''}
                    {latestNote.note}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {latestNote.is_notable ? 'Notable · ' : ''}
                    {formatTimeAgo(new Date(latestNote.created_at), now)}
                    {recordedBy(latestNote.created_by)}
                  </ThemedText>
                </View>
                {session?.user?.id === latestNote.created_by ? (
                  <View style={styles.rowActions}>
                    <Pressable
                      onPress={() => startEditingNote(latestNote)}
                      accessibilityRole="button"
                      accessibilityLabel="Edit note"
                    >
                      <ThemedText type="link">Edit</ThemedText>
                    </Pressable>
                    <Pressable
                      onPress={() => handleDeleteNote(latestNote)}
                      accessibilityRole="button"
                      accessibilityLabel="Delete note"
                    >
                      <ThemedText type="link" themeColor="statusCritical">
                        Delete
                      </ThemedText>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                No notes yet.
              </ThemedText>
            )}

            {otherImportantNotes.length > 0 ? (
              <View style={styles.importantNotes}>
                <ThemedText type="smallBold" themeColor="textSecondary">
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
              <View style={styles.prnRow}>
                <ThemedText type="default">Notable</ThemedText>
                <Switch
                  value={noteIsNotable}
                  onValueChange={setNoteIsNotable}
                  accessibilityLabel="Notable"
                />
              </View>
              <View style={styles.presetRow}>
                <PrimaryButton
                  title={editingNoteId ? 'Save Changes' : 'Add Note'}
                  onPress={handleSaveNote}
                  isLoading={isSavingNote}
                  style={styles.presetButton}
                />
                {editingNoteId ? (
                  <Pressable
                    onPress={cancelEditingNote}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel editing note"
                  >
                    <ThemedText type="link">Cancel</ThemedText>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </CareCard>

          <Link href="/timeline">
            <ThemedText type="linkPrimary">See all recent activity</ThemedText>
          </Link>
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
    gap: Spacing.four,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  headerText: {
    // Lets a long greeting wrap instead of pushing the avatar off-screen.
    flex: 1,
    gap: Spacing.half,
  },
  heroCard: {
    borderRadius: Spacing.four,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  heroStatusBlock: {
    gap: Spacing.one,
  },
  heroStatusLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  doseStatusLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  medicationRow: {
    gap: Spacing.one,
  },
  doseRow: {
    gap: Spacing.one,
    marginTop: Spacing.one,
  },
  diaperActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  diaperActionButton: {
    minWidth: Spacing.touchTarget * 1.6,
    minHeight: Spacing.touchTarget,
    borderRadius: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  emptyStateRow: {
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  emptyStateText: {
    flexShrink: 1,
  },
  addMedicationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: Spacing.touchTarget,
  },
  noteRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  noteInfo: {
    flex: 1,
    gap: Spacing.half,
  },
  rowActions: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  importantNotes: {
    gap: Spacing.two,
  },
  importantNote: {
    gap: Spacing.half,
  },
  noteForm: {
    gap: Spacing.two,
  },
  prnRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  presetButton: {
    minWidth: 100,
  },
});
