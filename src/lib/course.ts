/*
 * Until notes get a real `course` column (Stage 2), a listing's course is
 * stored in its existing `tags` array as one tag: "course:<name>".
 */
export const COURSE_TAG_PREFIX = 'course:';
export const NOTES_CATEGORY = 'Notes';
export const COURSE_MAX_LENGTH = 40;

/** Trim, collapse spaces and drop characters that would break a Postgres array literal. */
export function cleanCourse(value: string): string {
  return value
    .replace(/[{}",\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, COURSE_MAX_LENGTH);
}

export function isCourseTag(tag: string): boolean {
  return tag.toLowerCase().startsWith(COURSE_TAG_PREFIX);
}

export function courseFromTags(tags: readonly string[] | null | undefined): string {
  const tag = (tags ?? []).find(isCourseTag);
  return tag ? tag.slice(COURSE_TAG_PREFIX.length).trim() : '';
}

/** The tags a reader sees, without the course tag. */
export function plainTags(tags: readonly string[] | null | undefined): string[] {
  return (tags ?? []).filter((tag) => !isCourseTag(tag));
}

/** Combine a course with the other tags; the course tag always comes first. */
export function tagsWithCourse(course: string, tags: readonly string[]): string[] {
  const clean = cleanCourse(course);
  const rest = plainTags(tags);
  return clean ? [COURSE_TAG_PREFIX + clean, ...rest] : rest;
}

/** A one-element Postgres array literal for the `cs` (contains) filter. */
export function courseFilterLiteral(course: string): string {
  return '{"' + (COURSE_TAG_PREFIX + cleanCourse(course)).replace(/["\\]/g, '') + '"}';
}

export function isNotesCategory(category: string): boolean {
  return category.trim().toLowerCase() === NOTES_CATEGORY.toLowerCase();
}
