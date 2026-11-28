import { config } from './config';

/** YYYY-MM-DD in the university's timezone (used to group lectures by day). */
export function lectureDateOf(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}
