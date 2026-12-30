import { useState } from "react";
import { Checkbox, message } from "antd";

import api from "../services/api";

// The name cell of a subtask row: tick box and name (the lines are CSS)
function SubtaskCell({
  taskId,
  subtask,
  canChange,
  onDone,
  onOpen,
  showPerson = true,
}) {
  const [saving, setSaving] = useState(false);

  const toggle = async (event) => {
    const done = event.target.checked;
    setSaving(true);

    try {
      await api.put(`/tasks/${taskId}/subtasks/${subtask._id}`, { done });
      onDone(done);
    } catch (error) {
      message.error(
        error.response?.data?.detail || "Unable to update subtask"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <span className="tp-sub-cell">
      {/* A tick must not open the task */}
      <span onClick={(event) => event.stopPropagation()}>
        <Checkbox
          checked={subtask.done}
          disabled={!canChange || saving}
          onChange={toggle}
          aria-label={subtask.title}
        />
      </span>

      <span
        className={subtask.done ? "tp-done" : ""}
        onClick={onOpen}
        style={onOpen ? { cursor: "pointer" } : undefined}
      >
        {subtask.title}
        {showPerson && subtask.assignee_name && (
          <small className="tp-muted"> · {subtask.assignee_name}</small>
        )}
      </span>
    </span>
  );
}

export default SubtaskCell;
