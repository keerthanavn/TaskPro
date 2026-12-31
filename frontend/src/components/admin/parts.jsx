import { Alert, Spin } from "antd";

export function Head({ title, note, children }) {
  return (
    <div className="tp-admin-head">
      <div>
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      <div className="tp-admin-actions">{children}</div>
    </div>
  );
}

// The cards are buttons: the chosen one turns blue and decides what is shown below
export function Stats({ items, selected, onSelect }) {
  return (
    <div className="tp-stats">
      {items.map(([key, label, value, hint]) => (
        <button
          type="button"
          className={selected === key ? "tp-stat on" : "tp-stat"}
          aria-pressed={selected === key}
          onClick={() => onSelect(key)}
          key={key}
        >
          <span>{label}</span>
          <strong>{value}</strong>
          {hint && <small>{hint}</small>}
        </button>
      ))}
    </div>
  );
}

// One series, so no legend: the panel title says what is counted
export function Bars({ items }) {
  const top = Math.max(1, ...items.map((item) => item.count));

  return (
    <div className="tp-bars">
      {items.map(({ label, count }) => (
        <div key={label} title={`${label}: ${count}`}>
          <b>{count}</b>
          <i style={{ height: `${(count / top) * 75}%` }} />
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

export function Loading({ error }) {
  return error ? <Alert type="error" message={error} showIcon /> : <Spin size="large" />;
}

export const Chip = ({ tone = "", children }) => <span className={`tp-chip ${tone}`}>{children}</span>;
