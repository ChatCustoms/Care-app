// Read once at startup: supabase-js removes the fragment from the URL as soon
// as it has signed the person in. Checked on every page, not only
// /reset-password, because Supabase falls back to the Site URL's home page
// when the redirect address isn't on its allow list.
export const openedFromRecoveryLink =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery';

export function getPasswordResetRedirectUrl(): string | undefined {
  return `${window.location.origin}/reset-password`;
}
