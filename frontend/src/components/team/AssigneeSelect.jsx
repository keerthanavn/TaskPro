import { Select } from "antd";

// Only people who have joined the team can be given tasks
function AssigneeSelect({ members, value, onChange, ...rest }) {
  return (
    <Select
      allowClear
      placeholder="Unassigned"
      value={value || undefined}
      onChange={(next) => onChange?.(next || null)}
      options={members
        .filter((member) => member.status === "active")
        .map((member) => ({ value: member.user_id, label: member.name }))}
      {...rest}
    />
  );
}

export default AssigneeSelect;
