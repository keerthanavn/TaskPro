import { useState } from "react";

import { Button, DatePicker, Input, Select, message } from "antd";
import dayjs from "dayjs";

const options = (values) => values.map((value) => ({ label: value, value }));
const PRIORITIES = options(["High", "Medium", "Low"]);
const STATUSES = options(["Pending", "In Progress", "Completed"]);

// One labelled form for both a new subtask and editing one
function SubtaskForm({
  subtask,
  members,
  statusOnly,
  saving,
  onSave,
  onCancel,
}) {
  const [title, setTitle] = useState(subtask?.title || "");
  const [dueDate, setDueDate] = useState(subtask?.due_date || null);
  const [priority, setPriority] = useState(subtask?.priority || "Medium");
  const [status, setStatus] = useState(subtask?.status || "Pending");
  const [assignee, setAssignee] = useState(subtask?.assignee_id || null);

  const save = () => {
    const name = title.trim();

    if (name.length < 2) {
      message.warning("Enter a subtask name of at least 2 characters");
      return;
    }

    const values = { title: name, due_date: dueDate, priority };
    if (subtask) values.status = status;
    if (members.length) values.assignee_id = assignee;
    onSave(statusOnly ? { status } : values);
  };

  return (
    <div className="tp-sub-form">
      <label className="tp-wide">
        <span>Subtask name</span>
        <Input
          autoFocus
          value={title}
          maxLength={200}
          disabled={statusOnly}
          placeholder="What needs to be done?"
          onChange={(event) => setTitle(event.target.value)}
          onPressEnter={save}
        />
      </label>

      <label>
        <span>Due date</span>
        <DatePicker
          value={dueDate ? dayjs(dueDate) : null}
          disabled={statusOnly}
          onChange={(value) =>
            setDueDate(value ? value.format("YYYY-MM-DD") : null)
          }
        />
      </label>

      <label>
        <span>Priority</span>
        <Select
          value={priority}
          disabled={statusOnly}
          options={PRIORITIES}
          onChange={setPriority}
          aria-label="Priority"
        />
      </label>

      {subtask && (
        <label>
          <span>Status</span>
          <Select
            value={status}
            options={STATUSES}
            onChange={setStatus}
            aria-label="Status"
          />
        </label>
      )}

      {members.length > 0 && (
        <label>
          <span>Assigned to</span>
          <Select
            value={assignee || undefined}
            placeholder="No one yet"
            allowClear
            options={members.map((member) => ({
              label: member.name,
              value: member.user_id,
            }))}
            onChange={(value) => setAssignee(value || null)}
            aria-label="Assigned to"
          />
        </label>
      )}

      <div className="tp-wide tp-sub-form-actions">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="primary" loading={saving} onClick={save}>
          {subtask ? "Save changes" : "Add subtask"}
        </Button>
      </div>
    </div>
  );
}

export default SubtaskForm;
