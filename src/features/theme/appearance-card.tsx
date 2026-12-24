import { Pressable, StyleSheet, View } from 'react-native';

import { CareCard } from '@/components/care-card';
import { ChipRow } from '@/components/chip-row';
import { Icon } from '@/components/icon';
import { TitleMark } from '@/components/screen-header';
import { selectedStateProps } from '@/components/selected-state-props';
import { ThemedText } from '@/components/themed-text';
import {
  APPEARANCE_STYLE_IDS,
  APPEARANCE_STYLES,
  AppearanceStyleId,
} from '@/constants/appearance-style';
import { PALETTE_LABEL, PaletteId, Palettes, Spacing } from '@/constants/theme';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

import {
  AppearanceMode,
  AppearanceStylePreview,
  PaletteChoice,
  useThemeContext,
} from './theme-provider';

const MODE_OPTIONS: { key: AppearanceMode; label: string }[] = [
  { key: 'system', label: 'System' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
];

const PALETTE_CHOICES: PaletteChoice[] = ['style', ...(Object.keys(Palettes) as PaletteId[])];

export function AppearanceCard() {
  const {
    appearanceMode,
    setAppearanceMode,
    appearanceStyleId,
    setAppearanceStyleId,
    paletteChoice,
    setPaletteChoice,
  } = useThemeContext();

  return (
    <CareCard icon="palette" title="Appearance">
      <View style={styles.group}>
        <ThemedText type="smallBold" headingLevel={3}>
          Brightness
        </ThemedText>
        <ChipRow options={MODE_OPTIONS} activeKey={appearanceMode} onSelect={setAppearanceMode} />
      </View>

      <View style={styles.group}>
        <ThemedText type="smallBold" headingLevel={3}>
          Style
        </ThemedText>
        <View style={styles.styleRow}>
          {APPEARANCE_STYLE_IDS.map((id) => (
            <AppearanceStylePreview key={id} styleId={id}>
              <StyleOption
                id={id}
                isSelected={id === appearanceStyleId}
                onSelect={setAppearanceStyleId}
              />
            </AppearanceStylePreview>
          ))}
        </View>
        <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
          {APPEARANCE_STYLES[appearanceStyleId].description}. Only the look changes. Saved on this
          device, just for you.
        </ThemedText>
      </View>

      <View style={styles.group}>
        <ThemedText type="smallBold" headingLevel={3}>
          Colors
        </ThemedText>
        <View style={styles.paletteRow}>
          {PALETTE_CHOICES.map((choice) => (
            <PaletteOption
              key={choice}
              choice={choice}
              isSelected={choice === paletteChoice}
              onSelect={setPaletteChoice}
            />
          ))}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {paletteChoice === 'style'
            ? 'Colors follow the style you choose.'
            : `${PALETTE_LABEL[paletteChoice]} is used with every style. Choose “Match style” to let colors follow the style.`}
        </ThemedText>
      </View>
    </CareCard>
  );
}

// Rendered inside AppearanceStylePreview, so everything here is already drawn
// in the style it stands for.
function StyleOption({
  id,
  isSelected,
  onSelect,
}: {
  id: AppearanceStyleId;
  isSelected: boolean;
  onSelect: (id: AppearanceStyleId) => void;
}) {
  const theme = useTheme();
  const { label, description, cardRadius, controlRadius } = useAppearanceStyle();

  return (
    <Pressable
      onPress={() => onSelect(id)}
      accessibilityRole="button"
      accessibilityLabel={`${label} style. ${description}`}
      {...selectedStateProps(isSelected)}
      style={styles.styleOption}
    >
      <View
        style={[
          styles.sample,
          {
            backgroundColor: theme.background,
            borderRadius: cardRadius,
            borderColor: isSelected ? theme.tint : theme.border,
          },
        ]}
      >
        <ThemedText type="subtitle">Aa</ThemedText>
        <TitleMark />
        <View
          style={[
            styles.sampleButton,
            { backgroundColor: theme.tint, borderRadius: controlRadius },
          ]}
        >
          {isSelected ? <Icon name="check" size={16} color={theme.tintText} /> : null}
        </View>
      </View>
      <ThemedText type={isSelected ? 'smallBold' : 'small'} style={styles.optionLabel}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function PaletteOption({
  choice,
  isSelected,
  onSelect,
}: {
  choice: PaletteChoice;
  isSelected: boolean;
  onSelect: (choice: PaletteChoice) => void;
}) {
  const { theme, resolvedScheme, appearanceStyle } = useThemeContext();
  const swatch =
    Palettes[choice === 'style' ? appearanceStyle.signaturePalette : choice][resolvedScheme];
  const label = choice === 'style' ? 'Match style' : PALETTE_LABEL[choice];

  return (
    <Pressable
      onPress={() => onSelect(choice)}
      accessibilityRole="button"
      accessibilityLabel={choice === 'style' ? label : `${label} palette`}
      {...selectedStateProps(isSelected)}
      style={styles.paletteOption}
    >
      <View
        style={[
          styles.swatch,
          { backgroundColor: swatch.tint, borderColor: isSelected ? theme.text : swatch.tint },
        ]}
      >
        {isSelected ? <Icon name="check" size={18} color={swatch.tintText} /> : null}
      </View>
      <ThemedText type={isSelected ? 'smallBold' : 'small'} style={styles.optionLabel}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: Spacing.two,
  },
  styleRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  styleOption: {
    flex: 1,
    gap: Spacing.one,
  },
  sample: {
    borderWidth: 2,
    paddingVertical: 12,
    alignItems: 'center',
  },
  sampleButton: {
    width: 56,
    height: 24,
    marginTop: Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: {
    textAlign: 'center',
  },
  paletteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  paletteOption: {
    width: 66,
    minHeight: Spacing.touchTarget,
    alignItems: 'center',
    gap: Spacing.one,
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
