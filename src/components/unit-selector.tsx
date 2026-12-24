import { FeedUnit } from '@/types';

import { ChipRow, ChipRowOption } from './chip-row';

const UNIT_OPTIONS: ChipRowOption<FeedUnit>[] = [
  { key: 'mL', label: 'mL' },
  { key: 'oz', label: 'oz' },
  { key: 'g', label: 'g' },
];

export type UnitSelectorProps = {
  value: FeedUnit;
  onChange: (unit: FeedUnit) => void;
};

export function UnitSelector({ value, onChange }: UnitSelectorProps) {
  return <ChipRow options={UNIT_OPTIONS} activeKey={value} onSelect={onChange} />;
}
