/**
 * What is wrong with the day a legal text is as of, if anything. Days such as `2026-12-20` compare
 * as text; the API checks the same.
 */
export function dayProblem(
  day: string,
  { last, today }: { last: string | null; today: string },
): "required" | "before_last" | "future" | null {
  if (day === "") return "required";
  // Also a year with a digit too many, which would compare as an earlier one.
  if (day.length > today.length || day > today) return "future";
  if (last !== null && day < last) return "before_last";
  return null;
}
