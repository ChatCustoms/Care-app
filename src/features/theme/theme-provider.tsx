import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import {
  APPEARANCE_STYLES,
  AppearanceStyle,
  AppearanceStyleId,
  DEFAULT_APPEARANCE_STYLE_ID,
} from '@/constants/appearance-style';
import { Palettes, PaletteId, ThemeTokens } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

import {
  DEFAULT_THEME_PREFERENCE,
  getStoredThemePreference,
  setStoredAppearanceMode,
  setStoredAppearanceStyle,
  setStoredPaletteChoice,
} from './theme-storage';

// Third instance of this codebase's "Context wrapping otherwise-pure state"
// pattern — see features/auth/session-provider.tsx and
// features/households/household-provider.tsx for the first two. Same
// shape: synchronous default state so every consumer always has a real
// theme to render, then an effect hydrates the actual stored preference
// and flips `isLoading` (folded into the root splash-screen gate).

export type AppearanceMode = 'system' | 'light' | 'dark';

/** A palette the person picked, or 'style' to use the appearance style's own. */
export type PaletteChoice = PaletteId | 'style';

type ThemeContextValue = {
  paletteChoice: PaletteChoice;
  setPaletteChoice: (choice: PaletteChoice) => void;
  appearanceMode: AppearanceMode;
  setAppearanceMode: (mode: AppearanceMode) => void;
  appearanceStyleId: AppearanceStyleId;
  setAppearanceStyleId: (id: AppearanceStyleId) => void;
  resolvedScheme: 'light' | 'dark';
  theme: ThemeTokens;
  appearanceStyle: AppearanceStyle;
  isLoading: boolean;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function resolvePalette(choice: PaletteChoice, styleId: AppearanceStyleId): PaletteId {
  return choice === 'style' ? APPEARANCE_STYLES[styleId].signaturePalette : choice;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [paletteChoice, setPaletteChoiceState] = useState<PaletteChoice>(
    DEFAULT_THEME_PREFERENCE.paletteChoice
  );
  const [appearanceMode, setAppearanceModeState] = useState<AppearanceMode>('system');
  const [appearanceStyleId, setAppearanceStyleIdState] = useState<AppearanceStyleId>(
    DEFAULT_APPEARANCE_STYLE_ID
  );
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getStoredThemePreference()
      // Unreadable storage must not leave the app stuck on the splash screen.
      .catch(() => DEFAULT_THEME_PREFERENCE)
      .then((stored) => {
        setPaletteChoiceState(stored.paletteChoice);
        setAppearanceModeState(stored.appearanceMode);
        setAppearanceStyleIdState(stored.appearanceStyleId);
        setIsLoading(false);
      });
  }, []);

  const setPaletteChoice = useCallback((choice: PaletteChoice) => {
    setPaletteChoiceState(choice);
    setStoredPaletteChoice(choice);
  }, []);

  const setAppearanceMode = useCallback((mode: AppearanceMode) => {
    setAppearanceModeState(mode);
    setStoredAppearanceMode(mode);
  }, []);

  const setAppearanceStyleId = useCallback((id: AppearanceStyleId) => {
    setAppearanceStyleIdState(id);
    setStoredAppearanceStyle(id);
  }, []);

  const resolvedScheme: 'light' | 'dark' =
    appearanceMode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : appearanceMode;

  const theme = Palettes[resolvePalette(paletteChoice, appearanceStyleId)][resolvedScheme];

  const value = useMemo<ThemeContextValue>(
    () => ({
      paletteChoice,
      setPaletteChoice,
      appearanceMode,
      setAppearanceMode,
      appearanceStyleId,
      setAppearanceStyleId,
      resolvedScheme,
      theme,
      appearanceStyle: APPEARANCE_STYLES[appearanceStyleId],
      isLoading,
    }),
    [
      paletteChoice,
      setPaletteChoice,
      appearanceMode,
      setAppearanceMode,
      appearanceStyleId,
      setAppearanceStyleId,
      resolvedScheme,
      theme,
      isLoading,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Renders its children as they would look in another appearance style, with
 * everything else (mode, chosen palette) as it is now. Used for the previews in
 * Settings, so they are drawn by the real components and can't drift from them.
 */
export function AppearanceStylePreview({
  styleId,
  children,
}: {
  styleId: AppearanceStyleId;
  children: React.ReactNode;
}) {
  const current = useThemeContext();
  const value = useMemo<ThemeContextValue>(
    () => ({
      ...current,
      appearanceStyleId: styleId,
      appearanceStyle: APPEARANCE_STYLES[styleId],
      theme: Palettes[resolvePalette(current.paletteChoice, styleId)][current.resolvedScheme],
    }),
    [current, styleId]
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemeContext(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useThemeContext must be used within a ThemeProvider');
  return context;
}
