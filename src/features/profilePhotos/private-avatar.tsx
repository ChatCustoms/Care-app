import { Avatar, AvatarProps } from '@/components/avatar';
import { CareRecipient } from '@/features/careRecipients/api';
import { HouseholdCaregiver } from '@/features/households/api';
import { caregiverName } from '@/features/households/use-caregiver-name';

import { photoKey, PhotoBucket } from './api';
import { usePhotoUrls } from './photo-urls-provider';

function PrivateAvatar({
  bucket,
  path,
  ...rest
}: { bucket: PhotoBucket; path: string | null | undefined } & Omit<
  AvatarProps,
  'uri' | 'onError'
>) {
  const { urls, reportFailure } = usePhotoUrls();
  const uri = path ? urls.get(photoKey(bucket, path)) : undefined;
  return <Avatar {...rest} uri={uri} onError={reportFailure} />;
}

/** A caregiver's photo, or their initials. Decorative: always shown by their name. */
export function CaregiverAvatar({
  caregiver,
  size,
}: {
  caregiver: HouseholdCaregiver;
  size: number;
}) {
  return (
    <PrivateAvatar
      bucket="profile-photos"
      path={caregiver.photo_path}
      name={caregiverName(caregiver)}
      size={size}
      isDecorative
    />
  );
}

/** The photo of the person being cared for, or their initials. */
export function CareRecipientAvatar({
  careRecipient,
  size,
  isDecorative,
}: {
  careRecipient: CareRecipient;
  size: number;
  isDecorative?: boolean;
}) {
  return (
    <PrivateAvatar
      bucket="care-recipient-photos"
      path={careRecipient.photo_path}
      name={careRecipient.name}
      size={size}
      isDecorative={isDecorative}
    />
  );
}
