import { useCallback, useEffect, useState } from 'react';
import AddStudentForm from '../components/AddStudentForm';
import Card from '../components/ui/Card';
import ConfirmationDialog from '../components/ui/ConfirmationDialog';
import Button from '../components/ui/Button';
import PageHeader from '../components/ui/PageHeader';
import Icon from '../components/ui/Icon';

function EnrollPage({ onSubmit }) {
  const [enrolledStudent, setEnrolledStudent] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [formVersion, setFormVersion] = useState(0);

  useEffect(() => {
    if (!dirty) return undefined;
    const protectUnsavedForm = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protectUnsavedForm);
    return () => window.removeEventListener('beforeunload', protectUnsavedForm);
  }, [dirty]);

  const handleSuccess = (student) => {
    setEnrolledStudent(student);
    setDirty(false);
    setFormVersion((version) => version + 1);
  };

  const handleDirtyChange = useCallback((nextDirty) => setDirty(nextDirty), []);

  const requestCancel = () => {
    if (dirty) setShowDiscardDialog(true);
    else window.location.hash = 'students';
  };

  const viewStudent = () => {
    window.sessionStorage.setItem('sphinx-open-student', String(enrolledStudent.id));
    window.location.hash = 'students';
  };

  return (
    <div className="page page--enroll">
      <PageHeader
        eyebrow="Admissions"
        title="Enroll Student"
        description="Create a student record and assign the appropriate section adviser."
      />

      {enrolledStudent && (
        <div className="enrollment-success" role="status">
          <span className="enrollment-success__icon"><Icon name="check" /></span>
          <div>
            <strong>{enrolledStudent.name} was enrolled successfully.</strong>
            <p>Student record #{enrolledStudent.id} is now available throughout the system.</p>
          </div>
          <div className="enrollment-success__actions">
            <Button variant="secondary" onClick={() => setEnrolledStudent(null)}>Enroll another</Button>
            <Button icon="eye" onClick={viewStudent}>View student record</Button>
          </div>
        </div>
      )}

      <div className="enroll-layout">
        <Card className="enroll-card">
          <div className="form-intro">
            <h2>Student information</h2>
            <p>Required fields are marked with an asterisk. Email is optional.</p>
          </div>
          <AddStudentForm key={formVersion} onSubmit={onSubmit} onSuccess={handleSuccess} onCancel={requestCancel} onDirtyChange={handleDirtyChange} />
        </Card>
        <aside className="enroll-guidance" aria-label="Enrollment guidance">
          <span className="enroll-guidance__icon"><Icon name="school" /></span>
          <h2>Assignment workflow</h2>
          <p>Sections are filtered by grade level. Existing advisers are selected automatically; unassigned teachers remain available for open sections.</p>
          <dl>
            <div><dt>Student details</dt><dd>Name and optional email</dd></div>
            <div><dt>Class placement</dt><dd>Grade, section, and adviser</dd></div>
            <div><dt>Record keeping</dt><dd>Saved transactionally with activity history</dd></div>
          </dl>
        </aside>
      </div>

      <ConfirmationDialog
        open={showDiscardDialog}
        title="Discard enrollment draft?"
        description="You have entered student information that has not been saved."
        confirmLabel="Discard changes"
        tone="warning"
        onClose={() => setShowDiscardDialog(false)}
        onConfirm={() => { setShowDiscardDialog(false); window.location.hash = 'students'; }}
      />
    </div>
  );
}

export default EnrollPage;
