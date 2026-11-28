import Icon from './Icon';

function Pagination({ page, totalPages, total, limit, onPageChange, onLimitChange, ariaLabel = 'Student records pagination', pageSizeId = 'records-per-page' }) {
  return (
    <nav className="pagination" aria-label={ariaLabel}>
      <div className="pagination__limit">
        <label htmlFor={pageSizeId}>Rows per page</label>
        <select id={pageSizeId} value={limit} onChange={(event) => onLimitChange(Number(event.target.value))}>
          {[5, 10, 20].map((value) => <option value={value} key={value}>{value}</option>)}
        </select>
      </div>
      <p><strong>{total}</strong> matching {total === 1 ? 'record' : 'records'}</p>
      <div className="pagination__controls">
        <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}><Icon name="chevronLeft" size={18} /></button>
        <span>Page <strong>{page}</strong> of <strong>{Math.max(totalPages, 1)}</strong></span>
        <button type="button" aria-label="Next page" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}><Icon name="chevronRight" size={18} /></button>
      </div>
    </nav>
  );
}

export default Pagination;
