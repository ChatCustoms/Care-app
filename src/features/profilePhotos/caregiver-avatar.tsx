import { Avatar } from '@/components/avatar';
import { HouseholdCaregiver } from '@/features/households/api';
import { caregiverName } from '@/features/households/use-caregiver-name';

import { usePhotoUrls } from './photo-urls-provider';

/** A caregiver's photo, or their initials. Decorative: always shown by their name. */
export function CaregiverAvatar({
  caregiver,
  size,
}: {
  caregiver: HouseholdCaregiver;
  size: number;
}) {
  const { urls, reportFailure } = usePhotoUrls();
  const uri = caregiver.photo_path ? urls.get(caregiver.photo_path) : undefined;

  return (
    <Avatar
      uri={uri}
      name={caregiverName(caregiver)}
      size={size}
      onError={reportFailure}
      isDecorative
    />
  );
}
