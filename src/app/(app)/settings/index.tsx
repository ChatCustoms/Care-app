import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardColumns } from '@/components/card-columns';
import { CareCard } from '@/components/care-card';
import { PrimaryButton } from '@/components/primary-button';
import { ScreenHeader } from '@/components/screen-header';
import { TextButton, TextLink } from '@/components/text-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { UnitSelector } from '@/components/unit-selector';
import { WebAppNotice } from '@/components/web-app-notice';
import { MAX_FEED_INTERVAL_MINUTES, MIN_FEED_INTERVAL_MINUTES } from '@/constants/feeding';
import { useSession } from '@/features/auth/session-provider';
import {
  createFeedPreset,
  deleteFeedPreset,
  FeedPreset,
  fetchFeedPresets,
} from '@/features/feeds/api';
import { useHousehold } from '@/features/households/household-provider';
import { NameForm } from '@/features/households/name-form';
import { caregiverName } from '@/features/households/use-caregiver-name';
import { PHOTO_FORM_AVATAR_SIZE, PhotoForm } from '@/features/profilePhotos/photo-form';
import { CaregiverAvatar, CareRecipientAvatar } from '@/features/profilePhotos/private-avatar';
import { AppearanceCard } from '@/features/theme/appearance-card';
import { useLayout } from '@/hooks/use-layout';
import { FeedUnit } from '@/types';

export default function SettingsScreen() {
  const { columns, page } = useLayout();
  const { session, signOut } = useSession();
  const {
    household,
    careRecipient,
    updateFeedInterval,
    caregivers,
    refreshCaregivers,
    inviteCaregiver,
    renameCareRecipient,
    saveMyName,
    saveMyPhoto,
    removeMyPhoto,
    saveCareRecipientPhoto,
    removeCareRecipientPhoto,
  } = useHousehold();
  const me = caregivers.find((caregiver) => caregiver.user_id === session?.user?.id);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState(false);

  const [intervalInput, setIntervalInput] = useState(
    careRecipient ? String(careRecipient.feed_interval_minutes) : ''
  );
  const [isSavingInterval, setIsSavingInterval] = useState(false);
  const [intervalError, setIntervalError] = useState<string | null>(null);

  const [presets, setPresets] = useState<FeedPreset[]>([]);
  const [newAmount, setNewAmount] = useState('');
  const [newUnit, setNewUnit] = useState<FeedUnit>('oz');
  const [isAddingPreset, setIsAddingPreset] = useState(false);
  const [presetError, setPresetError] = useState<string | null>(null);
  const [deletingPresetId, setDeletingPresetId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!careRecipient) return;
      setIntervalInput(String(careRecipient.feed_interval_minutes));
      fetchFeedPresets(careRecipient.id).then(setPresets);
      refreshCaregivers();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [careRecipient])
  );

  const handleSignOut = async () => {
    setIsSigningOut(true);
    await signOut();
  };

  const handleInvite = async () => {
    setInviteError(null);
    setInviteSuccess(false);
    if (inviteEmail.trim().length === 0) {
      setInviteError('Please enter an email address.');
      return;
    }
    setIsInviting(true);
    const { error } = await inviteCaregiver(inviteEmail.trim());
    setIsInviting(false);
    if (error) {
      setInviteError(error.message);
      return;
    }
    setInviteEmail('');
    setInviteSuccess(true);
  };

  const handleSaveInterval = async () => {
    setIntervalError(null);
    const minutes = Number(intervalInput);
    if (
      !Number.isInteger(minutes) ||
      minutes < MIN_FEED_INTERVAL_MINUTES ||
      minutes > MAX_FEED_INTERVAL_MINUTES
    ) {
      setIntervalError(
        `Please enter a whole number of minutes between ${MIN_FEED_INTERVAL_MINUTES} and ${MAX_FEED_INTERVAL_MINUTES}.`
      );
      return;
    }
    setIsSavingInterval(true);
    const { error } = await updateFeedInterval(minutes);
    setIsSavingInterval(false);
    if (error) {
      setIntervalError(error.message);
    }
  };

  const handleAddPreset = async () => {
    if (!careRecipient) return;
    setPresetError(null);
    if (newAmount.trim().length === 0 || Number(newAmount) <= 0) {
      setPresetError('Please enter an amount greater than 0.');
      return;
    }
    setIsAddingPreset(true);
    const { data, error } = await createFeedPreset(careRecipient.id, newAmount.trim(), newUnit);
    setIsAddingPreset(false);
    if (error) {
      setPresetError('Something went wrong adding that preset. Please try again.');
      return;
    }
    if (data) {
      setPresets((current) => [...current, data]);
      setNewAmount('');
    }
  };

  const handleDeletePreset = async (preset: FeedPreset) => {
    setDeletingPresetId(preset.id);
    const { error } = await deleteFeedPreset(preset.id);
    setDeletingPresetId(null);
    if (!error) {
      setPresets((current) => current.filter((p) => p.id !== preset.id));
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={page}>
          <ScreenHeader title="Settings" />

          <CardColumns
            columns={columns === 1 ? 1 : 2}
            first={
              <>
                <AppearanceCard />

                {household ? (
                  <CareCard icon="today" title="Household">
                    <ThemedText type="default">{household.name}</ThemedText>
                    {careRecipient?.date_of_birth ? (
                      <ThemedText type="small" themeColor="textSecondary">
                        {careRecipient.name} was born {careRecipient.date_of_birth}
                      </ThemedText>
                    ) : null}
                    {/* undefined, rather than null, means the database isn't set up for
                        photos yet. The same goes for "Your photo" below. */}
                    {careRecipient && careRecipient.photo_path !== undefined ? (
                      <PhotoForm
                        title={`Photo of ${careRecipient.name}`}
                        name={careRecipient.name}
                        hasPhoto={Boolean(careRecipient.photo_path)}
                        currentPhoto={
                          <CareRecipientAvatar
                            careRecipient={careRecipient}
                            size={PHOTO_FORM_AVATAR_SIZE}
                            isDecorative
                          />
                        }
                        hint="Shown on Today. Any caregiver in your household can see and change it."
                        onSave={saveCareRecipientPhoto}
                        onRemove={removeCareRecipientPhoto}
                      />
                    ) : null}
                    {careRecipient ? (
                      <NameForm
                        label="Name of the person you care for"
                        value={careRecipient.name}
                        hint="Changes for everyone in your household."
                        buttonTitle="Save Name"
                        maxLength={60}
                        isRequired
                        onSave={renameCareRecipient}
                      />
                    ) : null}
                  </CareCard>
                ) : null}

                {household ? (
                  <CareCard icon="group" title="Caregivers">
                    {caregivers.map((caregiver) => (
                      <View key={caregiver.user_id} style={styles.caregiverRow}>
                        <CaregiverAvatar caregiver={caregiver} size={44} />
                        <View style={styles.caregiverText}>
                          <ThemedText type="default" style={styles.caregiverName}>
                            {caregiverName(caregiver)}
                            {caregiver.user_id === session?.user?.id ? ' (you)' : ''}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {caregiver.email} · {caregiver.role}
                          </ThemedText>
                        </View>
                      </View>
                    ))}

                    {me && me.photo_path !== undefined ? (
                      <PhotoForm
                        title="Your photo"
                        name={caregiverName(me)}
                        hasPhoto={Boolean(me.photo_path)}
                        currentPhoto={
                          <CaregiverAvatar caregiver={me} size={PHOTO_FORM_AVATAR_SIZE} />
                        }
                        hint="Only caregivers in your household can see it."
                        onSave={saveMyPhoto}
                        onRemove={removeMyPhoto}
                      />
                    ) : null}

                    <NameForm
                      label="Your name"
                      value={me?.display_name ?? ''}
                      hint="Shown to your household next to what you log, instead of your email."
                      buttonTitle="Save Your Name"
                      maxLength={40}
                      isRequired={false}
                      onSave={saveMyName}
                    />

                    <View style={styles.addPresetForm}>
                      <TextField
                        label="Invite a caregiver by email"
                        value={inviteEmail}
                        onChangeText={setInviteEmail}
                        autoCapitalize="none"
                        keyboardType="email-address"
                      />
                      {inviteError ? (
                        <ThemedText type="small" themeColor="statusCritical">
                          {inviteError}
                        </ThemedText>
                      ) : null}
                      {inviteSuccess ? (
                        <ThemedText type="small" themeColor="textSecondary">
                          Invite sent.
                        </ThemedText>
                      ) : null}
                      <PrimaryButton
                        title="Send Invite"
                        variant="secondary"
                        onPress={handleInvite}
                        isLoading={isInviting}
                      />
                    </View>
                  </CareCard>
                ) : null}
              </>
            }
            second={
              <>
                {careRecipient ? (
                  <CareCard category="feed" title="Feed interval">
                    <TextField
                      label="Minutes between feeds"
                      value={intervalInput}
                      onChangeText={setIntervalInput}
                      keyboardType="number-pad"
                    />
                    {intervalError ? (
                      <ThemedText type="small" themeColor="statusCritical">
                        {intervalError}
                      </ThemedText>
                    ) : null}
                    <PrimaryButton
                      title="Save Interval"
                      variant="secondary"
                      onPress={handleSaveInterval}
                      isLoading={isSavingInterval}
                    />
                  </CareCard>
                ) : null}

                {careRecipient ? (
                  <CareCard category="feed" title="Quick-log presets">
                    {presets.map((preset) => (
                      <View key={preset.id} style={styles.presetRow}>
                        <ThemedText type="default">
                          {preset.amount} {preset.unit}
                        </ThemedText>
                        <TextButton
                          title={deletingPresetId === preset.id ? 'Removing…' : 'Remove'}
                          destructive
                          onPress={() => handleDeletePreset(preset)}
                          disabled={deletingPresetId === preset.id}
                          accessibilityLabel={`Remove ${preset.amount} ${preset.unit} preset`}
                        />
                      </View>
                    ))}

                    <View style={styles.addPresetForm}>
                      <TextField
                        label="Amount"
                        value={newAmount}
                        onChangeText={setNewAmount}
                        keyboardType="decimal-pad"
                      />
                      <UnitSelector value={newUnit} onChange={setNewUnit} />
                      {presetError ? (
                        <ThemedText type="small" themeColor="statusCritical">
                          {presetError}
                        </ThemedText>
                      ) : null}
                      <PrimaryButton
                        title="Add Preset"
                        variant="secondary"
                        onPress={handleAddPreset}
                        isLoading={isAddingPreset}
                      />
                    </View>
                  </CareCard>
                ) : null}

                {careRecipient ? (
                  <CareCard category="medication" title="Medications">
                    <TextLink href="/settings/medications" title="Manage medications" />
                  </CareCard>
                ) : null}

                <WebAppNotice />

                <PrimaryButton
                  title="Sign Out"
                  variant="secondary"
                  onPress={handleSignOut}
                  isLoading={isSigningOut}
                />
              </>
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
  caregiverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  caregiverText: {
    flex: 1,
    minWidth: 0,
  },
  caregiverName: {
    fontWeight: 600,
  },
  presetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  addPresetForm: {
    gap: 12,
  },
});
