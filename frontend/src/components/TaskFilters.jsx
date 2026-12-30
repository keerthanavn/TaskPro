import { Segmented, Select } from "antd";

import { PRIORITIES, STATUSES, toOptions } from "./chat/taskDisplay";

// Status, category and priority filters for a task list
function TaskFilters({ value, onChange, categories }) {
  const set = (changes) => onChange({ ...value, ...changes });

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 10,
        justifyContent: "space-between",
        alignItems: "center",
        width: "100%",
      }}
    >
      <div style={{ maxWidth: "100%", overflowX: "auto" }}>
        <Segmented
          size="large"
          options={["All", ...STATUSES]}
          value={value.status}
          onChange={(status) => set({ status })}
        />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Select
          aria-label="Filter by category"
          value={value.category}
          onChange={(category) => set({ category })}
          style={{ minWidth: 170 }}
          options={[
            { value: "All", label: "Category: All" },
            ...categories.map((item) => ({ value: item._id, label: item.name })),
          ]}
        />
        <Select
          aria-label="Filter by priority"
          value={value.priority}
          onChange={(priority) => set({ priority })}
          style={{ minWidth: 150 }}
          options={[{ value: "All", label: "Priority: All" }, ...toOptions(PRIORITIES)]}
        />
      </div>
    </div>
  );
}

export default TaskFilters;
