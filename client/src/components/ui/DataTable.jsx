function DataTable({ label, children }) {
  return (
    <div className="data-table-wrap">
      <table className="data-table" aria-label={label}>
        {children}
      </table>
    </div>
  );
}

export default DataTable;
