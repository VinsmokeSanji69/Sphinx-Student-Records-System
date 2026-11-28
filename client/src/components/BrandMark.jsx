function BrandMark({ compact = false }) {
  return (
    <div className={`brand ${compact ? 'brand--compact' : ''}`.trim()}>
      <span className="brand__mark" aria-hidden="true">
        <svg viewBox="0 0 44 44" fill="none">
          <path d="M22 3 38 9v11c0 10.1-6.6 17.1-16 21-9.4-3.9-16-10.9-16-21V9l16-6Z" />
          <path d="M14.5 16.5c2.1-3 4.9-4.5 8.3-4.5 3.3 0 5.6 1.5 6.7 4-1.8-1.1-3.7-1.4-5.8-.8-2.4.8-3.5 2.3-3.2 4.5.3 2 2 3.1 4.8 3.3 3.3.2 5.2 1.9 5.2 4.7 0 2.7-1.8 4.7-5.4 5.8-4 1.2-7.8.3-11.1-2.8 2.6 1 5.1 1.1 7.4.2 2.2-.8 3.3-2.1 3.1-3.9-.2-1.6-1.5-2.6-4-2.9-4.4-.5-6.6-2.5-6.6-5.8 0-.6.2-1.2.6-1.8Z" />
        </svg>
      </span>
      <span className="brand__copy">
        <strong>Sphinx Highschool</strong>
        <small>Student Records</small>
      </span>
    </div>
  );
}

export default BrandMark;
