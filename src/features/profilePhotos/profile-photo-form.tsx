import { launchImageLibraryAsync } from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { HouseholdCaregiver } from '@/features/households/api';
import { useHousehold } from '@/features/households/household-provider';
import { caregiverName } from '@/features/households/use-caregiver-name';

import { CaregiverAvatar } from './caregiver-avatar';
import { PhotoError, PreparedPhoto } from './photo-rules';
import { preparePhoto } from './prepare-photo';

const AVATAR_SIZE = 88;

type Message = { text: string; isError: boolean };

export function ProfilePhotoForm({ me }: { me: HouseholdCaregiver }) {
  const { saveMyPhoto, removeMyPhoto } = useHousehold();
  const [draft, setDraft] = useState<PreparedPhoto | null>(null);
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false);
  const [busy, setBusy] = useState<'preparing' | 'saving' | 'removing' | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const hasPhoto = Boolean(me.photo_path);

  // Lets go of an unsaved preview, including when leaving the screen.
  useEffect(() => () => draft?.dispose(), [draft]);

  // Some browsers never say that choosing was cancelled, so nothing waits on
  // it: the buttons stay usable, and only the latest choice counts.
  const latestPick = useRef(0);

  const handleChoose = async () => {
    const pick = ++latestPick.current;
    setMessage(null);
    try {
      // First, with nothing awaited before it, or browsers block the picker.
      const result = await launchImageLibraryAsync({
        mediaTypes: ['images'],
        // The iPhone and Android apps let you choose which part to use.
        allowsEditing: true,
        aspect: [1, 1],
        shape: 'oval',
        exif: false,
      });
      if (pick !== latestPick.current || result.canceled) return;
      setBusy('preparing');
      const prepared = await preparePhoto(result.assets[0]);
      if (pick !== latestPick.current) {
        prepared.dispose();
        return;
      }
      setIsConfirmingRemoval(false);
      setDraft(prepared);
    } catch (error) {
      if (pick !== latestPick.current) return;
      if (!(error instanceof PhotoError)) console.warn('Failed to open a photo', error);
      setMessage({
        isError: true,
        text:
          error instanceof PhotoError
            ? error.message
            : "That file couldn't be opened. Please choose a JPG, PNG, WebP or HEIC photo.",
      });
    } finally {
      if (pick === latestPick.current) setBusy(null);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    setMessage(null);
    setBusy('saving');
    const { error } = await saveMyPhoto(draft.bytes);
    setBusy(null);
    if (error) {
      console.warn('Failed to save a profile photo', error.message);
      setMessage({
        isError: true,
        text: "Your photo wasn't saved. Please check your connection and try again.",
      });
      return;
    }
    setDraft(null);
    setMessage({ isError: false, text: 'Photo saved.' });
  };

  const handleRemove = async () => {
    setMessage(null);
    setBusy('removing');
    const { error } = await removeMyPhoto();
    setBusy(null);
    if (error) {
      console.warn('Failed to remove a profile photo', error.message);
      setMessage({
        isError: true,
        text: "Your photo wasn't removed. Please check your connection and try again.",
      });
      return;
    }
    setIsConfirmingRemoval(false);
    setMessage({ isError: false, text: 'Photo removed.' });
  };

  const status = message
    ? message.text
    : busy === 'preparing'
      ? 'Getting your photo ready…'
      : busy === 'saving'
        ? 'Saving your photo…'
        : busy === 'removing'
          ? 'Removing your photo…'
          : draft
            ? 'Preview. Not saved yet.'
            : isConfirmingRemoval
              ? 'Remove your photo? Your initials will show instead.'
              : 'Only caregivers in your household can see it.';

  // The buttons keep their places and only change their words, so the keyboard
  // stays where it was. After "Remove photo", a second quick tap lands on
  // keeping it.
  const firstTitle = draft
    ? 'Save Photo'
    : isConfirmingRemoval
      ? 'Remove'
      : hasPhoto
        ? 'Change photo'
        : 'Add photo';
  const secondTitle = draft
    ? 'Cancel'
    : isConfirmingRemoval
      ? 'Keep Photo'
      : hasPhoto
        ? 'Remove photo'
        : null;

  const handleSecond = () => {
    setMessage(null);
    if (draft) setDraft(null);
    else setIsConfirmingRemoval(!isConfirmingRemoval);
  };

  return (
    <View style={styles.row}>
      {draft ? (
        <Avatar uri={draft.previewUri} name={caregiverName(me)} size={AVATAR_SIZE} isDecorative />
      ) : (
        <CaregiverAvatar caregiver={me} size={AVATAR_SIZE} />
      )}
      <View style={styles.controls}>
        <ThemedText type="smallBold" headingLevel={3}>
          Your photo
        </ThemedText>
        <ThemedText
          type="small"
          themeColor={message?.isError ? 'statusCritical' : 'textSecondary'}
          accessibilityLiveRegion="polite"
        >
          {status}
        </ThemedText>
        <View style={styles.buttons}>
          <PrimaryButton
            title={firstTitle}
            accessibilityLabel={isConfirmingRemoval ? 'Remove my photo' : firstTitle}
            variant={draft ? 'primary' : 'secondary'}
            onPress={draft ? handleSave : isConfirmingRemoval ? handleRemove : handleChoose}
            isLoading={busy !== null}
            style={styles.button}
          />
          {secondTitle ? (
            <PrimaryButton
              title={secondTitle}
              accessibilityLabel={draft ? 'Cancel this photo' : secondTitle}
              variant="secondary"
              onPress={handleSecond}
              disabled={busy !== null}
              style={styles.button}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  controls: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.one,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  button: {
    flexGrow: 1,
    flexBasis: 128,
  },
});
