const DEFAULT_API_BASE_URL = 'http://localhost:5000/api';
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function apiRequest(path, options = {}, fallbackMessage) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, options);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(
      fallbackMessage,
      null,
      error instanceof Error ? error.message : null
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const serverMessage =
      body && typeof body === 'object' ? body.error : undefined;
    throw new ApiError(serverMessage || fallbackMessage, response.status, body);
  }

  return body;
}

function queryString(parameters = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  }
  const serialized = query.toString();
  return serialized ? `?${serialized}` : '';
}

export const getAllStudents = () =>
  apiRequest('/students', {}, 'Failed to fetch students');

export const getStudents = (parameters = {}, options = {}) =>
  apiRequest(
    `/students${queryString(parameters)}`,
    options,
    'Failed to fetch students'
  );

function announceStudentDataChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('student-data-changed'));
  }
}

async function studentMutation(path, options, fallbackMessage) {
  const result = await apiRequest(path, options, fallbackMessage);
  announceStudentDataChange();
  return result;
}

export const addStudent = (student) =>
  studentMutation(
    '/students',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(student),
    },
    'Failed to add student'
  );

export const getStudentById = (id) =>
  apiRequest(`/students/${encodeURIComponent(id)}`, {}, 'Failed to fetch student');

export const updateStudent = (id, student) =>
  studentMutation(
    `/students/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(student),
    },
    'Failed to update student'
  );

export const deleteStudent = (id) =>
  studentMutation(
    `/students/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    'Failed to delete student'
  );

export const getAllTeachers = () =>
  apiRequest('/teachers', {}, 'Failed to fetch teachers');

export const getAllSections = () =>
  apiRequest('/sections', {}, 'Failed to fetch sections');

export const getDashboardOverview = () =>
  apiRequest('/dashboard/overview', {}, 'Failed to fetch dashboard overview');

export const getActivities = (parameters = {}, options = {}) =>
  apiRequest(
    `/activities${queryString(parameters)}`,
    options,
    'Failed to fetch activities'
  );

export const getActivitySummary = () =>
  apiRequest('/activities/summary', {}, 'Failed to fetch activity summary');
