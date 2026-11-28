import { useEffect, useMemo, useState } from 'react';
import { getAllSections, getAllTeachers } from '../services/api';
import {
  findAdviserForSection,
  getGradeLevels,
  getSectionsForGrade,
  getUnassignedTeachers,
} from '../utils/enrollmentOptions';
import {
  formsMatch,
  normalizeStudentForm,
  studentToForm,
  validateStudentForm,
} from '../utils/studentForm';
import Button from './ui/Button';
import { FormField, Input, Select } from './ui/FormControls';
import Icon from './ui/Icon';

const fetchOptions = () => Promise.all([getAllTeachers(), getAllSections()]);

function StudentForm({ initialStudent, mode = 'enroll', onSubmit, onSuccess, onCancel, onDirtyChange }) {
  const initialForm = useMemo(() => studentToForm(initialStudent), [initialStudent]);
  const [form, setForm] = useState(initialForm);
  const [teachers, setTeachers] = useState([]);
  const [sections, setSections] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const loadOptions = async () => {
    setLoadingOptions(true);
    setOptionsError(null);
    try {
      const [teacherData, sectionData] = await fetchOptions();
      setTeachers(teacherData);
      setSections(sectionData);
    } catch (error) {
      setOptionsError(error.message);
    } finally {
      setLoadingOptions(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchOptions()
      .then(([teacherData, sectionData]) => {
        if (!cancelled) { setTeachers(teacherData); setSections(sectionData); }
      })
      .catch((error) => {
        if (!cancelled) setOptionsError(error.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false);
      });
    return () => { cancelled = true; };
  }, []);

  const dirty = !formsMatch(form, initialForm);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const validateField = (name, nextForm = form) => {
    const errors = validateStudentForm(nextForm);
    setFieldErrors((current) => ({ ...current, [name]: errors[name] }));
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    const next = { ...form, [name]: value };
    setForm(next);
    setSubmitError(null);
    if (touched[name]) validateField(name, next);
  };

  const handleGradeChange = (event) => {
    const next = { ...form, grade_level: event.target.value, section: '', adviser: '' };
    setForm(next);
    setSubmitError(null);
    setFieldErrors((current) => ({ ...current, grade_level: undefined, section: undefined, adviser: undefined }));
  };

  const handleSectionChange = (event) => {
    const section = event.target.value;
    const existingAdviser = findAdviserForSection(teachers, section);
    const next = { ...form, section, adviser: existingAdviser?.name || '' };
    setForm(next);
    setSubmitError(null);
    setFieldErrors((current) => ({ ...current, section: undefined, adviser: undefined }));
  };

  const handleBlur = (event) => {
    const { name } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    validateField(name);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = validateStudentForm(form);
    setFieldErrors(errors);
    setTouched({ name: true, email: true, grade_level: true, section: true, adviser: true });
    if (Object.keys(errors).length > 0 || submitting) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const student = await onSubmit(normalizeStudentForm(form));
      onSuccess?.(student);
    } catch (error) {
      setSubmitError(error.message || `Unable to ${mode === 'edit' ? 'update' : 'enroll'} the student.`);
    } finally {
      setSubmitting(false);
    }
  };

  const gradeLevels = getGradeLevels(sections);
  const availableSections = getSectionsForGrade(sections, form.grade_level);
  const currentSectionAdviser = findAdviserForSection(teachers, form.section);
  const unassignedTeachers = getUnassignedTeachers(teachers);
  const unchanged = mode === 'edit' && !dirty;
  const errorFor = (name) => touched[name] ? fieldErrors[name] : undefined;

  return (
    <form className="student-form" onSubmit={handleSubmit} noValidate>
      {optionsError && (
        <div className="inline-alert inline-alert--error" role="alert">
          <Icon name="alert" size={19} />
          <div><strong>Enrollment options unavailable.</strong><span>{optionsError}</span></div>
          <Button type="button" variant="secondary" onClick={loadOptions}>Retry</Button>
        </div>
      )}

      <fieldset disabled={submitting}>
        <legend className="sr-only">Student information</legend>
        <div className="form-grid">
          <FormField label="Full name" htmlFor={`${mode}-student-name`} required error={errorFor('name')}>
            <Input id={`${mode}-student-name`} name="name" type="text" autoComplete="name" placeholder="e.g. Juan dela Cruz" value={form.name} onChange={handleChange} onBlur={handleBlur} maxLength="100" aria-invalid={Boolean(errorFor('name'))} aria-describedby={errorFor('name') ? `${mode}-student-name-error` : undefined} />
          </FormField>
          <FormField label="Email address" htmlFor={`${mode}-student-email`} hint="Optional — used only for the student record." error={errorFor('email')}>
            <Input id={`${mode}-student-email`} name="email" type="email" autoComplete="email" placeholder="student@example.com" value={form.email} onChange={handleChange} onBlur={handleBlur} maxLength="100" aria-invalid={Boolean(errorFor('email'))} aria-describedby={errorFor('email') ? `${mode}-student-email-error` : undefined} />
          </FormField>
          <FormField label="Grade level" htmlFor={`${mode}-student-grade`} required error={errorFor('grade_level')}>
            <Select id={`${mode}-student-grade`} name="grade_level" value={form.grade_level} onChange={handleGradeChange} onBlur={handleBlur} disabled={loadingOptions || Boolean(optionsError)} aria-invalid={Boolean(errorFor('grade_level'))}>
              <option value="">{loadingOptions ? 'Loading grade levels…' : 'Select grade level'}</option>
              {gradeLevels.map((grade) => <option value={grade} key={grade}>{grade}</option>)}
            </Select>
          </FormField>
          <FormField label="Section" htmlFor={`${mode}-student-section`} required error={errorFor('section')}>
            <Select id={`${mode}-student-section`} name="section" value={form.section} onChange={handleSectionChange} onBlur={handleBlur} disabled={loadingOptions || !form.grade_level} aria-invalid={Boolean(errorFor('section'))}>
              <option value="">{form.grade_level ? 'Select section' : 'Select a grade first'}</option>
              {availableSections.map((section) => <option value={section.name} key={section.id}>{section.name}</option>)}
            </Select>
          </FormField>
          <FormField className="form-field--wide" label="Class adviser" htmlFor={`${mode}-student-adviser`} required hint={currentSectionAdviser ? 'The section’s assigned adviser is selected automatically.' : 'Only currently available teachers can be assigned.'} error={errorFor('adviser')}>
            <Select id={`${mode}-student-adviser`} name="adviser" value={form.adviser} onChange={handleChange} onBlur={handleBlur} disabled={loadingOptions || !form.section || Boolean(currentSectionAdviser)} aria-invalid={Boolean(errorFor('adviser'))}>
              {currentSectionAdviser ? <option value={currentSectionAdviser.name}>{currentSectionAdviser.name}</option> : (
                <>
                  <option value="">{!form.section ? 'Select a section first' : unassignedTeachers.length === 0 ? 'No available teachers' : 'Select an available teacher'}</option>
                  {unassignedTeachers.map((teacher) => <option value={teacher.name} key={teacher.id}>{teacher.name}</option>)}
                </>
              )}
            </Select>
          </FormField>
        </div>
      </fieldset>

      {submitError && <p className="inline-alert inline-alert--error" role="alert"><Icon name="alert" size={19} />{submitError}</p>}
      <div className="form-actions form-actions--student">
        {onCancel && <Button type="button" variant="secondary" disabled={submitting} onClick={onCancel}>Cancel</Button>}
        <Button type="submit" icon={mode === 'edit' ? 'check' : 'plus'} disabled={submitting || Boolean(optionsError) || loadingOptions || unchanged}>
          {submitting ? (mode === 'edit' ? 'Saving changes…' : 'Enrolling student…') : (mode === 'edit' ? 'Save changes' : 'Enroll student')}
        </Button>
      </div>
      {unchanged && <p className="form-no-change">Change at least one field to enable saving.</p>}
    </form>
  );
}

export default StudentForm;
