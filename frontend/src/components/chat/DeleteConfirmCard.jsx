import { useRef, useState } from "react";
import { Alert, Button, Card, Typography, message } from "antd";

import { deleteTask } from "../../services/taskService";
import { errorText } from "./taskDisplay";

const { Text } = Typography;

// Deletes through the existing DELETE /tasks/{id}, only after confirmation
function DeleteConfirmCard({ task, onDeleted }) {
  const [state, setState] = useState("open"); // open | deleting | deleted | cancelled
  const busy = useRef(false);

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    setState("deleting");

    try {
      await deleteTask(task.id);
      setState("deleted");
      onDeleted();
    } catch (error) {
      busy.current = false;
      setState("open");
      message.error(errorText(error, "Unable to delete task"));
    }
  };

  if (state === "deleted") {
    return (
      <Alert
        type="success"
        showIcon
        style={{ marginTop: 8 }}
        title={`Deleted: ${task.title}`}
      />
    );
  }

  if (state === "cancelled") {
    return <Text type="secondary">Nothing was deleted.</Text>;
  }

  return (
    <Card size="small" title="Delete task" style={{ marginTop: 8 }}>
      <Text strong style={{ overflowWrap: "anywhere" }}>
        {task.title}
      </Text>
      <br />
      <Text type="secondary">
        {task.category_name} · Due {task.due_date || "not set"} · {task.status}
      </Text>
      <Alert
        type="warning"
        showIcon
        style={{ marginTop: 8 }}
        title="The task and its attachments will be removed. This cannot be undone."
      />
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <Button
          type="primary"
          danger
          loading={state === "deleting"}
          onClick={confirm}
        >
          Delete task
        </Button>
        <Button
          disabled={state === "deleting"}
          onClick={() => setState("cancelled")}
        >
          Cancel
        </Button>
      </div>
    </Card>
  );
}

export default DeleteConfirmCard;
