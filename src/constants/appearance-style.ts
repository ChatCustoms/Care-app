import { Platform, type TextStyle } from 'react-native';

import type { PaletteId } from './theme';

/**
 * Appearance styles change how the app is dressed: corner shape, heading
 * typeface, card edge, and the small mark under page titles. They sit on top
 * of light/dark mode and the color palettes.
 *
 * What they must never change is content, layout, spacing, text size, or the
 * meaning of a color, so that two caregivers with different styles can still
 * describe the same screen to each other. Keep any new token to that rule.
 */
export type AppearanceStyleId = 'neutral' | 'masculine' | 'feminine';

export type AppearanceStyle = {
  label: string;
  description: string;
  /** Used unless the person has picked a palette themselves. */
  signaturePalette: PaletteId;
  cardRadius: number;
  controlRadius: number;
  chipRadius: number;
  badgeRadius: number;
  cardBorderWidth: number;
  cardShadow: string;
  /** Page titles and card headings. Figures take the weight only; body text, nothing. */
  heading: Pick<TextStyle, 'fontFamily' | 'fontWeight' | 'letterSpacing'>;
  titleMark: 'bar' | 'block' | 'dots';
};

// System fonts only: nothing to download, and each platform's own hinting and
// language coverage.
const SERIF = Platform.select({
  ios: 'ui-serif',
  android: 'serif',
  default: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
});

export const APPEARANCE_STYLES: Record<AppearanceStyleId, AppearanceStyle> = {
  neutral: {
    label: 'Neutral',
    description: 'Rounded corners and clean type',
    signaturePalette: 'meadow',
    cardRadius: 20,
    controlRadius: 12,
    chipRadius: 22,
    badgeRadius: 10,
    cardBorderWidth: 1,
    cardShadow: '0px 1px 3px rgba(0, 0, 0, 0.05)',
    heading: { fontWeight: '700', letterSpacing: -0.3 },
    titleMark: 'bar',
  },
  masculine: {
    label: 'Masculine',
    description: 'Squared corners and strong, heavy headings',
    signaturePalette: 'graphite',
    cardRadius: 6,
    controlRadius: 4,
    chipRadius: 4,
    badgeRadius: 4,
    cardBorderWidth: 1.5,
    cardShadow: '0px 0px 0px rgba(0, 0, 0, 0)',
    heading: { fontWeight: '800', letterSpacing: -0.6 },
    titleMark: 'block',
  },
  feminine: {
    label: 'Feminine',
    description: 'Soft curves and elegant serif headings',
    signaturePalette: 'plum',
    cardRadius: 28,
    controlRadius: 24,
    chipRadius: 22,
    badgeRadius: 18,
    cardBorderWidth: 1,
    cardShadow: '0px 6px 18px rgba(60, 25, 45, 0.07)',
    heading: { fontFamily: SERIF, fontWeight: '600', letterSpacing: 0 },
    titleMark: 'dots',
  },
};

export const APPEARANCE_STYLE_IDS = Object.keys(APPEARANCE_STYLES) as AppearanceStyleId[];
export const DEFAULT_APPEARANCE_STYLE_ID: AppearanceStyleId = 'neutral';
