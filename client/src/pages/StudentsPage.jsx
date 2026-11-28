import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import StudentForm from '../components/StudentForm';
import Button, { IconButton } from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmationDialog from '../components/ui/ConfirmationDialog';
import DataTable from '../components/ui/DataTable';
import Dialog from '../components/ui/Dialog';
import PageHeader from '../components/ui/PageHeader';
import Pagination from '../components/ui/Pagination';
import SearchInput from '../components/ui/SearchInput';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import Toast from '../components/ui/Toast';
import Icon from '../components/ui/Icon';
import { deleteStudent, getAllSections, getAllTeachers, getStudentById, getStudents, updateStudent } from '../services/api';
import { formatCalendarDate } from '../utils/dashboard';
import { getGradeLevels, getSectionsForGrade } from '../utils/enrollmentOptions';

const initialPagination = { page: 1, limit: 10, total: 0, total_pages: 0 };

function SortableHeader({ field, label, activeField, direction, onSort }) {
  const active = field === activeField;
  return (
    <th scope="col" aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button className="sort-button" type="button" onClick={() => onSort(field)}>
        <span>{label}</span>
        <Icon name="sort" size={15} className={`sort-button__indicator ${active ? `sort-button__indicator--active sort-button__indicator--${direction}` : ''}`} />
      </button>
    </th>
  );
}

function StudentDetails({ student }) {
  const details = [
    ['Student ID', `#${student.id}`],
    ['Full name', student.name],
    ['Grade level', student.grade_level],
    ['Section', student.section],
    ['Class adviser', student.adviser],
    ['Email address', student.email || 'Not provided'],
    ['Enrollment date', formatCalendarDate(student.date_enrolled)],
  ];
  return (
    <dl className="student-details">
      {details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

function StudentsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [grade, setGrade] = useState('');
  const [section, setSection] = useState('');
  const [adviser, setAdviser] = useState('');
  const [sortField, setSortField] = useState('id');
  const [sortDirection, setSortDirection] = useState('asc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState(initialPagination);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const requestId = useRef(0);

  const [sections, setSections] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [optionsError, setOptionsError] = useState(null);
  const [optionsVersion, setOptionsVersion] = useState(0);

  const [detailId, setDetailId] = useState(() => window.sessionStorage.getItem('sphinx-open-student'));
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(() => Boolean(window.sessionStorage.getItem('sphinx-open-student')));
  const [detailError, setDetailError] = useState(null);
  const [editingStudent, setEditingStudent] = useState(null);
  const [editDirty, setEditDirty] = useState(false);
  const [showEditDiscardDialog, setShowEditDiscardDialog] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [toast, setToast] = useState(null);
  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    const nextSearch = searchInput.trim();
    if (nextSearch === debouncedSearch) return undefined;
    const timer = window.setTimeout(() => {
      setDebouncedSearch(nextSearch);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [debouncedSearch, searchInput]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getAllSections(), getAllTeachers()])
      .then(([sectionData, teacherData]) => {
        if (!cancelled) { setSections(sectionData); setTeachers(teacherData); }
      })
      .catch((requestError) => {
        if (!cancelled) setOptionsError(requestError.message);
      });
    return () => { cancelled = true; };
  }, [optionsVersion]);

  useEffect(() => {
    const controller = new AbortController();
    const currentRequest = requestId.current + 1;
    requestId.current = currentRequest;
    Promise.resolve().then(() => {
      if (requestId.current === currentRequest) { setLoading(true); setError(null); }
    });
    getStudents({
      search: debouncedSearch,
      grade_level: grade,
      section,
      adviser,
      sort: sortField,
      direction: sortDirection,
      page,
      limit,
    }, { signal: controller.signal })
      .then((response) => {
        if (requestId.current === currentRequest) {
          if (response.data.length === 0 && page > 1 && response.pagination.total_pages < page) {
            setPage(Math.max(1, response.pagination.total_pages));
            return;
          }
          setRecords(response.data);
          setPagination(response.pagination);
        }
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError' && requestId.current === currentRequest) setError(requestError.message);
      })
      .finally(() => {
        if (requestId.current === currentRequest) setLoading(false);
      });
    return () => controller.abort();
  }, [adviser, debouncedSearch, grade, limit, page, refreshVersion, section, sortDirection, sortField]);

  useEffect(() => {
    const refresh = () => setRefreshVersion((version) => version + 1);
    window.addEventListener('student-data-changed', refresh);
    return () => window.removeEventListener('student-data-changed', refresh);
  }, []);

  useEffect(() => {
    if (!detailId) return undefined;
    let cancelled = false;
    getStudentById(detailId)
      .then((student) => { if (!cancelled) setDetail(student); })
      .catch((requestError) => { if (!cancelled) setDetailError(requestError.message); })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [detailId]);

  useEffect(() => {
    if (window.sessionStorage.getItem('sphinx-open-student')) {
      window.sessionStorage.removeItem('sphinx-open-student');
    }
  }, []);

  useEffect(() => {
    if (!editDirty) return undefined;
    const protectUnsavedEdit = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protectUnsavedEdit);
    return () => window.removeEventListener('beforeunload', protectUnsavedEdit);
  }, [editDirty]);

  const gradeLevels = useMemo(() => getGradeLevels(sections), [sections]);
  const availableSections = useMemo(() => grade ? getSectionsForGrade(sections, grade) : sections, [grade, sections]);
  const adviserOptions = useMemo(() => {
    const assigned = teachers.filter((teacher) => teacher.assigned_section);
    return section ? assigned.filter((teacher) => teacher.assigned_section === section) : assigned;
  }, [section, teachers]);
  const filtered = Boolean(debouncedSearch || grade || section || adviser);

  const clearFilters = () => {
    setSearchInput(''); setDebouncedSearch(''); setGrade(''); setSection(''); setAdviser(''); setPage(1);
  };

  const handleSort = (field) => {
    if (field === sortField) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDirection('asc'); }
    setPage(1);
  };

  const openDetails = (id) => { setDetail(null); setDetailError(null); setDetailLoading(true); setDetailId(id); };
  const closeDetails = () => { setDetailId(null); setDetail(null); setDetailError(null); setDetailLoading(false); };
  const beginEdit = (student) => { closeDetails(); setEditDirty(false); setEditingStudent(student); };
  const beginDelete = (student) => { closeDetails(); setDeleteError(null); setDeleteTarget(student); };
  const requestCloseEdit = () => {
    if (editDirty) setShowEditDiscardDialog(true);
    else setEditingStudent(null);
  };

  const handleUpdate = (payload) => updateStudent(editingStudent.id, payload);
  const handleUpdateSuccess = (student) => {
    setEditDirty(false);
    setEditingStudent(null);
    openDetails(student.id);
    setToast({ tone: 'success', message: `${student.name} was updated successfully.` });
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteStudent(deleteTarget.id);
      setToast({ tone: 'success', message: `${deleteTarget.name} was deleted successfully.` });
      setDeleteTarget(null);
      if (records.length === 1 && page > 1) setPage((current) => current - 1);
    } catch (requestError) {
      setDeleteError(requestError.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page page--students">
      <PageHeader eyebrow="Records" title="Student Records" description="Search, review, and manage the current enrolled-student directory." actions={<a className="button button--primary" href="#enroll"><span>＋</span><span>Enroll Student</span></a>} />

      <Card className="records-card records-card--managed">
        <div className="records-toolbar records-toolbar--managed">
          <SearchInput value={searchInput} onChange={setSearchInput} placeholder="Search name, class, adviser, or email" label="Search student records" />
          <p className="records-count" aria-live="polite"><strong>{pagination.total}</strong> {pagination.total === 1 ? 'student' : 'students'} found</p>
        </div>

        <div className="records-filters" aria-label="Student record filters">
          <label><span>Grade level</span><select value={grade} onChange={(event) => { setGrade(event.target.value); setSection(''); setAdviser(''); setPage(1); }}><option value="">All grades</option>{gradeLevels.map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
          <label><span>Section</span><select value={section} onChange={(event) => { setSection(event.target.value); setAdviser(''); setPage(1); }}><option value="">All sections</option>{availableSections.map((value) => <option value={value.name} key={value.id}>{value.name}</option>)}</select></label>
          <label><span>Class adviser</span><select value={adviser} onChange={(event) => { setAdviser(event.target.value); setPage(1); }}><option value="">All advisers</option>{adviserOptions.map((value) => <option value={value.name} key={value.id}>{value.name}</option>)}</select></label>
          <Button type="button" variant="secondary" icon="refresh" disabled={!filtered} onClick={clearFilters}>Clear filters</Button>
        </div>

        {optionsError && <div className="records-options-error" role="alert"><span>Some filter options could not be loaded. {optionsError}</span><Button variant="secondary" onClick={() => { setOptionsError(null); setOptionsVersion((value) => value + 1); }}>Retry</Button></div>}
        {loading && <LoadingState label="Loading student records" rows={5} />}
        {error && !loading && <ErrorState title="Student records unavailable" message={error} onRetry={() => setRefreshVersion((value) => value + 1)} />}
        {!loading && !error && records.length === 0 && (
          <EmptyState title={filtered ? 'No matching students' : 'No students enrolled'} message={filtered ? 'Adjust or clear the active filters and try again.' : 'Enroll a student to create the first record.'} action={filtered ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button> : <Button onClick={() => { window.location.hash = 'enroll'; }}>Enroll Student</Button>} />
        )}
        {!loading && !error && records.length > 0 && (
          <>
            <DataTable label="Student records">
              <thead><tr>
                <SortableHeader field="id" label="ID" activeField={sortField} direction={sortDirection} onSort={handleSort} />
                <SortableHeader field="name" label="Student name" activeField={sortField} direction={sortDirection} onSort={handleSort} />
                <SortableHeader field="grade_level" label="Grade" activeField={sortField} direction={sortDirection} onSort={handleSort} />
                <SortableHeader field="section" label="Section" activeField={sortField} direction={sortDirection} onSort={handleSort} />
                <SortableHeader field="adviser" label="Class adviser" activeField={sortField} direction={sortDirection} onSort={handleSort} />
                <SortableHeader field="date_enrolled" label="Enrolled" activeField={sortField} direction={sortDirection} onSort={handleSort} />
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>{records.map((student) => (
                <tr key={student.id}>
                  <td data-label="Student ID"><span className="student-id">#{student.id}</span></td>
                  <td data-label="Student name"><button className="student-name-button" type="button" onClick={() => openDetails(student.id)}>{student.name}</button></td>
                  <td data-label="Grade">{student.grade_level}</td>
                  <td data-label="Section">{student.section}</td>
                  <td data-label="Class adviser">{student.adviser}</td>
                  <td data-label="Enrolled"><time dateTime={student.date_enrolled}>{formatCalendarDate(student.date_enrolled)}</time></td>
                  <td data-label="Actions"><div className="row-actions"><IconButton icon="eye" label={`View ${student.name}`} onClick={() => openDetails(student.id)} /><IconButton icon="edit" label={`Edit ${student.name}`} onClick={() => beginEdit(student)} /><IconButton icon="trash" label={`Delete ${student.name}`} className="icon-button--danger" onClick={() => beginDelete(student)} /></div></td>
                </tr>
              ))}</tbody>
            </DataTable>
            <Pagination page={pagination.page} totalPages={pagination.total_pages} total={pagination.total} limit={pagination.limit} onPageChange={setPage} onLimitChange={(value) => { setLimit(value); setPage(1); }} />
          </>
        )}
      </Card>

      <Dialog open={Boolean(detailId)} title="Student details" description="Complete enrollment and class assignment information." onClose={closeDetails} className="dialog--details" footer={detail ? <><Button variant="secondary" onClick={closeDetails}>Close</Button><Button variant="danger" icon="trash" onClick={() => beginDelete(detail)}>Delete</Button><Button icon="edit" onClick={() => beginEdit(detail)}>Edit Student</Button></> : <Button variant="secondary" onClick={closeDetails}>Close</Button>}>
        {detailLoading && <LoadingState label="Loading student details" rows={4} />}
        {detailError && !detailLoading && <ErrorState title="Student details unavailable" message={detailError} onRetry={() => openDetails(detailId)} />}
        {detail && !detailLoading && <StudentDetails student={detail} />}
      </Dialog>

      <Dialog open={Boolean(editingStudent)} title="Edit student" description={editingStudent ? `Update the enrollment information for ${editingStudent.name}.` : ''} onClose={requestCloseEdit} className="dialog--form">
        {editingStudent && <StudentForm key={editingStudent.id} mode="edit" initialStudent={editingStudent} onSubmit={handleUpdate} onSuccess={handleUpdateSuccess} onCancel={requestCloseEdit} onDirtyChange={setEditDirty} />}
      </Dialog>

      <ConfirmationDialog open={Boolean(deleteTarget)} title={deleteTarget ? `Delete ${deleteTarget.name}?` : 'Delete student?'} description={deleteTarget ? `Student record #${deleteTarget.id} will be permanently removed. Historical activity records will remain available.` : ''} confirmLabel="Delete student" busy={deleting} error={deleteError} onClose={() => { if (!deleting) { setDeleteTarget(null); setDeleteError(null); } }} onConfirm={handleDelete} />
      <ConfirmationDialog
        open={showEditDiscardDialog}
        title="Discard student changes?"
        description="The changes in this student record have not been saved."
        confirmLabel="Discard changes"
        tone="warning"
        onClose={() => setShowEditDiscardDialog(false)}
        onConfirm={() => { setShowEditDiscardDialog(false); setEditDirty(false); setEditingStudent(null); }}
      />
      <Toast message={toast?.message} tone={toast?.tone} onDismiss={dismissToast} />
    </div>
  );
}

export default StudentsPage;
