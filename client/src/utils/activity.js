export const ACTIVITY_META = Object.freeze({
  STUDENT_ENROLLED: { label: 'Student enrolled', shortLabel: 'Enrollment', tone: 'success', icon: 'enroll', modifier: 'enrolled' },
  STUDENT_UPDATED: { label: 'Student updated', shortLabel: 'Update', tone: 'info', icon: 'edit', modifier: 'updated' },
  STUDENT_DELETED: { label: 'Student deleted', shortLabel: 'Deletion', tone: 'danger', icon: 'trash', modifier: 'deleted' },
});

const FIELD_LABELS = Object.freeze({
  name: 'Full name',
  email: 'Email address',
  grade_level: 'Grade level',
  section: 'Section',
  adviser: 'Class adviser',
});

export function activityMeta(type) {
  return ACTIVITY_META[type] || { label: 'Student activity', shortLabel: 'Activity', tone: 'neutral', icon: 'activity', modifier: 'default' };
}

export function changedFieldLabel(field) {
  return FIELD_LABELS[field] || field.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
}

export function validateDateRange(startDate, endDate) {
  if (startDate && endDate && startDate > endDate) return 'Start date must not be later than end date.';
  return null;
}

export const formatActivityTimestamp = formatTimestamp;
import { formatTimestamp } from './dashboard.js';
