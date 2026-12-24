import { launchImageLibraryAsync } from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { PhotoError, PreparedPhoto } from './photo-rules';
import { preparePhoto } from './prepare-photo';

export const PHOTO_FORM_AVATAR_SIZE = 88;

type Message = { text: string; isError: boolean };

type SaveResult = Promise<{ error: Error | null }>;

export type PhotoFormProps = {
  title: string;
  /** Whose photo it is, for the initials behind a preview. */
  name: string;
  hasPhoto: boolean;
  /** The saved photo, at PHOTO_FORM_AVATAR_SIZE. */
  currentPhoto: React.ReactNode;
  hint: string;
  onSave: (bytes: ArrayBuffer) => SaveResult;
  onRemove: () => SaveResult;
};

export function PhotoForm({
  title,
  name,
  hasPhoto,
  currentPhoto,
  hint,
  onSave,
  onRemove,
}: PhotoFormProps) {
  const [draft, setDraft] = useState<PreparedPhoto | null>(null);
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false);
  const [busy, setBusy] = useState<'preparing' | 'saving' | 'removing' | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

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
    const { error } = await onSave(draft.bytes);
    setBusy(null);
    if (error) {
      console.warn('Failed to save a photo', error.message);
      setMessage({
        isError: true,
        text: "The photo wasn't saved. Please check your connection and try again.",
      });
      return;
    }
    setDraft(null);
    setMessage({ isError: false, text: 'Photo saved.' });
  };

  const handleRemove = async () => {
    setMessage(null);
    setBusy('removing');
    const { error } = await onRemove();
    setBusy(null);
    if (error) {
      console.warn('Failed to remove a photo', error.message);
      setMessage({
        isError: true,
        text: "The photo wasn't removed. Please check your connection and try again.",
      });
      return;
    }
    setIsConfirmingRemoval(false);
    setMessage({ isError: false, text: 'Photo removed.' });
  };

  const status = message
    ? message.text
    : busy === 'preparing'
      ? 'Getting the photo ready…'
      : busy === 'saving'
        ? 'Saving the photo…'
        : busy === 'removing'
          ? 'Removing the photo…'
          : draft
            ? 'Preview. Not saved yet.'
            : isConfirmingRemoval
              ? 'Remove this photo? Initials will show instead.'
              : hint;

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
        <Avatar uri={draft.previewUri} name={name} size={PHOTO_FORM_AVATAR_SIZE} isDecorative />
      ) : (
        currentPhoto
      )}
      <View style={styles.controls}>
        <ThemedText type="smallBold" headingLevel={3}>
          {title}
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
            accessibilityLabel={`${isConfirmingRemoval ? 'Yes, remove' : firstTitle}: ${title}`}
            variant={draft ? 'primary' : 'secondary'}
            onPress={draft ? handleSave : isConfirmingRemoval ? handleRemove : handleChoose}
            isLoading={busy !== null}
            style={styles.button}
          />
          {secondTitle ? (
            <PrimaryButton
              title={secondTitle}
              accessibilityLabel={`${secondTitle}: ${title}`}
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
