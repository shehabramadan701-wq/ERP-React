import { EmptyState } from './EmptyState'

/**
 * columns: [{ key, header, render?(row), align?: 'end', className? }]
 * Keeps the previous rows visible (dimmed) while a new page or filter loads.
 */
export function DataTable({ columns, rows, isLoading, isFetching, rowKey = 'id', empty, onRowClick, skeletonRows = 8 }) {
  return (
    <div className="overflow-x-auto">
      <table className={`table ${isFetching && !isLoading ? 'is-refetching' : ''}`}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`${c.align === 'end' ? 'cell-end' : ''} ${c.className ?? ''}`} scope="col">
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            Array.from({ length: skeletonRows }, (_, i) => (
              <tr key={i} aria-hidden="true">
                {columns.map((c, j) => (
                  <td key={c.key}>
                    <div className="skeleton h-3.5" style={{ width: j === 0 ? '70%' : `${35 + ((i * 7 + j * 13) % 40)}%` }} />
                  </td>
                ))}
              </tr>
            ))
          ) : rows?.length ? (
            rows.map((row) => (
              <tr
                key={row[rowKey]}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={onRowClick ? 'cursor-pointer' : undefined}
              >
                {columns.map((c) => (
                  <td key={c.key} className={`${c.align === 'end' ? 'cell-end' : ''} ${c.className ?? ''}`}>
                    {c.render ? c.render(row) : row[c.key]}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className="!p-0">
                {empty ?? <EmptyState title="لا توجد نتائج" description="غيّر كلمات البحث أو امسح الفلاتر." />}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
