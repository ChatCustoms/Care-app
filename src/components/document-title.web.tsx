import { usePathname } from 'expo-router';
import Head from 'expo-router/head';

const PAGE_TITLE: Record<string, string> = {
  '/sign-in': 'Sign In',
  '/sign-up': 'Create Account',
  '/forgot-password': 'Forgot Password',
  '/reset-password': 'New Password',
  '/today': 'Today',
  '/timeline': 'Timeline',
  '/summary': 'Summary',
  '/appointments': 'Appointments',
  '/settings': 'Settings',
  '/settings/medications': 'Medications',
};

// Names the browser tab and history entry, and tells screen-reader users
// which page they landed on. Kept web-only because expo-router/head on iOS is
// a native Handoff integration this app doesn't use.
export function DocumentTitle(): React.ReactNode {
  const page = PAGE_TITLE[usePathname()];
  return (
    <Head>
      <title>{page ? `${page} · MaddieLog` : 'MaddieLog'}</title>
    </Head>
  );
}
