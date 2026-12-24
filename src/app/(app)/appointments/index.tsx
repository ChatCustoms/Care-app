import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Appointment,
  cancelAppointment,
  createAppointment,
  fetchAppointments,
  updateAppointment,
} from '@/features/appointments/api';
import {
  combineDateAndTime,
  describePastStatus,
  groupAppointments,
} from '@/features/appointments/logic';
import { CareCard } from '@/components/care-card';
import { ChipRow } from '@/components/chip-row';
import { EmptyState } from '@/components/empty-state';
import { LoadError } from '@/components/load-error';
import { PrimaryButton } from '@/components/primary-button';
import { ScreenHeader } from '@/components/screen-header';
import { StatusPill, StatusPillKind } from '@/components/status-pill';
import { TextButton } from '@/components/text-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, WebContentColumn } from '@/constants/theme';
import { useHousehold } from '@/features/households/household-provider';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';
import { formatDayAndTime } from '@/lib/dates/format';
import { AppointmentStatus } from '@/types';

const STATUS_OPTIONS: { key: AppointmentStatus; label: string }[] = [
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

// An appointment whose time passed with nothing noted looks like any other
// missing record.
const PAST_STATUS_KIND: Record<AppointmentStatus, StatusPillKind> = {
  scheduled: 'notRecorded',
  completed: 'recorded',
  cancelled: 'skipped',
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function dateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function timeInputValue(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// A quick visual anchor for scanning. The full date is written out beside it,
// so this is hidden from screen readers.
function DateTile({ date, isPast = false }: { date: Date; isPast?: boolean }) {
  const theme = useTheme();
  const { badgeRadius } = useAppearanceStyle();
  return (
    <View
      style={[
        styles.dateTile,
        {
          backgroundColor: isPast ? theme.backgroundElement : theme.appointmentAccentSoft,
          borderRadius: badgeRadius,
        },
      ]}
      aria-hidden
    >
      <ThemedText type="smallBold" style={styles.dateTileMonth}>
        {date.toLocaleDateString([], { month: 'short' })}
      </ThemedText>
      <ThemedText type="figure" style={styles.dateTileDay}>
        {date.getDate()}
      </ThemedText>
    </View>
  );
}

export default function AppointmentsScreen() {
  const { careRecipient } = useHousehold();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [location, setLocation] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [status, setStatus] = useState<AppointmentStatus>('scheduled');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!careRecipient) return;
    try {
      setAppointments(await fetchAppointments(careRecipient.id));
      setLoadFailed(false);
      setIsLoading(false);
    } catch (error) {
      console.warn('Failed to load appointments', error);
      setLoadFailed(true);
    }
  }, [careRecipient]);

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setProvider('');
    setLocation('');
    setDateStr('');
    setTimeStr('');
    setStatus('scheduled');
    setNotes('');
    setFormError(null);
  };

  const startEditing = (appointment: Appointment) => {
    const scheduledDate = new Date(appointment.scheduled_at);
    setEditingId(appointment.id);
    setTitle(appointment.title);
    setProvider(appointment.provider ?? '');
    setLocation(appointment.location ?? '');
    setDateStr(dateInputValue(scheduledDate));
    setTimeStr(timeInputValue(scheduledDate));
    setStatus(appointment.status as AppointmentStatus);
    setNotes(appointment.notes ?? '');
    setFormError(null);
  };

  const handleSave = async () => {
    if (!careRecipient) return;
    setFormError(null);

    if (title.trim().length === 0) {
      setFormError('Please enter a title.');
      return;
    }
    const scheduledAt = combineDateAndTime(dateStr.trim(), timeStr.trim());
    if (!scheduledAt) {
      setFormError('Please enter a valid date (YYYY-MM-DD) and time (HH:MM).');
      return;
    }

    setIsSaving(true);
    const { data, error } = editingId
      ? await updateAppointment(
          editingId,
          title.trim(),
          provider.trim() || null,
          location.trim() || null,
          scheduledAt,
          status,
          notes.trim() || null
        )
      : await createAppointment(
          careRecipient.id,
          title.trim(),
          provider.trim() || null,
          location.trim() || null,
          scheduledAt
        );
    setIsSaving(false);

    if (error) {
      setFormError('Something went wrong saving that appointment. Please try again.');
      return;
    }
    if (data) {
      resetForm();
      refetch();
    }
  };

  const handleCancel = async (appointment: Appointment) => {
    setCancellingId(appointment.id);
    const { error } = await cancelAppointment(appointment.id);
    setCancellingId(null);
    if (!error) {
      if (editingId === appointment.id) resetForm();
      refetch();
    }
  };

  if (!careRecipient) return null;

  const now = new Date();
  const { upcoming, past } = groupAppointments(appointments, now);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content}>
          <ScreenHeader title="Appointments" subtitle={`For ${careRecipient.name}`} />

          {loadFailed ? <LoadError hasOlderData={!isLoading} onRetry={refetch} /> : null}

          <CareCard category="appointment" title="Upcoming">
            {!isLoading && upcoming.length === 0 ? (
              <EmptyState title="No upcoming appointments." />
            ) : null}
            {upcoming.map((appointment) => (
              <View key={appointment.id} style={styles.appointmentRow}>
                <DateTile date={new Date(appointment.scheduled_at)} />
                <View style={styles.appointmentInfo}>
                  <ThemedText type="default" style={styles.appointmentTitle}>
                    {appointment.title}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {formatDayAndTime(new Date(appointment.scheduled_at), now)}
                    {appointment.provider ? ` · ${appointment.provider}` : ''}
                    {appointment.location ? ` · ${appointment.location}` : ''}
                  </ThemedText>
                  <View style={styles.rowActions}>
                    <TextButton
                      title="Edit"
                      onPress={() => startEditing(appointment)}
                      accessibilityLabel={`Edit ${appointment.title}`}
                    />
                    <TextButton
                      title={cancellingId === appointment.id ? 'Cancelling…' : 'Cancel'}
                      destructive
                      onPress={() => handleCancel(appointment)}
                      disabled={cancellingId === appointment.id}
                      accessibilityLabel={`Cancel ${appointment.title}`}
                    />
                  </View>
                </View>
              </View>
            ))}
          </CareCard>

          <CareCard icon="timeline" title="Past and cancelled">
            {!isLoading && past.length === 0 ? (
              <EmptyState title="No past or cancelled appointments." />
            ) : null}
            {past.map((appointment) => (
              <View key={appointment.id} style={styles.appointmentRow}>
                <DateTile date={new Date(appointment.scheduled_at)} isPast />
                <View style={styles.appointmentInfo}>
                  <ThemedText type="default" style={styles.appointmentTitle}>
                    {appointment.title}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {formatDayAndTime(new Date(appointment.scheduled_at), now)}
                  </ThemedText>
                  <StatusPill
                    kind={PAST_STATUS_KIND[appointment.status as AppointmentStatus]}
                    label={describePastStatus(appointment.status as AppointmentStatus)}
                  />
                  {appointment.notes ? (
                    <ThemedText type="small">{appointment.notes}</ThemedText>
                  ) : null}
                  <TextButton
                    title="Edit"
                    onPress={() => startEditing(appointment)}
                    accessibilityLabel={`Edit ${appointment.title}`}
                  />
                </View>
              </View>
            ))}
          </CareCard>

          <CareCard icon="add" title={editingId ? 'Edit appointment' : 'Add an appointment'}>
            <TextField label="Title" value={title} onChangeText={setTitle} />
            <TextField
              label="Provider (optional)"
              value={provider}
              onChangeText={setProvider}
              placeholder="e.g. Dr. Patel"
            />
            <TextField label="Location (optional)" value={location} onChangeText={setLocation} />
            <View style={styles.dateTimeRow}>
              <View style={styles.dateTimeField}>
                <TextField
                  label="Date (YYYY-MM-DD)"
                  value={dateStr}
                  onChangeText={setDateStr}
                  keyboardType="numbers-and-punctuation"
                />
              </View>
              <View style={styles.dateTimeField}>
                <TextField
                  label="Time (HH:MM)"
                  value={timeStr}
                  onChangeText={setTimeStr}
                  keyboardType="numbers-and-punctuation"
                />
              </View>
            </View>

            {editingId ? (
              <View style={styles.statusSection}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  Status
                </ThemedText>
                <ChipRow options={STATUS_OPTIONS} activeKey={status} onSelect={setStatus} />
              </View>
            ) : null}

            <TextField
              label="Post-visit notes (optional)"
              value={notes}
              onChangeText={setNotes}
              multiline
            />

            {formError ? (
              <ThemedText type="small" themeColor="statusCritical">
                {formError}
              </ThemedText>
            ) : null}

            <PrimaryButton
              title={editingId ? 'Save Changes' : 'Add Appointment'}
              onPress={handleSave}
              isLoading={isSaving}
            />
            {editingId ? (
              <TextButton
                title="Cancel editing"
                onPress={resetForm}
                accessibilityLabel="Cancel editing"
              />
            ) : null}
          </CareCard>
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
    padding: Spacing.three,
    gap: Spacing.three,
  },
  appointmentRow: {
    flexDirection: 'row',
    gap: 12,
  },
  appointmentInfo: {
    flex: 1,
    gap: Spacing.one,
  },
  appointmentTitle: {
    fontWeight: 600,
  },
  dateTile: {
    width: 48,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTileDay: {
    fontSize: 18,
    lineHeight: 24,
  },
  dateTileMonth: {
    fontSize: 12,
    lineHeight: 16,
  },
  rowActions: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  dateTimeRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  dateTimeField: {
    flex: 1,
  },
  statusSection: {
    gap: Spacing.one,
  },
});
