import { useSession } from '@/features/auth/session-provider';

import { HouseholdCaregiver } from './api';
import { useHousehold } from './household-provider';

// Accounts have no display name, only an email, so the part before the @ is
// the shortest thing that identifies someone. The full address is used when
// two caregivers would otherwise look the same.
export function describeCaregiver(
  userId: string,
  currentUserId: string | null,
  caregivers: HouseholdCaregiver[]
): string | null {
  if (userId === currentUserId) return 'you';
  if (caregivers.length === 0) return null;

  const caregiver = caregivers.find((candidate) => candidate.user_id === userId);
  // Someone who has left, or joined since the list was loaded.
  if (!caregiver) return 'another caregiver';

  const shortName = caregiver.email.split('@')[0];
  const isAmbiguous = caregivers.some(
    (other) => other.user_id !== userId && other.email.split('@')[0] === shortName
  );
  return isAmbiguous ? caregiver.email : shortName;
}

/** Returns a function giving " by you" / " by sam", or "" when unknown. */
export function useRecordedBy(): (userId: string) => string {
  const { session } = useSession();
  const { caregivers } = useHousehold();
  const currentUserId = session?.user?.id ?? null;

  return (userId) => {
    const name = describeCaregiver(userId, currentUserId, caregivers);
    return name ? ` by ${name}` : '';
  };
}
