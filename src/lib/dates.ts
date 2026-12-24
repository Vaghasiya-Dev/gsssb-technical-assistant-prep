const EXAM_DEADLINE = new Date("2027-04-04T00:00:00.000Z");
const APP_TIME_ZONE = "Asia/Kolkata";

export function appDateKey(value = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function dateFromKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function addDateDays(value: Date, amount: number): Date {
  const result = new Date(value);
  result.setUTCDate(result.getUTCDate() + amount);
  return result;
}

export function getDeadlineDaysRemaining(todayKey = appDateKey()): number {
  const today = dateFromKey(todayKey);
  return Math.max(
    0,
    Math.ceil((EXAM_DEADLINE.getTime() - today.getTime()) / 86_400_000),
  );
}

export function isFutureDate(key: string, todayKey = appDateKey()): boolean {
  return key > todayKey;
}
