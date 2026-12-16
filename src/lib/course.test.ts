import { describe, expect, it } from 'vitest';
import { cleanCourse, courseFilterLiteral, courseFromTags, plainTags, tagsWithCourse } from './course';

describe('course tag convention', () => {
  it('stores the course as the first tag and reads it back', () => {
    const tags = tagsWithCourse('  Chemistry   12 ', ['pdf', 'course:Old', 'unit 3']);
    expect(tags).toEqual(['course:Chemistry 12', 'pdf', 'unit 3']);
    expect(courseFromTags(tags)).toBe('Chemistry 12');
    expect(plainTags(tags)).toEqual(['pdf', 'unit 3']);
  });

  it('drops characters that would break the array filter', () => {
    expect(cleanCourse('Math {12}, "AP" \\ x')).toBe('Math 12 AP x');
    expect(courseFilterLiteral('Math 12')).toBe('{"course:Math 12"}');
  });

  it('omits the tag when there is no course', () => {
    expect(tagsWithCourse('', ['a'])).toEqual(['a']);
    expect(courseFromTags(['a'])).toBe('');
  });
});
