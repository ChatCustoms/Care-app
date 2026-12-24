import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import {
  CareRecipient,
  createCareRecipient,
  fetchCareRecipient,
  renameCareRecipient,
  updateFeedIntervalMinutes,
} from '@/features/careRecipients/api';
import { useSession } from '@/features/auth/session-provider';
import {
  caregiverPhoto,
  careRecipientPhoto,
  removePhoto,
  savePhoto,
} from '@/features/profilePhotos/api';

import {
  acceptHouseholdInviteRpc,
  createHouseholdInvite,
  createHouseholdRpc,
  fetchHouseholdCaregivers,
  fetchHouseholdForUser,
  fetchPendingInviteForEmail,
  Household,
  HouseholdCaregiver,
  setMyDisplayName,
} from './api';

// Second, explicit exception to features/'s "no JSX" convention — see
// features/auth/session-provider.tsx for the first. Same shape: a Context
// wrapper around otherwise-pure state and data-fetching logic.

type MutationResult = { error: Error | null };

type HouseholdContextValue = {
  household: Household | null;
  careRecipient: CareRecipient | null;
  isLoading: boolean;
  /** True when the household couldn't be fetched (offline, server unreachable). */
  loadFailed: boolean;
  retryLoad: () => void;
  createHousehold: (name: string, yourName: string) => Promise<MutationResult>;
  createCareRecipient: (name: string, dateOfBirth: string | null) => Promise<MutationResult>;
  updateFeedInterval: (minutes: number) => Promise<MutationResult>;
  renameCareRecipient: (name: string) => Promise<MutationResult>;
  /** The signed-in caregiver's own name. Blank clears it. */
  saveMyName: (name: string) => Promise<MutationResult>;
  /** The signed-in caregiver's own photo, already made small. */
  saveMyPhoto: (bytes: ArrayBuffer) => Promise<MutationResult>;
  removeMyPhoto: () => Promise<MutationResult>;
  saveCareRecipientPhoto: (bytes: ArrayBuffer) => Promise<MutationResult>;
  removeCareRecipientPhoto: () => Promise<MutationResult>;
  caregivers: HouseholdCaregiver[];
  isLoadingCaregivers: boolean;
  refreshCaregivers: () => Promise<void>;
  inviteCaregiver: (email: string) => Promise<MutationResult>;
};

const NO_CAREGIVERS: HouseholdCaregiver[] = [];

const HouseholdContext = createContext<HouseholdContextValue | undefined>(undefined);

// household_invites unique-violation and duplicate-caregiver-trigger errors
// translated to calm, specific copy — matches the tone established by
// features/auth/auth-error-messages.ts for auth errors.
function toCalmInviteMessage(error: { code?: string; message: string }): string {
  if (error.code === '23505') return 'This person has already been invited.';
  if (error.message.includes('already a caregiver')) {
    return 'This person is already a caregiver in this household.';
  }
  if (error.message.includes('row-level security')) {
    return "You can't invite yourself.";
  }
  console.warn('Unmapped invite error:', error.message);
  return 'Something went wrong sending that invite. Please try again.';
}

export function HouseholdProvider({ children }: { children: React.ReactNode }) {
  const { session } = useSession();
  const userId = session?.user?.id ?? null;
  const userEmail = session?.user?.email ?? null;

  const [household, setHousehold] = useState<Household | null>(null);
  const [careRecipient, setCareRecipient] = useState<CareRecipient | null>(null);
  // Which user the state below was loaded for (undefined = nothing loaded yet).
  // isLoading is derived from it rather than stored, so there is no render
  // between "session arrived" and "household fetch started" that looks like a
  // signed-in user without a household. That gap briefly mounted onboarding,
  // which on web also replaced the URL and broke reloading a deep link.
  const [loadedUserId, setLoadedUserId] = useState<string | null | undefined>(undefined);
  const isLoading = loadedUserId !== userId;
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isLoadingCaregivers, setIsLoadingCaregivers] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!userId) {
        if (!cancelled) {
          setHousehold(null);
          setCareRecipient(null);
          setLoadFailed(false);
          setLoadedUserId(null);
        }
        return;
      }

      setLoadedUserId(undefined);
      setLoadFailed(false);

      let fetchedHousehold = await fetchHouseholdForUser(userId);
      if (cancelled) return;

      // No existing membership — check for a pending invite before falling
      // through to onboarding's "create a new household" flow. A broken or
      // stale invite (expired, already accepted, a race) must never block
      // a new user's ability to create their own household, so this whole
      // block fails open on any error.
      if (!fetchedHousehold && userEmail) {
        try {
          const invite = await fetchPendingInviteForEmail(userEmail);
          if (invite) {
            const { data: membership, error } = await acceptHouseholdInviteRpc(invite.id);
            if (error) throw error;
            if (membership) {
              fetchedHousehold = await fetchHouseholdForUser(userId);
            }
          }
        } catch (error) {
          console.warn('Failed to auto-accept pending household invite', error);
        }
        if (cancelled) return;
      }

      setHousehold(fetchedHousehold);

      if (fetchedHousehold) {
        const fetchedRecipient = await fetchCareRecipient(fetchedHousehold.id);
        if (cancelled) return;
        setCareRecipient(fetchedRecipient);
      } else {
        setCareRecipient(null);
      }

      setLoadedUserId(userId);
    })().catch((error) => {
      // Must not fall through to onboarding: "couldn't load" is not "has no
      // household", and offering to create a second one would be wrong.
      console.warn('Failed to load household', error);
      if (cancelled) return;
      setLoadFailed(true);
      setLoadedUserId(userId);
    });

    return () => {
      cancelled = true;
    };
  }, [userId, userEmail, loadAttempt]);

  // Loaded with the household, not only when Settings opens, because Today and
  // Timeline use it to show who recorded each event.
  const householdId = household?.id ?? null;
  // Kept with the household they belong to, so that after signing out, or in
  // as someone else, one household's people can never show in another.
  const [loadedCaregivers, setLoadedCaregivers] = useState<{
    householdId: string;
    list: HouseholdCaregiver[];
  } | null>(null);
  const caregivers =
    loadedCaregivers && loadedCaregivers.householdId === householdId
      ? loadedCaregivers.list
      : NO_CAREGIVERS;
  useEffect(() => {
    if (!householdId) return;
    let cancelled = false;
    fetchHouseholdCaregivers(householdId)
      .then((fetched) => {
        if (!cancelled) setLoadedCaregivers({ householdId, list: fetched });
      })
      .catch((error) => console.warn('Failed to load caregivers', error));
    return () => {
      cancelled = true;
    };
  }, [householdId]);

  // Names and the feed interval can be changed on another device. Kept as the
  // same object when nothing changed, because screens reload when it changes.
  useEffect(() => {
    if (!householdId) return;
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') return;
      Promise.all([fetchCareRecipient(householdId), fetchHouseholdCaregivers(householdId)])
        .then(([recipient, fetchedCaregivers]) => {
          if (recipient) {
            setCareRecipient((current) =>
              JSON.stringify(current) === JSON.stringify(recipient) ? current : recipient
            );
          }
          setLoadedCaregivers({ householdId, list: fetchedCaregivers });
        })
        .catch((error) => console.warn('Failed to refresh household', error));
    });
    return () => subscription.remove();
  }, [householdId]);

  const value = useMemo<HouseholdContextValue>(() => {
    // Shows a saved change straight away, without loading the list again.
    const updateMe = (changes: Partial<HouseholdCaregiver>) =>
      setLoadedCaregivers(
        (current) =>
          current && {
            ...current,
            list: current.list.map((caregiver) =>
              caregiver.user_id === userId ? { ...caregiver, ...changes } : caregiver
            ),
          }
      );

    return {
      household,
      careRecipient,
      isLoading,
      loadFailed,
      retryLoad: () => setLoadAttempt((attempt) => attempt + 1),
      createHousehold: async (name, yourName) => {
        const { data, error } = await createHouseholdRpc(name);
        if (data && yourName) {
          // Not worth stopping setup for: it can be added in Settings.
          const { error: nameError } = await setMyDisplayName(data.id, yourName);
          if (nameError) console.warn('Failed to save caregiver name', nameError);
        }
        if (data) setHousehold(data);
        return { error };
      },
      createCareRecipient: async (name, dateOfBirth) => {
        if (!household) return { error: new Error('No household to add a care recipient to') };
        const { data, error } = await createCareRecipient(household.id, name, dateOfBirth);
        if (data) setCareRecipient(data);
        return { error };
      },
      updateFeedInterval: async (minutes) => {
        if (!careRecipient) return { error: new Error('No care recipient to update') };
        const { data, error } = await updateFeedIntervalMinutes(careRecipient.id, minutes);
        if (data) setCareRecipient(data);
        return { error };
      },
      renameCareRecipient: async (name) => {
        if (!careRecipient) return { error: new Error('No care recipient to rename') };
        const { data, error } = await renameCareRecipient(careRecipient.id, name);
        if (data) setCareRecipient(data);
        return { error };
      },
      saveMyName: async (name) => {
        if (!household) return { error: new Error('No household to save a name in') };
        const { error } = await setMyDisplayName(household.id, name);
        if (error) return { error };
        updateMe({ display_name: name || null });
        return { error: null };
      },
      saveMyPhoto: async (bytes) => {
        if (!household || !userId) return { error: new Error('No household to save a photo in') };
        const { path, error } = await savePhoto(caregiverPhoto(household.id, userId), bytes);
        if (error) return { error };
        updateMe({ photo_path: path });
        return { error: null };
      },
      removeMyPhoto: async () => {
        if (!household || !userId) return { error: new Error('No household to remove from') };
        const { error } = await removePhoto(caregiverPhoto(household.id, userId));
        if (error) return { error };
        updateMe({ photo_path: null });
        return { error: null };
      },
      saveCareRecipientPhoto: async (bytes) => {
        if (!careRecipient) return { error: new Error('No care recipient to save a photo for') };
        const { path, error } = await savePhoto(careRecipientPhoto(careRecipient.id), bytes);
        if (error) return { error };
        setCareRecipient((current) => current && { ...current, photo_path: path });
        return { error: null };
      },
      removeCareRecipientPhoto: async () => {
        if (!careRecipient) return { error: new Error('No care recipient to remove from') };
        const { error } = await removePhoto(careRecipientPhoto(careRecipient.id));
        if (error) return { error };
        setCareRecipient((current) => current && { ...current, photo_path: null });
        return { error: null };
      },
      caregivers,
      isLoadingCaregivers,
      refreshCaregivers: async () => {
        if (!household) return;
        setIsLoadingCaregivers(true);
        const fetched = await fetchHouseholdCaregivers(household.id);
        setLoadedCaregivers({ householdId: household.id, list: fetched });
        setIsLoadingCaregivers(false);
      },
      inviteCaregiver: async (email) => {
        if (!household) return { error: new Error('No household to invite a caregiver to') };
        const { error } = await createHouseholdInvite(household.id, email);
        if (error) return { error: new Error(toCalmInviteMessage(error)) };
        return { error: null };
      },
    };
  }, [household, careRecipient, isLoading, loadFailed, caregivers, isLoadingCaregivers, userId]);

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>;
}

export function useHousehold(): HouseholdContextValue {
  const context = useContext(HouseholdContext);
  if (!context) {
    throw new Error('useHousehold must be used within a HouseholdProvider');
  }
  return context;
}
