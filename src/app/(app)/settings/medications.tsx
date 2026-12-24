import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardColumns } from '@/components/card-columns';
import { CareCard } from '@/components/care-card';
import { EmptyState } from '@/components/empty-state';
import { PrimaryButton } from '@/components/primary-button';
import { ScreenHeader } from '@/components/screen-header';
import { TextButton, TextLink } from '@/components/text-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { ToggleRow } from '@/components/toggle-row';
import { Spacing } from '@/constants/theme';
import {
  createMedication,
  deactivateMedication,
  fetchActiveMedications,
  Medication,
  updateMedication,
} from '@/features/medications/api';
import { useHousehold } from '@/features/households/household-provider';
import { useLayout } from '@/hooks/use-layout';

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export default function MedicationsScreen() {
  const { columns, page } = useLayout();
  const { careRecipient } = useHousehold();
  const [medications, setMedications] = useState<Medication[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [instructions, setInstructions] = useState('');
  const [isPrn, setIsPrn] = useState(false);
  const [scheduleTimes, setScheduleTimes] = useState<string[]>(['']);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const refetch = useCallback(() => {
    if (!careRecipient) return;
    fetchActiveMedications(careRecipient.id).then((fetched) => {
      setMedications(fetched);
      setIsLoaded(true);
    });
  }, [careRecipient]);

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDosage('');
    setInstructions('');
    setIsPrn(false);
    setScheduleTimes(['']);
    setFormError(null);
  };

  const startEditing = (medication: Medication) => {
    setEditingId(medication.id);
    setName(medication.name);
    setDosage(medication.dosage);
    setInstructions(medication.instructions ?? '');
    setIsPrn(medication.is_prn);
    setScheduleTimes(
      medication.schedule_times.length > 0
        ? medication.schedule_times.map((t) => t.slice(0, 5))
        : ['']
    );
    setFormError(null);
    // Side by side, the form is at the top and may be out of view.
    if (columns > 1) scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handleSave = async () => {
    if (!careRecipient) return;
    setFormError(null);

    if (name.trim().length === 0) {
      setFormError('Please enter a medication name.');
      return;
    }
    if (dosage.trim().length === 0) {
      setFormError('Please enter a dosage.');
      return;
    }

    const trimmedTimes = scheduleTimes.map((t) => t.trim()).filter((t) => t.length > 0);
    if (isPrn && trimmedTimes.length > 0) {
      setFormError(
        'As-needed medications should not have scheduled times — remove them or turn off As-needed.'
      );
      return;
    }
    if (!isPrn) {
      if (trimmedTimes.length === 0) {
        setFormError('Please add at least one scheduled time, or mark this as As-needed.');
        return;
      }
      if (!trimmedTimes.every((t) => TIME_PATTERN.test(t))) {
        setFormError('Please enter times as HH:MM in 24-hour format (e.g. 08:00).');
        return;
      }
    }

    setIsSaving(true);
    const { data, error } = editingId
      ? await updateMedication(
          editingId,
          name.trim(),
          dosage.trim(),
          instructions.trim() || null,
          isPrn,
          trimmedTimes
        )
      : await createMedication(
          careRecipient.id,
          name.trim(),
          dosage.trim(),
          instructions.trim() || null,
          isPrn,
          trimmedTimes
        );
    setIsSaving(false);

    if (error) {
      setFormError('Something went wrong saving that medication. Please try again.');
      return;
    }
    if (data) {
      resetForm();
      refetch();
    }
  };

  const handleRemove = async (medication: Medication) => {
    setRemovingId(medication.id);
    const { error } = await deactivateMedication(medication.id);
    setRemovingId(null);
    if (!error) {
      setMedications((current) => current.filter((m) => m.id !== medication.id));
      if (editingId === medication.id) resetForm();
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView ref={scrollRef} contentContainerStyle={page}>
          <TextLink href="/settings" title="← Back to Settings" />

          <ScreenHeader title="Medications" />

          <CardColumns
            columns={columns === 1 ? 1 : 2}
            first={
              medications.length > 0 ? (
                <CareCard category="medication" title="Tracked now">
                  {medications.map((medication) => (
                    <View key={medication.id} style={styles.medicationRow}>
                      <View style={styles.medicationInfo}>
                        <ThemedText type="default" style={styles.medicationName}>
                          {medication.name} · {medication.dosage}
                        </ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {medication.is_prn
                            ? 'As needed'
                            : medication.schedule_times.map((t) => t.slice(0, 5)).join(', ')}
                        </ThemedText>
                      </View>
                      <View style={styles.rowActions}>
                        <TextButton
                          title="Edit"
                          onPress={() => startEditing(medication)}
                          accessibilityLabel={`Edit ${medication.name}`}
                        />
                        <TextButton
                          title={removingId === medication.id ? 'Removing…' : 'Remove'}
                          destructive
                          onPress={() => handleRemove(medication)}
                          disabled={removingId === medication.id}
                          accessibilityLabel={`Remove ${medication.name}`}
                        />
                      </View>
                    </View>
                  ))}
                </CareCard>
              ) : columns > 1 && isLoaded ? (
                <EmptyState title="No medications tracked yet." />
              ) : null
            }
            second={
              <CareCard icon="add" title={editingId ? 'Edit medication' : 'Add a medication'}>
                <TextField label="Name" value={name} onChangeText={setName} />
                <TextField
                  label="Dosage"
                  value={dosage}
                  onChangeText={setDosage}
                  placeholder="e.g. 5mg"
                />
                <TextField
                  label="Instructions (optional)"
                  value={instructions}
                  onChangeText={setInstructions}
                />

                <ToggleRow label="As needed (no schedule)" value={isPrn} onValueChange={setIsPrn} />

                {!isPrn ? (
                  <View style={styles.timesSection}>
                    <ThemedText type="smallBold" themeColor="textSecondary">
                      Scheduled times
                    </ThemedText>
                    {scheduleTimes.map((time, index) => (
                      <View key={index} style={styles.timeRow}>
                        <View style={styles.timeField}>
                          <TextField
                            label={`Time ${index + 1} (HH:MM)`}
                            value={time}
                            onChangeText={(value) =>
                              setScheduleTimes((current) =>
                                current.map((t, i) => (i === index ? value : t))
                              )
                            }
                            keyboardType="numbers-and-punctuation"
                          />
                        </View>
                        <View>
                          <TextButton
                            title="Remove"
                            destructive
                            onPress={() =>
                              setScheduleTimes((current) => current.filter((_, i) => i !== index))
                            }
                            accessibilityLabel={`Remove time ${index + 1}`}
                          />
                        </View>
                      </View>
                    ))}
                    <TextButton
                      title="+ Add another time"
                      onPress={() => setScheduleTimes((current) => [...current, ''])}
                      accessibilityLabel="Add another time"
                    />
                  </View>
                ) : null}

                {formError ? (
                  <ThemedText type="small" themeColor="statusCritical">
                    {formError}
                  </ThemedText>
                ) : null}

                <PrimaryButton
                  title={editingId ? 'Save Changes' : 'Add Medication'}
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
            }
          />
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
  medicationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  medicationInfo: {
    flex: 1,
    gap: Spacing.half,
  },
  rowActions: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  medicationName: {
    fontWeight: 600,
  },
  timesSection: {
    gap: Spacing.two,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  timeField: {
    flex: 1,
  },
});
