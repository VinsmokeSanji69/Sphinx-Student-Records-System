import { useEffect, useMemo, useRef, useState } from 'react';
import { getActivities, getActivitySummary } from '../services/api';
import Badge from '../components/ui/Badge';
import Button, { IconButton } from '../components/ui/Button';
import Card from '../components/ui/Card';
import DataTable from '../components/ui/DataTable';
import Dialog from '../components/ui/Dialog';
import PageHeader from '../components/ui/PageHeader';
import Pagination from '../components/ui/Pagination';
import SearchInput from '../components/ui/SearchInput';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import Icon from '../components/ui/Icon';
import {
  ACTIVITY_META,
  activityMeta,
  changedFieldLabel,
  formatActivityTimestamp,
  validateDateRange,
} from '../utils/activity';

const initialPagination = { page: 1, limit: 10, total: 0, total_pages: 0 };
const summaryDefinitions = [
  { key: 'total_activities', label: 'Total Activities', icon: 'activity', tone: 'total' },
  { key: 'enrollment_activities', label: 'Student Enrollments', icon: 'enroll', tone: 'enrolled' },
  { key: 'update_activities', label: 'Student Updates', icon: 'edit', tone: 'updated' },
  { key: 'deletion_activities', label: 'Student Deletions', icon: 'trash', tone: 'deleted' },
];

function ActivitySummary({ summary }) {
  return (
    <section className="activity-stat-grid" aria-label="All recorded activity summary">
      {summaryDefinitions.map((definition) => (
        <Card className={`activity-stat-card activity-stat-card--${definition.tone}`} key={definition.key}>
          <span className="activity-stat-card__icon"><Icon name={definition.icon} /></span>
          <div>
            <p>{definition.label}</p>
            <strong>{summary[definition.key]}</strong>
            <span>All recorded history</span>
          </div>
        </Card>
      ))}
    </section>
  );
}

function ActivitySummarySkeleton() {
  return (
    <div className="activity-stat-grid activity-stat-grid--loading" role="status">
      <span className="sr-only">Loading activity summary</span>
      {Array.from({ length: 4 }, (_, index) => <span className="skeleton" key={index} />)}
    </div>
  );
}

function ActivityDetails({ activity }) {
  const meta = activityMeta(activity.activity_type);
  const snapshot = activity.student_snapshot;
  return (
    <>
      <div className="activity-details__event">
        <span className={`activity-event-icon activity-event-icon--${meta.modifier}`}><Icon name={meta.icon} /></span>
        <div><Badge tone={meta.tone}>{meta.label}</Badge><p>{activity.description}</p></div>
      </div>
      <dl className="activity-details">
        <div><dt>Activity ID</dt><dd>#{activity.id}</dd></div>
        <div><dt>Student record ID</dt><dd>#{activity.student_record_id}</dd></div>
        <div><dt>Student name</dt><dd>{snapshot.name}</dd></div>
        <div><dt>Recorded</dt><dd>{formatActivityTimestamp(activity.created_at)}</dd></div>
        <div><dt>Historical grade level</dt><dd>{snapshot.gradeLevel}</dd></div>
        <div><dt>Historical section</dt><dd>{snapshot.section}</dd></div>
        <div><dt>Historical class adviser</dt><dd>{snapshot.adviser}</dd></div>
        <div><dt>Record status</dt><dd>{activity.student_id === null ? 'Student record deleted' : 'Student record available'}</dd></div>
      </dl>
      <div className="activity-details__note">
        <Icon name="history" size={18} />
        <p>Class information reflects the historical snapshot recorded with this activity, not necessarily the student’s current assignment.</p>
      </div>
      {activity.changed_fields.length > 0 && (
        <div className="changed-fields">
          <h3>Changed fields</h3>
          <p>The activity stores the affected field names, not previous and new values.</p>
          <div>{activity.changed_fields.map((field) => <span key={field}>{changedFieldLabel(field)}</span>)}</div>
        </div>
      )}
    </>
  );
}

function ActivityPage() {
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState(null);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [type, setType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [activities, setActivities] = useState([]);
  const [pagination, setPagination] = useState(initialPagination);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [selectedActivity, setSelectedActivity] = useState(null);
  const requestId = useRef(0);

  const dateError = useMemo(() => validateDateRange(startDate, endDate), [endDate, startDate]);
  const filtered = Boolean(debouncedSearch || type || startDate || endDate);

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
    getActivitySummary()
      .then((data) => {
        if (!cancelled) { setSummary(data); setSummaryError(null); }
      })
      .catch((requestError) => {
        if (!cancelled) setSummaryError(requestError.message);
      });
    return () => { cancelled = true; };
  }, [refreshVersion]);

  useEffect(() => {
    if (dateError) return undefined;
    const controller = new AbortController();
    const currentRequest = requestId.current + 1;
    requestId.current = currentRequest;
    Promise.resolve().then(() => {
      if (requestId.current === currentRequest) { setLoading(true); setError(null); }
    });
    getActivities({
      search: debouncedSearch,
      type,
      start_date: startDate,
      end_date: endDate,
      page,
      limit,
    }, { signal: controller.signal })
      .then((response) => {
        if (requestId.current !== currentRequest) return;
        if (response.data.length === 0 && page > 1 && response.pagination.total_pages < page) {
          setPage(Math.max(1, response.pagination.total_pages));
          return;
        }
        setActivities(response.data);
        setPagination(response.pagination);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError' && requestId.current === currentRequest) setError(requestError.message);
      })
      .finally(() => {
        if (requestId.current === currentRequest) setLoading(false);
      });
    return () => controller.abort();
  }, [dateError, debouncedSearch, endDate, limit, page, refreshVersion, startDate, type]);

  useEffect(() => {
    const refresh = () => setRefreshVersion((version) => version + 1);
    window.addEventListener('student-data-changed', refresh);
    return () => window.removeEventListener('student-data-changed', refresh);
  }, []);

  const refresh = () => {
    setSummary(null);
    setSummaryError(null);
    setError(null);
    setRefreshVersion((version) => version + 1);
  };

  const clearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setType('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const viewStudent = () => {
    window.sessionStorage.setItem('sphinx-open-student', String(selectedActivity.student_id));
    window.location.hash = 'students';
  };

  return (
    <div className="page page--activities">
      <PageHeader
        eyebrow="Audit trail"
        title="Activity Log"
        description="Review database-backed enrollment, update, and deletion history."
        actions={<Button icon="refresh" variant="secondary" onClick={refresh}>Refresh</Button>}
      />

      {summary && <ActivitySummary summary={summary} />}
      {!summary && !summaryError && <ActivitySummarySkeleton />}
      {summaryError && (
        <div className="records-options-error" role="alert">
          <span>Activity totals could not be loaded. {summaryError}</span>
          <Button variant="secondary" onClick={refresh}>Retry summary</Button>
        </div>
      )}

      <Card className="activity-records-card">
        <div className="records-toolbar activity-toolbar">
          <SearchInput value={searchInput} onChange={setSearchInput} placeholder="Search student, record ID, or description" label="Search activity history" />
          <p className="records-count" aria-live="polite"><strong>{pagination.total}</strong> matching {pagination.total === 1 ? 'activity' : 'activities'}</p>
        </div>
        <div className="activity-filters" aria-label="Activity history filters">
          <label>
            <span>Activity type</span>
            <select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }}>
              <option value="">All activity types</option>
              {Object.entries(ACTIVITY_META).map(([value, meta]) => <option value={value} key={value}>{meta.label}</option>)}
            </select>
          </label>
          <label htmlFor="activity-start-date"><span>Start date</span><input id="activity-start-date" type="date" value={startDate} max={endDate || undefined} aria-invalid={Boolean(dateError)} aria-describedby={dateError ? 'activity-date-error' : undefined} aria-errormessage={dateError ? 'activity-date-error' : undefined} onChange={(event) => { setStartDate(event.target.value); setPage(1); }} /></label>
          <label htmlFor="activity-end-date"><span>End date</span><input id="activity-end-date" type="date" value={endDate} min={startDate || undefined} aria-invalid={Boolean(dateError)} aria-describedby={dateError ? 'activity-date-error' : undefined} aria-errormessage={dateError ? 'activity-date-error' : undefined} onChange={(event) => { setEndDate(event.target.value); setPage(1); }} /></label>
          <Button type="button" variant="secondary" icon="refresh" disabled={!filtered} onClick={clearFilters}>Clear filters</Button>
        </div>
        {dateError && <p className="filter-validation-error" id="activity-date-error" role="alert"><Icon name="alert" size={18} />{dateError}</p>}

        {loading && !dateError && <LoadingState label="Loading activity history" rows={5} />}
        {error && !loading && !dateError && <ErrorState title="Activity history unavailable" message={error} onRetry={() => setRefreshVersion((version) => version + 1)} />}
        {!loading && !error && !dateError && activities.length === 0 && (
          <EmptyState
            title={filtered ? 'No matching activities' : 'No activity recorded'}
            message={filtered ? 'Adjust or clear the active filters and try again.' : 'Successful enrollment, update, and deletion events will appear here.'}
            action={filtered ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button> : undefined}
          />
        )}
        {!loading && !error && !dateError && activities.length > 0 && (
          <>
            <DataTable label="Activity history">
              <thead><tr><th scope="col">Activity</th><th scope="col">Student</th><th scope="col">Record ID</th><th scope="col">Recorded</th><th scope="col"><span className="sr-only">Details</span></th></tr></thead>
              <tbody>
                {activities.map((activity) => {
                  const meta = activityMeta(activity.activity_type);
                  const deleted = activity.student_id === null;
                  return (
                    <tr key={activity.id}>
                      <td data-label="Activity">
                        <div className="activity-event">
                          <span className={`activity-event-icon activity-event-icon--${meta.modifier}`}><Icon name={meta.icon} size={17} /></span>
                          <div><Badge tone={meta.tone}>{meta.shortLabel}</Badge><p>{activity.description}</p></div>
                        </div>
                      </td>
                      <td data-label="Student"><strong className="activity-student-name">{activity.student_snapshot.name}</strong>{deleted && <span className="record-deleted-label">Record deleted</span>}</td>
                      <td data-label="Record ID"><span className="student-id">#{activity.student_record_id}</span></td>
                      <td data-label="Recorded"><time dateTime={activity.created_at}>{formatActivityTimestamp(activity.created_at)}</time></td>
                      <td data-label="Details"><IconButton icon="eye" label={`View activity #${activity.id}`} onClick={() => setSelectedActivity(activity)} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
            <Pagination
              page={pagination.page}
              totalPages={pagination.total_pages}
              total={pagination.total}
              limit={pagination.limit}
              ariaLabel="Activity history pagination"
              pageSizeId="activities-per-page"
              onPageChange={setPage}
              onLimitChange={(value) => { setLimit(value); setPage(1); }}
            />
          </>
        )}
      </Card>

      <Dialog
        open={Boolean(selectedActivity)}
        title="Activity details"
        description="Persisted historical information captured when the event occurred."
        onClose={() => setSelectedActivity(null)}
        className="dialog--activity"
        footer={selectedActivity && (
          <>
            <Button variant="secondary" onClick={() => setSelectedActivity(null)}>Close</Button>
            {selectedActivity.student_id !== null && <Button icon="eye" onClick={viewStudent}>View Student Record</Button>}
          </>
        )}
      >
        {selectedActivity && <ActivityDetails activity={selectedActivity} />}
      </Dialog>
    </div>
  );
}

export default ActivityPage;
