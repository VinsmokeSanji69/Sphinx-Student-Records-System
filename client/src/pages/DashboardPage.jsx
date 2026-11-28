import { useEffect, useMemo, useState } from 'react';
import { getDashboardOverview } from '../services/api';
import Card from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import { EmptyState, ErrorState } from '../components/ui/States';
import Icon from '../components/ui/Icon';
import { formatCalendarDate, formatTimestamp } from '../utils/dashboard';
import { ACTIVITY_META } from '../utils/activity';

const statDefinitions = [
  { key: 'total_enrolled_students', label: 'Total Students', icon: 'students', detail: (summary) => `${summary.represented_grade_levels} grade levels represented` },
  { key: 'total_configured_grade_levels', label: 'Grade Levels', icon: 'book', detail: (summary) => `${summary.represented_grade_levels} of ${summary.total_configured_grade_levels} represented` },
  { key: 'total_configured_sections', label: 'Sections', icon: 'school', detail: (summary) => `${summary.sections_with_enrolled_students} of ${summary.total_configured_sections} contain students` },
  { key: 'total_teachers', label: 'Teachers', icon: 'teacher', detail: (summary) => `${summary.assigned_class_advisers} assigned · ${summary.available_teachers} available` },
];

function DashboardSkeleton() {
  return (
    <div className="dashboard-skeleton" role="status" aria-live="polite">
      <span className="sr-only">Loading dashboard overview</span>
      <div className="dashboard-skeleton__stats">
        {Array.from({ length: 4 }, (_, index) => <span className="skeleton" key={index} />)}
      </div>
      <div className="dashboard-skeleton__panels"><span className="skeleton" /><span className="skeleton" /></div>
    </div>
  );
}

function PanelHeading({ eyebrow, title, description, action }) {
  return (
    <div className="panel-heading">
      <div>
        {eyebrow && <p className="panel-heading__eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
        {description && <p className="panel-heading__description">{description}</p>}
      </div>
      {action}
    </div>
  );
}

function EnrollmentChart({ grades }) {
  const largestCount = Math.max(1, ...grades.map((grade) => grade.student_count));
  const totalStudents = grades.reduce((sum, grade) => sum + grade.student_count, 0);

  if (grades.length === 0) {
    return <EmptyState headingLevel="h3" title="No grade levels configured" message="Configured grade levels will appear here when sections are available." />;
  }

  return (
    <div className="grade-chart" role="list" aria-label={`Enrollment by grade level. ${totalStudents} students across ${grades.length} configured grade levels.`}>
      <div className="grade-chart__scale" aria-hidden="true"><span>Students</span><span>{largestCount}</span></div>
      <div className="grade-chart__plot">
        {grades.map((grade) => {
          const width = (grade.student_count / largestCount) * 100;
          return (
            <div className="grade-chart__row" role="listitem" key={grade.grade_level}>
              <span className="grade-chart__label">{grade.grade_level}</span>
              <div className="grade-chart__track" aria-hidden="true">
                <span className={`grade-chart__bar ${grade.student_count === 0 ? 'grade-chart__bar--empty' : ''}`} style={{ '--bar-width': `${width}%` }} />
              </div>
              <strong>{grade.student_count}</strong>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AdviserAllocation({ summary }) {
  const total = summary.total_teachers;
  const assigned = summary.assigned_class_advisers;
  const available = summary.available_teachers;
  const assignedAngle = total > 0 ? (assigned / total) * 360 : 0;

  return (
    <div className="adviser-allocation">
      <div
        className={`donut-chart ${total === 0 ? 'donut-chart--empty' : ''}`}
        style={{ '--assigned-angle': `${assignedAngle}deg` }}
        role="img"
        aria-label={total === 0 ? 'No teachers configured' : `${assigned} assigned class advisers and ${available} available teachers out of ${total} total teachers`}
      >
        <div className="donut-chart__center"><strong>{total}</strong><span>Total</span></div>
      </div>
      <dl className="allocation-legend">
        <div><dt><span className="legend-swatch legend-swatch--assigned" />Assigned advisers</dt><dd>{assigned}</dd></div>
        <div><dt><span className="legend-swatch legend-swatch--available" />Available teachers</dt><dd>{available}</dd></div>
      </dl>
    </div>
  );
}

function SectionOverview({ sections, grades }) {
  const [selectedGrade, setSelectedGrade] = useState('all');
  const visibleSections = selectedGrade === 'all' ? sections : sections.filter((section) => section.grade_level === selectedGrade);

  return (
    <>
      <div className="section-filters" aria-label="Filter sections by grade level">
        <button type="button" aria-pressed={selectedGrade === 'all'} onClick={() => setSelectedGrade('all')}>All grades</button>
        {grades.map((grade) => (
          <button type="button" aria-pressed={selectedGrade === grade.grade_level} key={grade.grade_level} onClick={() => setSelectedGrade(grade.grade_level)}>{grade.grade_level}</button>
        ))}
      </div>
      {visibleSections.length === 0 ? (
        <EmptyState headingLevel="h3" title="No sections configured" message="Sections will appear here once configured." />
      ) : (
        <div className="section-grid">
          {visibleSections.map((section) => (
            <article className="section-tile" key={section.section_id}>
              <div><strong>{section.section}</strong><span>{section.grade_level}</span></div>
              <p><strong>{section.student_count}</strong><span>{section.student_count === 1 ? 'student' : 'students'}</span></p>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

function RecentEnrollments({ students }) {
  if (students.length === 0) {
    return <EmptyState headingLevel="h3" title="No enrollments yet" message="Newly enrolled students will appear here." />;
  }

  return (
    <div className="dashboard-table-wrap">
      <table className="dashboard-table">
        <thead><tr><th>Student</th><th>Class</th><th>Enrolled</th></tr></thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <td data-label="Student"><strong>{student.name}</strong></td>
              <td data-label="Class"><span>{student.grade_level}</span><small>{student.section}</small></td>
              <td data-label="Enrolled"><time dateTime={student.date_enrolled}>{formatCalendarDate(student.date_enrolled)}</time></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RecentActivities({ activities }) {
  if (activities.length === 0) {
    return <EmptyState headingLevel="h3" title="No activity recorded" message="Successful enrollments, updates, and deletions will appear here." />;
  }

  return (
    <ol className="dashboard-activity-list">
      {activities.map((activity) => {
        const type = ACTIVITY_META[activity.activity_type] || { label: 'Student activity', icon: 'activity', modifier: 'default' };
        return (
          <li key={activity.id}>
            <span className={`dashboard-activity-list__icon dashboard-activity-list__icon--${type.modifier}`}><Icon name={type.icon} size={17} /></span>
            <div><strong>{type.label}</strong><span>{activity.student_snapshot?.name || `Student record #${activity.student_record_id}`}</span></div>
            <time dateTime={activity.created_at}>{formatTimestamp(activity.created_at)}</time>
          </li>
        );
      })}
    </ol>
  );
}

function DashboardPage() {
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState(null);
  const [requestVersion, setRequestVersion] = useState(0);

  const refresh = () => {
    setOverview(null);
    setError(null);
    setRequestVersion((version) => version + 1);
  };

  useEffect(() => {
    let cancelled = false;
    getDashboardOverview()
      .then((data) => {
        if (!cancelled) { setOverview(data); setError(null); }
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      });
    return () => { cancelled = true; };
  }, [requestVersion]);

  useEffect(() => {
    const handleStudentDataChange = () => {
      setOverview(null);
      setError(null);
      setRequestVersion((version) => version + 1);
    };
    window.addEventListener('student-data-changed', handleStudentDataChange);
    return () => window.removeEventListener('student-data-changed', handleStudentDataChange);
  }, []);

  const gradeLevels = useMemo(() => overview?.enrollment_distribution.by_grade_level || [], [overview]);

  return (
    <div className="page page--dashboard">
      <PageHeader
        eyebrow="Academic overview"
        title="Dashboard"
        description="Monitor enrollment, teaching assignments, and recent student record activity."
        actions={<><Button icon="refresh" variant="secondary" onClick={refresh}>Refresh</Button><a className="button button--primary" href="#enroll"><Icon name="plus" size={18} /><span>Enroll Student</span></a></>}
      />

      {error && !overview && <ErrorState title="Dashboard unavailable" message={error} onRetry={refresh} />}
      {!overview && !error && <DashboardSkeleton />}

      {overview && (
        <div className="dashboard-content">
          <section className="stat-grid" aria-label="School summary">
            {statDefinitions.map((stat) => (
              <Card className="stat-card" key={stat.key}>
                <span className="stat-card__icon"><Icon name={stat.icon} /></span>
                <div><p className="stat-card__label">{stat.label}</p><p className="stat-card__value">{overview.summary[stat.key]}</p><p className="stat-card__detail">{stat.detail(overview.summary)}</p></div>
              </Card>
            ))}
          </section>

          <section className="dashboard-visual-grid" aria-label="Enrollment and adviser visualizations">
            <Card className="dashboard-panel dashboard-panel--enrollment">
              <PanelHeading eyebrow="Enrollment distribution" title="Students by grade level" description="All configured grade levels, including those without enrolled students." />
              <EnrollmentChart grades={gradeLevels} />
            </Card>
            <Card className="dashboard-panel dashboard-panel--advisers">
              <PanelHeading eyebrow="Teaching assignments" title="Class adviser allocation" description="Current assignment status across all teachers." />
              <AdviserAllocation summary={overview.summary} />
            </Card>
          </section>

          <Card className="dashboard-panel dashboard-panel--sections">
            <PanelHeading eyebrow="Section overview" title="Enrollment by section" description={`${overview.summary.sections_with_enrolled_students} of ${overview.summary.total_configured_sections} sections currently contain students.`} />
            <SectionOverview sections={overview.enrollment_distribution.by_section} grades={gradeLevels} />
          </Card>

          <section className="dashboard-detail-grid" aria-label="Recent records and activity">
            <Card className="dashboard-panel dashboard-panel--recent">
              <PanelHeading eyebrow="Latest records" title="Recent enrollments" action={<a className="panel-link" href="#students">View all students</a>} />
              <RecentEnrollments students={overview.recent_enrollments} />
            </Card>
            <Card className="dashboard-panel dashboard-panel--activity">
              <PanelHeading eyebrow="Audit trail" title="Recent activities" action={<a className="panel-link" href="#activities">View all activities</a>} />
              <RecentActivities activities={overview.recent_activities} />
            </Card>
          </section>
        </div>
      )}
    </div>
  );
}

export default DashboardPage;
