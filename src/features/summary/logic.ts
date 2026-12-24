import { CareNote } from '@/features/careNotes/api';
import { Diaper } from '@/features/diapers/api';
import { DIAPER_TYPE_LABEL } from '@/features/diapers/logic';
import { Feed } from '@/features/feeds/api';
import { Medication, MedicationEvent } from '@/features/medications/api';
import { computeTodaysDoseSlots } from '@/features/medications/logic';
import { calendarDaysBetween, formatDuration, pluralize, startOfDay } from '@/lib/dates/format';
import { DiaperType, FeedUnit } from '@/types';

export type FeedSummary = {
  totalCount: number;
  totalsByUnit: Partial<Record<FeedUnit, { count: number; total: number }>>;
  averageIntervalMinutes: number | null;
};

export type DiaperSummary = Record<DiaperType, number>;

export type MedicationSummary =
  | {
      isPrn: false;
      medicationId: string;
      name: string;
      dosage: string;
      givenCount: number;
      skippedCount: number;
      notRecordedCount: number;
      isRemoved: boolean;
    }
  | {
      isPrn: true;
      medicationId: string;
      name: string;
      dosage: string;
      prnGivenCount: number;
      isRemoved: boolean;
    };

export function computeFeedSummary(feeds: Feed[]): FeedSummary {
  const totalsByUnit: Partial<Record<FeedUnit, { count: number; total: number }>> = {};

  for (const feed of feeds) {
    const unit = feed.unit as FeedUnit;
    const existing = totalsByUnit[unit] ?? { count: 0, total: 0 };
    existing.count += 1;
    // Rounded so repeated decimal additions don't surface as 7.199999999.
    existing.total = Number((existing.total + parseFloat(feed.amount)).toFixed(2));
    totalsByUnit[unit] = existing;
  }

  let averageIntervalMinutes: number | null = null;
  if (feeds.length >= 2) {
    const sorted = [...feeds].sort(
      (a, b) => new Date(a.fed_at).getTime() - new Date(b.fed_at).getTime()
    );
    let totalGapMinutes = 0;
    for (let i = 1; i < sorted.length; i++) {
      totalGapMinutes +=
        (new Date(sorted[i].fed_at).getTime() - new Date(sorted[i - 1].fed_at).getTime()) / 60_000;
    }
    averageIntervalMinutes = totalGapMinutes / (sorted.length - 1);
  }

  return { totalCount: feeds.length, totalsByUnit, averageIntervalMinutes };
}

export function computeDiaperSummary(diapers: Diaper[]): DiaperSummary {
  const summary: DiaperSummary = { wet: 0, dirty: 0, both: 0, dry: 0 };
  for (const diaper of diapers) {
    summary[diaper.type as DiaperType] += 1;
  }
  return summary;
}

function endOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

function eachDayInRange(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  let cursor = startOfDay(start);
  const last = startOfDay(end);
  while (cursor.getTime() <= last.getTime()) {
    days.push(cursor);
    cursor = new Date(cursor);
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

// The latest record for each scheduled dose: a corrective re-log is a new row
// that supersedes the earlier one (see computeTodaysDoseSlots).
function latestEventPerDose(events: MedicationEvent[]): MedicationEvent[] {
  const byDose = new Map<number, MedicationEvent>();
  for (const event of events) {
    if (event.scheduled_for === null) continue;
    const dose = new Date(event.scheduled_for).getTime();
    const existing = byDose.get(dose);
    if (!existing || new Date(event.created_at) > new Date(existing.created_at)) {
      byDose.set(dose, event);
    }
  }
  return [...byDose.values()];
}

// Given and skipped are counted from the records themselves. "Not recorded" is
// inferred: expected doses, per the current schedule, that have no record.
//
// Schedules aren't versioned, so after a time is edited, earlier records no
// longer line up with today's slots. Each such record offsets one empty slot
// on the same day; otherwise a dose logged under the old time would be counted
// as given and as not recorded.
export function computeMedicationSummaries(
  medications: Medication[],
  events: MedicationEvent[],
  rangeStart: Date,
  now: Date
): MedicationSummary[] {
  return medications
    .map((medication): MedicationSummary => {
      const ownEvents = events.filter((event) => event.medication_id === medication.id);
      const base = {
        medicationId: medication.id,
        name: medication.name,
        dosage: medication.dosage,
        isRemoved: medication.deactivated_at !== null,
      };

      if (medication.is_prn) {
        return {
          ...base,
          isPrn: true,
          prnGivenCount: ownEvents.filter((event) => event.status === 'prn_given').length,
        };
      }

      const doseEvents = latestEventPerDose(ownEvents);
      let notRecordedCount = 0;

      for (const day of eachDayInRange(rangeStart, now)) {
        const isToday = calendarDaysBetween(day, now) === 0;
        // Judging a past day from its last moment means every grace period is
        // over; today uses the real time, so later doses aren't counted yet.
        const slots = computeTodaysDoseSlots(medication, doseEvents, isToday ? now : endOfDay(day));
        const matchedCount = slots.filter((slot) => slot.event !== null).length;
        const emptyCount = slots.filter((slot) => slot.status === 'missed').length;
        const dayEventCount = doseEvents.filter(
          (event) => calendarDaysBetween(day, new Date(event.scheduled_for as string)) === 0
        ).length;
        notRecordedCount += Math.max(0, emptyCount - (dayEventCount - matchedCount));
      }

      return {
        ...base,
        isPrn: false,
        givenCount: doseEvents.filter((event) => event.status === 'given').length,
        skippedCount: doseEvents.filter((event) => event.status === 'skipped').length,
        notRecordedCount,
      };
    })
    .filter((summary) => !summary.isRemoved || hasActivity(summary));
}

function hasActivity(summary: MedicationSummary): boolean {
  return summary.isPrn
    ? summary.prnGivenCount > 0
    : summary.givenCount + summary.skippedCount + summary.notRecordedCount > 0;
}

export function describeMedicationSummary(summary: MedicationSummary): string {
  if (summary.isPrn) return `As needed · ${summary.prnGivenCount} given`;
  if (!hasActivity(summary)) return 'No doses due in this period';
  const parts = [`${summary.givenCount} given`];
  if (summary.skippedCount > 0) parts.push(`${summary.skippedCount} skipped`);
  if (summary.notRecordedCount > 0) parts.push(`${summary.notRecordedCount} not recorded`);
  return parts.join(' · ');
}

export const NOT_RECORDED_EXPLANATION =
  '“Not recorded” means no one logged the dose as given or skipped. It may still have been given.';

export function hasUnrecordedDoses(summaries: MedicationSummary[]): boolean {
  return summaries.some((summary) => !summary.isPrn && summary.notRecordedCount > 0);
}

// Deliberately leaves out who recorded what: caregivers are only identifiable
// by email address, which shouldn't leave the household by default.
export function buildSummaryShareText(
  careRecipientName: string,
  rangeLabel: string,
  feedSummary: FeedSummary,
  diaperSummary: DiaperSummary,
  medicationSummaries: MedicationSummary[],
  notableNotes: CareNote[],
  totalNoteCount: number
): string {
  const lines: string[] = [`Care Summary — ${careRecipientName}`, rangeLabel, ''];

  lines.push('FEEDS');
  if (feedSummary.totalCount === 0) {
    lines.push('No feeds recorded.');
  } else {
    lines.push(`${pluralize(feedSummary.totalCount, 'feed')} recorded`);
    for (const [unit, totals] of Object.entries(feedSummary.totalsByUnit)) {
      if (!totals) continue;
      lines.push(`  ${totals.total} ${unit} across ${pluralize(totals.count, 'feed')}`);
    }
    if (feedSummary.averageIntervalMinutes !== null) {
      lines.push(
        `  Average time between recorded feeds: ${formatDuration(feedSummary.averageIntervalMinutes)}`
      );
    }
  }
  lines.push('');

  lines.push('DIAPERS');
  const diaperTotal = Object.values(diaperSummary).reduce((sum, count) => sum + count, 0);
  if (diaperTotal === 0) {
    lines.push('No diaper changes recorded.');
  } else {
    (Object.keys(diaperSummary) as DiaperType[]).forEach((type) => {
      lines.push(`  ${DIAPER_TYPE_LABEL[type]}: ${diaperSummary[type]}`);
    });
  }
  lines.push('');

  lines.push('MEDICATIONS');
  if (medicationSummaries.length === 0) {
    lines.push('No medications tracked.');
  } else {
    medicationSummaries.forEach((medication) => {
      const removed = medication.isRemoved ? ', no longer tracked' : '';
      lines.push(
        `  ${medication.name} (${medication.dosage}${removed}): ${describeMedicationSummary(medication)}`
      );
    });
    if (hasUnrecordedDoses(medicationSummaries)) lines.push(`  ${NOT_RECORDED_EXPLANATION}`);
  }
  lines.push('');

  lines.push('NOTES');
  notableNotes.forEach((note) => lines.push(`  ★ ${note.note}`));
  lines.push(
    `${pluralize(totalNoteCount, 'note')} recorded, ${notableNotes.length === 0 ? 'none' : notableNotes.length} notable.`
  );

  return lines.join('\n');
}
