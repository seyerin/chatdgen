export type Meridiem = 'AM' | 'PM';

export interface ParsedTimeParts {
  hour: string;
  minute: string;
  period: Meridiem;
}

export const HOURS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const;
export const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export function buildReadTime(hour: string, minute: string, period: Meridiem): string {
  const h = HOURS.includes(hour as (typeof HOURS)[number]) ? hour : '9';
  const m = MINUTES.includes(minute) ? minute : '41';
  const p: Meridiem = period === 'PM' ? 'PM' : 'AM';
  return `${h}:${m} ${p}`;
}

export function parseReadTime(raw: string): ParsedTimeParts {
  const cleaned = raw.replace(/^Read\s+/i, '').trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) {
    return { hour: '9', minute: '41', period: 'AM' };
  }

  let rawHour = Number(match[1]);
  const minute = MINUTES.includes(match[2].padStart(2, '0'))
    ? match[2].padStart(2, '0')
    : '41';
  let period: Meridiem = match[3]?.toUpperCase() === 'PM' ? 'PM' : 'AM';

  if (!match[3] && rawHour >= 12) {
    period = 'PM';
  }
  if (rawHour === 0) {
    rawHour = 12;
    period = 'AM';
  } else if (rawHour > 12) {
    rawHour = rawHour - 12;
    period = 'PM';
  }

  const hour = String(Math.min(12, Math.max(1, rawHour)));
  return { hour, minute, period };
}