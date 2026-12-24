import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChipRow } from '@/components/chip-row';
import { PrimaryButton } from '@/components/primary-button';
import { TextButton } from '@/components/text-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { UnitSelector } from '@/components/unit-selector';
import { Spacing } from '@/constants/theme';
import { Diaper, removeDiaperChange, updateDiaperChange } from '@/features/diapers/api';
import { DIAPER_TYPE_LABEL } from '@/features/diapers/logic';
import { Feed, removeFeed, updateFeed } from '@/features/feeds/api';
import {
  MedicationEvent,
  removeMedicationEvent,
  updateMedicationEvent,
} from '@/features/medications/api';
import { useTheme } from '@/hooks/use-theme';
import { combineDateAndTime, dateInputValue, timeInputValue } from '@/lib/dates/input';
import { DiaperType, FeedUnit } from '@/types';

export type EditableRecord =
  | { type: 'feed'; record: Feed }
  | { type: 'diaper'; record: Diaper }
  | { type: 'medication'; record: MedicationEvent };

const DIAPER_OPTIONS = (Object.keys(DIAPER_TYPE_LABEL) as DiaperType[]).map((key) => ({
  key,
  label: DIAPER_TYPE_LABEL[key],
}));

const DOSE_OPTIONS: { key: 'given' | 'skipped'; label: string }[] = [
  { key: 'given', label: 'Given' },
  { key: 'skipped', label: 'Skipped' },
];

const HEADING: Record<EditableRecord['type'], string> = {
  feed: 'Edit feed',
  diaper: 'Edit diaper change',
  medication: 'Edit dose',
};

const REMOVE_EXPLANATION: Record<EditableRecord['type'], string> = {
  feed: 'It will no longer show for anyone, and the next-feed time will go by the feed before it.',
  diaper: 'It will no longer show for anyone.',
  medication:
    'It will no longer show for anyone, and this dose will no longer count as recorded. Only remove it if it was logged by mistake.',
};

function recordTime({ type, record }: EditableRecord): Date {
  if (type === 'feed') return new Date(record.fed_at);
  if (type === 'diaper') return new Date(record.changed_at);
  return new Date(record.given_at);
}

export type RecordEditorProps = {
  target: EditableRecord;
  /** After a change was saved. The caller reloads what it shows. */
  onChanged: () => void;
  onCancel: () => void;
};

/** Fixes or removes one logged record. Only offer it to the person who logged it. */
export function RecordEditor({ target, onChanged, onCancel }: RecordEditorProps) {
  const theme = useTheme();
  const originalTime = recordTime(target);
  // Records are matched to scheduled doses by day, so moving one in time could
  // make a dose that was given look unrecorded and be given twice.
  const isScheduledDose = target.type === 'medication' && target.record.scheduled_for !== null;

  const [amount, setAmount] = useState(target.type === 'feed' ? String(target.record.amount) : '');
  const [unit, setUnit] = useState<FeedUnit>(
    target.type === 'feed' ? (target.record.unit as FeedUnit) : 'oz'
  );
  const [diaperType, setDiaperType] = useState<DiaperType>(
    target.type === 'diaper' ? (target.record.type as DiaperType) : 'wet'
  );
  const [doseStatus, setDoseStatus] = useState<'given' | 'skipped'>(
    target.type === 'medication' && target.record.status === 'skipped' ? 'skipped' : 'given'
  );
  const [dateStr, setDateStr] = useState(dateInputValue(originalTime));
  const [timeStr, setTimeStr] = useState(timeInputValue(originalTime));
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const run = async (action: () => Promise<{ error: unknown }>, failureMessage: string) => {
    setErrorMessage(null);
    setIsBusy(true);
    try {
      const { error } = await action();
      if (error) throw error;
      onChanged();
    } catch (error) {
      console.warn('Failed to correct a record', error);
      setErrorMessage(failureMessage);
      setIsBusy(false);
    }
  };

  const handleSave = () => {
    const isTimeUnchanged =
      dateStr.trim() === dateInputValue(originalTime) &&
      timeStr.trim() === timeInputValue(originalTime);
    // The fields only go down to the minute; keep the seconds if untouched.
    const time = isTimeUnchanged
      ? originalTime
      : combineDateAndTime(dateStr.trim(), timeStr.trim());
    if (!time) {
      setErrorMessage('Please enter a valid date (YYYY-MM-DD) and time (HH:MM).');
      return;
    }
    if (!isTimeUnchanged && time > new Date()) {
      setErrorMessage("Please enter a time that isn't in the future.");
      return;
    }

    const failure = 'Something went wrong saving that change. Please try again.';
    if (target.type === 'feed') {
      const { id, amount: oldAmount, unit: oldUnit } = target.record;
      if (!(Number(amount) > 0) || !Number.isFinite(Number(amount))) {
        setErrorMessage('Please enter an amount greater than 0.');
        return;
      }
      if (isTimeUnchanged && Number(amount) === Number(oldAmount) && unit === oldUnit) {
        onCancel();
        return;
      }
      run(() => updateFeed(id, amount.trim(), unit, time), failure);
    } else if (target.type === 'diaper') {
      const { id, type: oldType } = target.record;
      if (isTimeUnchanged && diaperType === oldType) {
        onCancel();
        return;
      }
      run(() => updateDiaperChange(id, diaperType, time), failure);
    } else {
      const { id, status: oldStatus } = target.record;
      const status = isScheduledDose ? doseStatus : 'prn_given';
      if (isTimeUnchanged && status === oldStatus) {
        onCancel();
        return;
      }
      run(() => updateMedicationEvent(id, status, time), failure);
    }
  };

  const handleRemove = () => {
    const { id } = target.record;
    const remove = {
      feed: removeFeed,
      diaper: removeDiaperChange,
      medication: removeMedicationEvent,
    }[target.type];
    run(() => remove(id), 'Something went wrong removing that entry. Please try again.');
  };

  const error = errorMessage ? (
    <ThemedText type="small" themeColor="statusCritical" accessibilityLiveRegion="polite">
      {errorMessage}
    </ThemedText>
  ) : null;

  if (isConfirmingRemoval) {
    return (
      <View style={[styles.container, { borderColor: theme.border }]}>
        <ThemedText type="smallBold" headingLevel={3}>
          Remove this entry?
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {REMOVE_EXPLANATION[target.type]}
        </ThemedText>
        {error}
        <View style={styles.actions}>
          <PrimaryButton
            title="Keep"
            variant="secondary"
            accessibilityLabel="Keep this entry"
            onPress={() => {
              setErrorMessage(null);
              setIsConfirmingRemoval(false);
            }}
            disabled={isBusy}
            style={styles.action}
          />
          <PrimaryButton
            title="Remove"
            accessibilityLabel="Remove this entry"
            onPress={handleRemove}
            isLoading={isBusy}
            style={styles.action}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { borderColor: theme.border }]}>
      <ThemedText type="smallBold" headingLevel={3}>
        {HEADING[target.type]}
      </ThemedText>

      {target.type === 'feed' ? (
        <>
          <TextField
            label="Amount"
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
          />
          <UnitSelector value={unit} onChange={setUnit} />
        </>
      ) : null}
      {target.type === 'diaper' ? (
        <ChipRow options={DIAPER_OPTIONS} activeKey={diaperType} onSelect={setDiaperType} />
      ) : null}
      {isScheduledDose ? (
        <ChipRow options={DOSE_OPTIONS} activeKey={doseStatus} onSelect={setDoseStatus} />
      ) : (
        <View style={styles.actions}>
          <View style={styles.action}>
            <TextField
              label="Date (YYYY-MM-DD)"
              value={dateStr}
              onChangeText={setDateStr}
              keyboardType="numbers-and-punctuation"
            />
          </View>
          <View style={styles.action}>
            <TextField
              label="Time (HH:MM)"
              value={timeStr}
              onChangeText={setTimeStr}
              keyboardType="numbers-and-punctuation"
            />
          </View>
        </View>
      )}

      {error}
      <PrimaryButton title="Save Changes" onPress={handleSave} isLoading={isBusy} />
      <View style={styles.links}>
        <TextButton
          title="Cancel"
          accessibilityLabel="Cancel editing entry"
          onPress={onCancel}
          disabled={isBusy}
        />
        <TextButton
          title="Remove entry"
          destructive
          onPress={() => {
            setErrorMessage(null);
            setIsConfirmingRemoval(true);
          }}
          disabled={isBusy}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingVertical: Spacing.three,
    gap: 12,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  // Wide enough for a full date; the pair stacks when both can't fit.
  action: {
    flexGrow: 1,
    flexBasis: 132,
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
