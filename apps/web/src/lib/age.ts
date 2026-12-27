/**
 * Whole years on a day, both as `2000-12-31`. Days compare as text, so nothing depends on the
 * server's time zone; whoever was born on 29 February turns a year older on 1 March.
 */
export function ageOn(day: string, birthDate: string): number {
  const years = Number(day.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return day.slice(4) < birthDate.slice(4) ? years - 1 : years;
}
