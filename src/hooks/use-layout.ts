import { useWindowDimensions } from 'react-native';

import {
  Breakpoints,
  ColumnGap,
  PageMaxWidth,
  RAIL_WIDTH,
  SIDEBAR_WIDTH,
  Spacing,
} from '@/constants/theme';

export type NavigationKind =
  /** Along the bottom, in reach of a thumb. */
  | 'bar'
  /** A slim strip down the side, icons above labels. */
  | 'rail'
  /** Down the side with labels beside the icons. */
  | 'sidebar';

export type Layout = {
  navigation: NavigationKind;
  /** How many columns of cards fit beside the navigation. */
  columns: 1 | 2 | 3;
  /** Page padding and width, for a screen's scroll content. */
  page: {
    width: '100%';
    maxWidth: number;
    alignSelf: 'center';
    padding: number;
    gap: number;
  };
};

// Everything that changes with screen size is decided here, from the width
// that is really available, so split-screen tablets and zoomed browsers get
// the layout that fits rather than one guessed from the kind of device.
export function useLayout(): Layout {
  const window = useWindowDimensions();
  // Larger text needs more room, so it counts as a narrower screen. Browsers
  // report zoom as a smaller window already, and always say 1 here.
  const textScale = Math.max(1, window.fontScale);
  const width = window.width / textScale;

  const navigation: NavigationKind =
    width >= Breakpoints.sidebar ? 'sidebar' : width >= Breakpoints.rail ? 'rail' : 'bar';
  const navigationWidth =
    navigation === 'sidebar' ? SIDEBAR_WIDTH : navigation === 'rail' ? RAIL_WIDTH : 0;
  const contentWidth = width - navigationWidth;
  const columns =
    contentWidth >= Breakpoints.threeColumns ? 3 : contentWidth >= Breakpoints.twoColumns ? 2 : 1;

  return {
    navigation,
    columns,
    page: {
      width: '100%',
      maxWidth: columns === 1 ? PageMaxWidth.single : PageMaxWidth.columns,
      alignSelf: 'center',
      padding: columns === 1 ? Spacing.three : navigation === 'bar' ? Spacing.four : Spacing.five,
      gap: columns === 1 ? Spacing.three : ColumnGap,
    },
  };
}
