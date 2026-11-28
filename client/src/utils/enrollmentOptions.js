export function getSectionsForGrade(sections, gradeLevel) {
  if (!gradeLevel) return [];
  return sections.filter((section) => section.grade_level === gradeLevel);
}

export function getGradeLevels(sections) {
  return [...new Set(sections.map((section) => section.grade_level))];
}

export function findAdviserForSection(teachers, sectionName) {
  if (!sectionName) return undefined;
  return teachers.find(
    (teacher) => teacher.assigned_section === sectionName
  );
}

export function getUnassignedTeachers(teachers) {
  return teachers.filter((teacher) => !teacher.assigned_section);
}
