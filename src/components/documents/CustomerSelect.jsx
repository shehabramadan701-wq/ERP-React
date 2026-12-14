// Customers grouped the way the business thinks of them: companies on terms, walk-in individuals.
export function CustomerSelect({ customers, value, onChange, ...rest }) {
  const group = (type) => customers?.filter((c) => (type === 'company' ? c.type === 'company' : c.type !== 'company')) ?? []
  return (
    <select className="control" value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      <option value="">اختر عميلًا</option>
      <optgroup label="شركات">
        {group('company').map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </optgroup>
      <optgroup label="أفراد">
        {group('individual').map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </optgroup>
    </select>
  )
}
