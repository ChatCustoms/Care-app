import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ColumnGap, Spacing } from '@/constants/theme';

export type CardColumnsProps = {
  columns: 1 | 2 | 3;
  first: React.ReactNode;
  second: React.ReactNode;
  third?: React.ReactNode;
};

// Lays out up to three groups of cards: stacked on a phone, side by side when
// there is room. With two columns the third group goes under the first, which
// keeps both columns a similar length.
//
// The groups keep the same place in the component tree at every size. Moving
// them would remount them, and turning a tablet mid-edit would throw away
// what was typed. That is why the third group is positioned by measurement.
export function CardColumns({ columns, first, second, third }: CardColumnsProps) {
  const [firstHeight, setFirstHeight] = useState<number | null>(null);
  const [thirdHeight, setThirdHeight] = useState(0);

  const isTucked = columns === 2 && third !== undefined;
  const thirdTop = (firstHeight ?? 0) + ColumnGap;
  const column = columns === 1 ? null : styles.column;

  return (
    <View
      style={[
        columns === 1 ? styles.stack : styles.row,
        isTucked && { minHeight: thirdTop + thirdHeight },
      ]}
    >
      <View
        style={[styles.group, column]}
        onLayout={(event) => setFirstHeight(event.nativeEvent.layout.height)}
      >
        {first}
      </View>
      <View style={[styles.group, column]}>{second}</View>
      {third !== undefined ? (
        <View
          style={[
            styles.group,
            isTucked ? [styles.tucked, { top: thirdTop }] : column,
            // Not yet measured: hidden for a frame rather than drawn on top.
            isTucked && firstHeight === null && styles.unmeasured,
          ]}
          onLayout={(event) => setThirdHeight(event.nativeEvent.layout.height)}
        >
          {third}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    columnGap: ColumnGap,
  },
  group: {
    gap: Spacing.three,
  },
  column: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    // Lets a long unbroken word wrap instead of widening its column.
    minWidth: 0,
    gap: ColumnGap,
  },
  // Exactly the first column: half the row, less half the gap.
  tucked: {
    position: 'absolute',
    left: 0,
    right: '50%',
    marginRight: ColumnGap / 2,
    gap: ColumnGap,
  },
  unmeasured: {
    opacity: 0,
  },
});
