import { Platform, type PressableProps } from 'react-native';

// react-native-web ignores accessibilityState, so a selected chip was
// announced like any other button in a browser. Web gets aria-pressed (the
// valid "on/off" state for a button); native keeps accessibilityState.
export function selectedStateProps(isSelected: boolean): PressableProps {
  return Platform.OS === 'web'
    ? ({ 'aria-pressed': isSelected } as PressableProps)
    : { accessibilityState: { selected: isSelected } };
}
