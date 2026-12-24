import { useSession } from '@/features/auth/session-provider';

import { HouseholdCaregiver } from './api';
import { useHousehold } from './household-provider';

// Until someone adds their name, the part of their email before the @ is the
// shortest thing that identifies them.
export function caregiverName(caregiver: HouseholdCaregiver): string {
  return caregiver.display_name || caregiver.email.split('@')[0];
}

// The email address is added when two caregivers would otherwise look the same.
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

  const name = caregiverName(caregiver);
  const isAmbiguous = caregivers.some(
    (other) => other.user_id !== userId && caregiverName(other).toLowerCase() === name.toLowerCase()
  );
  return isAmbiguous ? `${name} (${caregiver.email})` : name;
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
