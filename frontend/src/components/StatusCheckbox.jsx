import { useState } from "react";
import { Checkbox, Spin, message } from "antd";

import { updateTask } from "../services/taskService";

// The status a task had before it was ticked. The database does not keep it,
// so it is remembered only until the page is reloaded.
const previousStatus = new Map();

// Tick to complete a task, untick to reopen it
function StatusCheckbox({ taskId, title, status, onChanged }) {
  const [saving, setSaving] = useState(false);
  const done = status === "Completed";

  const toggle = async () => {
    const next = done ? previousStatus.get(taskId) || "Pending" : "Completed";
    const formData = new FormData();
    formData.append("status_value", next);
    setSaving(true);

    try {
      const { task } = await updateTask(taskId, formData);
      if (!done) previousStatus.set(taskId, status);
      onChanged(task);
    } catch (error) {
      message.error(error.response?.data?.detail || "Unable to update task");
    } finally {
      setSaving(false);
    }
  };

  return (
    // A click here must not open the task
    <span onClick={(event) => event.stopPropagation()}>
      {saving ? (
        <Spin size="small" />
      ) : (
        <Checkbox
          checked={done}
          onChange={toggle}
          aria-label={done ? `Reopen ${title}` : `Complete ${title}`}
        />
      )}
    </span>
  );
}

export default StatusCheckbox;
