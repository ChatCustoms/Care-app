import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  APPEARANCE_STYLE_IDS,
  AppearanceStyleId,
  DEFAULT_APPEARANCE_STYLE_ID,
} from '@/constants/appearance-style';
import { PaletteId, Palettes } from '@/constants/theme';

import { AppearanceMode, PaletteChoice } from './theme-provider';

// Isolates the third-party SDK behind a thin seam, matching how
// lib/supabase/client.ts isolates the Supabase SDK — a single place to
// swap or extend if more UI preferences accumulate later.
//
// Saved on the device, not the account: it has to apply before anyone signs
// in, works offline, and someone may want different looks on different screens.
const PALETTE_KEY = 'theme:paletteId';
const APPEARANCE_MODE_KEY = 'theme:appearanceMode';
const APPEARANCE_STYLE_KEY = 'theme:appearanceStyle';

const VALID_PALETTE_IDS = Object.keys(Palettes) as PaletteId[];
const VALID_APPEARANCE_MODES: AppearanceMode[] = ['system', 'light', 'dark'];

export type StoredThemePreference = {
  paletteChoice: PaletteChoice;
  appearanceMode: AppearanceMode;
  appearanceStyleId: AppearanceStyleId;
};

export const DEFAULT_THEME_PREFERENCE: StoredThemePreference = {
  // With the neutral style this resolves to Meadow, the default before styles
  // existed, so nobody's app changes color on update.
  paletteChoice: 'style',
  appearanceMode: 'system',
  appearanceStyleId: DEFAULT_APPEARANCE_STYLE_ID,
};

export async function getStoredThemePreference(): Promise<StoredThemePreference> {
  const [palette, mode, style] = await Promise.all([
    AsyncStorage.getItem(PALETTE_KEY),
    AsyncStorage.getItem(APPEARANCE_MODE_KEY),
    AsyncStorage.getItem(APPEARANCE_STYLE_KEY),
  ]);

  return {
    paletteChoice: VALID_PALETTE_IDS.includes(palette as PaletteId)
      ? (palette as PaletteId)
      : DEFAULT_THEME_PREFERENCE.paletteChoice,
    appearanceMode: VALID_APPEARANCE_MODES.includes(mode as AppearanceMode)
      ? (mode as AppearanceMode)
      : DEFAULT_THEME_PREFERENCE.appearanceMode,
    appearanceStyleId: APPEARANCE_STYLE_IDS.includes(style as AppearanceStyleId)
      ? (style as AppearanceStyleId)
      : DEFAULT_THEME_PREFERENCE.appearanceStyleId,
  };
}

// The choice still applies for this session if it can't be saved.
async function save(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch (error) {
    console.warn('Failed to save theme preference', error);
  }
}

export const setStoredPaletteChoice = (choice: PaletteChoice) => save(PALETTE_KEY, choice);
export const setStoredAppearanceMode = (mode: AppearanceMode) => save(APPEARANCE_MODE_KEY, mode);
export const setStoredAppearanceStyle = (id: AppearanceStyleId) => save(APPEARANCE_STYLE_KEY, id);
