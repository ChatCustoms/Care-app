import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { useHousehold } from '@/features/households/household-provider';

import { createPhotoUrls, PHOTO_URL_LIFETIME_SECONDS, photoKey } from './api';

const RENEW_AFTER_MS = (PHOTO_URL_LIFETIME_SECONDS - 5 * 60) * 1000;
const RETRY_AFTER_MS = 60_000;

type PhotoUrls = {
  urls: Map<string, string>;
  /** Call when a photo wouldn't load: its link may have expired. */
  reportFailure: () => void;
};

const PhotoUrlsContext = createContext<PhotoUrls | undefined>(undefined);

const NO_URLS = new Map<string, string>();

// Photos are private, so showing one needs a link that expires. This keeps one
// set of links for the household and replaces them before they run out.
export function PhotoUrlsProvider({ children }: { children: React.ReactNode }) {
  const { careRecipient, caregivers } = useHousehold();
  const photoKeys = caregivers.flatMap(({ photo_path: path }) =>
    path ? photoKey('profile-photos', path) : []
  );
  if (careRecipient?.photo_path) {
    photoKeys.push(photoKey('care-recipient-photos', careRecipient.photo_path));
  }
  const joinedKeys = photoKeys.sort().join('\n');

  const [loaded, setLoaded] = useState(NO_URLS);
  const [attempt, setAttempt] = useState(0);
  const requestedAt = useRef(0);

  useEffect(() => {
    if (!joinedKeys) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const renewIn = (ms: number) => {
      timer = setTimeout(() => setAttempt((current) => current + 1), ms);
    };

    requestedAt.current = Date.now();
    createPhotoUrls(joinedKeys.split('\n'))
      .then((urls) => {
        if (cancelled) return;
        setLoaded(urls);
        renewIn(RENEW_AFTER_MS);
      })
      .catch((error) => {
        if (cancelled) return;
        console.warn('Failed to load photos', (error as Error).message);
        requestedAt.current = 0;
        renewIn(RETRY_AFTER_MS);
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [joinedKeys, attempt]);

  // Timers stop while a phone is asleep, so check again on return.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && Date.now() - requestedAt.current > RENEW_AFTER_MS) {
        setAttempt((current) => current + 1);
      }
    });
    return () => subscription.remove();
  }, []);

  // Limited, so a photo that can never load doesn't ask forever.
  const reportFailure = useCallback(() => {
    if (Date.now() - requestedAt.current < RETRY_AFTER_MS) return;
    requestedAt.current = Date.now();
    setAttempt((current) => current + 1);
  }, []);

  // Nothing is handed out once nobody has a photo, which includes signed out.
  const urls = joinedKeys ? loaded : NO_URLS;
  const value = useMemo(() => ({ urls, reportFailure }), [urls, reportFailure]);

  return <PhotoUrlsContext.Provider value={value}>{children}</PhotoUrlsContext.Provider>;
}

export function usePhotoUrls(): PhotoUrls {
  const context = useContext(PhotoUrlsContext);
  if (!context) throw new Error('usePhotoUrls must be used within a PhotoUrlsProvider');
  return context;
}
