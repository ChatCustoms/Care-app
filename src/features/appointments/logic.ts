import { Appointment } from '@/features/appointments/api';
import { AppointmentStatus } from '@/types';

// For editing. What to call a *past* appointment is describePastStatus below.
export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

// A past appointment still marked scheduled hasn't been updated by anyone;
// "Scheduled" would read as if it were still to come.
export function describePastStatus(status: AppointmentStatus): string {
  return status === 'scheduled' ? 'No outcome recorded' : APPOINTMENT_STATUS_LABEL[status];
}

export function isUpcoming(appointment: Appointment, now: Date): boolean {
  return appointment.status === 'scheduled' && new Date(appointment.scheduled_at) > now;
}

export function groupAppointments(
  appointments: Appointment[],
  now: Date
): { upcoming: Appointment[]; past: Appointment[] } {
  const upcoming: Appointment[] = [];
  const past: Appointment[] = [];

  for (const appointment of appointments) {
    if (isUpcoming(appointment, now)) upcoming.push(appointment);
    else past.push(appointment);
  }

  upcoming.sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
  past.sort((a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime());

  return { upcoming, past };
}
