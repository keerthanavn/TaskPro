import { useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Input,
  Row,
  Select,
  Typography,
  message,
} from "antd";

import { saveDraft } from "../../services/smartCaptureService";
import { PRIORITIES, STATUSES, errorText, toOptions } from "./taskDisplay";

const { Text } = Typography;

function Field({ label, children }) {
  return (
    <label style={{ display: "block" }}>
      <Text type="secondary">{label}</Text>
      {children}
    </label>
  );
}

// Editable preview of a new task. Saved only when the user confirms, through
// the existing POST /tasks/ endpoint.
function TaskDraftCard({ initial, categories, superseded, onSaved }) {
  const [draft, setDraft] = useState(initial);
  const [state, setState] = useState("open"); // open | saving | saved | cancelled
  const [saved, setSaved] = useState(null);
  // Blocks a second click before React has re-rendered the disabled button
  const busy = useRef(false);

  const update = (changes) => setDraft((current) => ({ ...current, ...changes }));

  const missing = [
    draft.title.trim().length < 2 && "title",
    !draft.category_id && "category",
    !draft.due_date && "due date",
  ].filter(Boolean);

  const confirm = async () => {
    if (busy.current) return;
    busy.current = true;
    setState("saving");

    try {
      const { task } = await saveDraft(draft);
      setSaved(task);
      setState("saved");
      onSaved(task);
    } catch (error) {
      busy.current = false;
      setState("open");
      message.error(errorText(error, "Unable to save task"));
    }
  };

  if (state === "saved") {
    const category = categories.find((item) => item._id === saved.category_id);

    return (
      <Alert
        type="success"
        showIcon
        style={{ marginTop: 8 }}
        title={`Saved: ${saved.title}`}
        description={`${category?.name || "Unknown"} · Due ${saved.due_date} · ${saved.priority} · ${saved.status}`}
      />
    );
  }

  if (state === "cancelled" || superseded) {
    return (
      <Text type="secondary">
        {superseded ? "Replaced by a newer draft." : "Draft cancelled."}
      </Text>
    );
  }

  const disabled = state === "saving";

  return (
    <Card size="small" title="New task draft" style={{ marginTop: 8 }}>
      <Row gutter={[8, 8]}>
        <Col xs={24}>
          <Field label="Title">
            <Input
              value={draft.title}
              disabled={disabled}
              onChange={(e) => update({ title: e.target.value })}
            />
          </Field>
        </Col>
        <Col xs={24}>
          <Field label="Description">
            <Input.TextArea
              autoSize={{ minRows: 1, maxRows: 4 }}
              value={draft.description}
              disabled={disabled}
              onChange={(e) => update({ description: e.target.value })}
            />
          </Field>
        </Col>
        <Col xs={24} sm={12}>
          <Field label="Category">
            <Select
              style={{ width: "100%" }}
              placeholder="Select category"
              value={draft.category_id ?? undefined}
              disabled={disabled}
              options={categories.map((item) => ({
                label: item.name,
                value: item._id,
              }))}
              onChange={(value) => update({ category_id: value })}
            />
          </Field>
        </Col>
        <Col xs={24} sm={12}>
          <Field label="Due date">
            <DatePicker
              style={{ width: "100%" }}
              value={draft.due_date ? dayjs(draft.due_date) : null}
              disabled={disabled}
              onChange={(value) =>
                update({
                  due_date: value ? value.format("YYYY-MM-DD") : null,
                })
              }
            />
          </Field>
        </Col>
        <Col xs={24} sm={12}>
          <Field label="Priority">
            <Select
              style={{ width: "100%" }}
              value={draft.priority}
              disabled={disabled}
              options={toOptions(PRIORITIES)}
              onChange={(value) => update({ priority: value })}
            />
          </Field>
        </Col>
        <Col xs={24} sm={12}>
          <Field label="Status">
            <Select
              style={{ width: "100%" }}
              value={draft.status}
              disabled={disabled}
              options={toOptions(STATUSES)}
              onChange={(value) => update({ status: value })}
            />
          </Field>
        </Col>
      </Row>

      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <Button
          type="primary"
          loading={disabled}
          disabled={missing.length > 0}
          onClick={confirm}
        >
          Confirm and create
        </Button>
        <Button disabled={disabled} onClick={() => setState("cancelled")}>
          Cancel
        </Button>
        {missing.length > 0 && (
          <Text type="warning">Fill in: {missing.join(", ")}</Text>
        )}
      </div>
    </Card>
  );
}

export default TaskDraftCard;
