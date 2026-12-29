import { useRef, useState } from "react";
import { Alert, Button, Card, Descriptions, Typography, message } from "antd";

import { updateTask } from "../../services/taskService";
import { errorText } from "./taskDisplay";

const { Text } = Typography;

// [change key, label, current value key, form field sent to PUT /tasks/{id}]
const FIELDS = [
  ["title", "Title", "title", "title"],
  ["description", "Description", "description", "description"],
  ["category_id", "Category", "category_name", "category_id"],
  ["due_date", "Due date", "due_date", "due_date"],
  ["priority", "Priority", "priority", "priority"],
  ["status", "Status", "status", "status_value"],
];

// Shows old and new values; only the changed fields are sent on confirm
function UpdatePreviewCard({ task, changes, onSaved }) {
  const [state, setState] = useState("open");
  const busy = useRef(false);
  const changed = FIELDS.filter(([key]) => changes[key] != null);

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    setState("saving");

    const formData = new FormData();
    changed.forEach(([key, , , field]) => formData.append(field, changes[key]));

    try {
      const { task: updated } = await updateTask(task.id, formData);
      setState("saved");
      onSaved(updated);
    } catch (error) {
      busy.current = false;
      setState("open");
      message.error(errorText(error, "Unable to update task"));
    }
  };

  if (state === "cancelled") {
    return <Text type="secondary">Change cancelled.</Text>;
  }

  return (
    <Card size="small" title={task.title} style={{ marginTop: 8 }}>
      <Descriptions
        column={1}
        size="small"
        bordered
        items={changed.map(([key, label, currentKey]) => ({
          key,
          label,
          children: (
            <span style={{ overflowWrap: "anywhere" }}>
              <Text type="secondary" delete={state === "saved"}>
                {task[currentKey] || "not set"}
              </Text>
              {" → "}
              <Text strong>
                {key === "category_id" ? changes.category_name : changes[key] || "empty"}
              </Text>
            </span>
          ),
        }))}
      />

      {state === "saved" ? (
        <Alert type="success" showIcon title="Task updated" style={{ marginTop: 12 }} />
      ) : (
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <Button type="primary" loading={state === "saving"} onClick={confirm}>
            Confirm change
          </Button>
          <Button disabled={state === "saving"} onClick={() => setState("cancelled")}>
            Cancel
          </Button>
        </div>
      )}
    </Card>
  );
}

export default UpdatePreviewCard;
