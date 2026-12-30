import { useCallback, useEffect, useState } from "react";

import {
  Alert,
  Button,
  Checkbox,
  Popconfirm,
  Progress,
  Tag,
  message,
} from "antd";

import {
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";

import api from "../services/api";
import SubtaskForm from "./SubtaskForm";

const PRIORITY_COLORS = { High: "red", Medium: "orange", Low: "green" };
const STATUS_COLORS = {
  Completed: "success",
  Pending: "warning",
  "In Progress": "processing",
};

const errorText = (error, fallback) => {
  const detail = error.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
};

function SubtaskList({ taskId, parentStatus, onChanged }) {
  const [data, setData] = useState(null);
  // "new", the id of the subtask being edited, or null
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const url = `/tasks/${taskId}/subtasks`;

  const load = useCallback(
    () =>
      api
        .get(url)
        .then((response) => {
          setData(response.data);
          return response.data;
        })
        .catch((error) =>
          message.error(errorText(error, "Unable to load subtasks"))
        ),
    [url]
  );

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action) => {
    try {
      setSaving(true);
      await action();
      const latest = await load();
      // Keep the list behind this panel up to date
      if (latest) onChanged?.(latest.items);
      return true;
    } catch (error) {
      message.error(errorText(error, "Something went wrong"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveAndClose = async (action) => {
    if (await run(action)) setEditing(null);
  };

  if (!data) return null;

  const open = data.total - data.done;
  const today = dayjs().format("YYYY-MM-DD");

  return (
    <div>
      <div className="tp-sub-top">
        <div className="tp-sub-progress">
          <strong>
            {data.total > 0
              ? `${data.done} of ${data.total} done`
              : "No subtasks yet"}
          </strong>
          {data.total > 0 && (
            <Progress
              percent={Math.round((data.done * 100) / data.total)}
              aria-label="Subtask progress"
            />
          )}
        </div>

        {data.can_change && editing !== "new" && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setEditing("new")}
          >
            Add subtask
          </Button>
        )}
      </div>

      {parentStatus === "Completed" && open > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          title={`This task is completed, but ${open} subtask(s) are still open.`}
        />
      )}

      {editing === "new" && (
        <SubtaskForm
          members={data.members}
          saving={saving}
          onCancel={() => setEditing(null)}
          onSave={(values) => saveAndClose(() => api.post(url, values))}
        />
      )}

      {data.items.map((item) =>
        editing === item._id ? (
          <SubtaskForm
            key={item._id}
            subtask={item}
            members={data.members}
            statusOnly={!data.can_change}
            saving={saving}
            onCancel={() => setEditing(null)}
            onSave={(values) =>
              saveAndClose(() => api.put(`${url}/${item._id}`, values))
            }
          />
        ) : (
          <div
            key={item._id}
            role="group"
            aria-label={item.title}
            className="tp-sub-item"
          >
            <Checkbox
              checked={item.done}
              disabled={!item.can_change || saving}
              aria-label={item.title}
              onChange={(event) =>
                run(() =>
                  api.put(`${url}/${item._id}`, { done: event.target.checked })
                )
              }
            />

            <div className="tp-sub-body">
              <div className={`tp-sub-title ${item.done ? "tp-done" : ""}`}>
                {item.title}
              </div>
              <div className="tp-sub-info">
                <span
                  className={
                    !item.done && item.due_date && item.due_date < today
                      ? "tp-overdue"
                      : ""
                  }
                >
                  <CalendarOutlined />{" "}
                  {item.due_date
                    ? dayjs(item.due_date).format("D MMM YYYY")
                    : "No due date"}
                </span>
                <Tag color={PRIORITY_COLORS[item.priority]}>
                  {item.priority} priority
                </Tag>
                <Tag color={STATUS_COLORS[item.status]}>{item.status}</Tag>
                {item.assignee_name && (
                  <span>
                    <UserOutlined /> {item.assignee_name}
                  </span>
                )}
              </div>
            </div>

            {item.can_change && (
              <Button
                icon={<EditOutlined />}
                aria-label={`Edit subtask ${item.title}`}
                onClick={() => setEditing(item._id)}
              >
                Edit
              </Button>
            )}

            {data.can_delete && (
              <Popconfirm
                title="Delete this subtask?"
                okText="Yes"
                cancelText="No"
                onConfirm={() => run(() => api.delete(`${url}/${item._id}`))}
              >
                <Button
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={`Delete subtask ${item.title}`}
                />
              </Popconfirm>
            )}
          </div>
        )
      )}
    </div>
  );
}

export default SubtaskList;
