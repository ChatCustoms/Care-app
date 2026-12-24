import { AuthError } from '@supabase/supabase-js';

const KNOWN_MESSAGES: Record<string, string> = {
  'Invalid login credentials':
    "That email or password doesn't match our records. Please try again.",
  'User already registered': 'An account with this email already exists. Try signing in instead.',
  'Password should be at least 6 characters': 'Please use a password with at least 6 characters.',
};

// Matched by code because these messages contain changing details (seconds to
// wait, password rules).
const KNOWN_CODES: Record<string, string> = {
  over_email_send_rate_limit:
    'Too many emails were requested. Please wait a while, then try again.',
  same_password: 'That is already your password. Please choose a different one.',
  weak_password: 'Please choose a longer or less common password.',
};

export function toCalmAuthMessage(error: AuthError): string {
  const known = KNOWN_MESSAGES[error.message] ?? KNOWN_CODES[error.code ?? ''];
  if (known) return known;

  console.warn('Unmapped auth error:', error.message);
  return 'Something went wrong. Please try again.';
}
