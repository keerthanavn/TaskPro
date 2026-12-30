import { useCallback, useEffect, useState } from "react";

import {
  Button,
  Card,
  Popconfirm,
  Table,
  Tag,
  message,
  Checkbox,
} from "antd";

import { PlusOutlined } from "@ant-design/icons";

import AssigneeSelect from "./AssigneeSelect";
import AssignExistingModal from "./AssignExistingModal";
import TeamTaskModal from "./TeamTaskModal";
import TaskPanel from "../TaskPanel";
import StatusCheckbox from "../StatusCheckbox";
import SubtaskCell from "../SubtaskCell";
import { treeCell } from "../treeCell";
import {
  assignTask,
  cancelTask,
  createTeamTask,
  errorText,
  getTeamTasks,
} from "../../services/teamService";

const PRIORITY_COLORS = { High: "red", Medium: "orange", Low: "green" };
const STATUS_COLORS = {
  Completed: "success",
  Pending: "warning",
  "In Progress": "processing",
};

function TeamTasks({ team }) {
  const [openTaskId, setOpenTaskId] = useState(null);
  const isManager = team.my_role === "manager";

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openModal, setOpenModal] = useState(null);

  const load = useCallback(
    () =>
      getTeamTasks(team._id)
        .then(setTasks)
        .catch((error) =>
          message.error(errorText(error, "Unable to load tasks"))
        )
        .finally(() => setLoading(false)),
    [team._id]
  );

  // Members can change (someone leaves), which changes assignments too
  useEffect(() => {
    load();
  }, [load, team]);

  const run = async (action, success) => {
    try {
      setSaving(true);
      await action();
      message.success(success);
      await load();
      return true;
    } catch (error) {
      message.error(errorText(error, "Something went wrong"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const createAndClose = async (task) => {
    const done = await run(
      () => createTeamTask(team._id, task),
      "Task created"
    );
    if (done) setOpenModal(null);
    return done;
  };

  const assignAndClose = async (taskId, assigneeId) => {
    const done = await run(
      () => assignTask(taskId, team._id, assigneeId),
      "Task assigned"
    );
    if (done) setOpenModal(null);
    return done;
  };

  const nameOf = (userId) =>
    team.members.find((member) => member.user_id === userId)?.name;

  const changeSubtask = (taskId, subtaskId, done) =>
    setTasks((list) =>
      list.map((task) =>
        task._id === taskId
          ? {
              ...task,
              subtasks: task.subtasks.map((item) =>
                item._id === subtaskId
                  ? { ...item, done, status: done ? "Completed" : "Pending" }
                  : item
              ),
            }
          : task
      )
    );

  // Subtasks are child rows of their task
  const rows = tasks.map((task) => ({
    ...task,
    children: task.subtasks?.length
      ? task.subtasks.map((subtask, index) => ({
          last: index === task.subtasks.length - 1,
          _id: `${task._id}:${subtask._id}`,
          title: subtask.title,
          due_date: subtask.due_date,
          priority: subtask.priority,
          status: subtask.status,
          subtask,
          parent: task,
        }))
      : undefined,
  }));

  const columns = [
    {
      key: "done",
      width: 52,
      // Only the manager and the assigned person can tick a task
      render: (_, task) => {
        if (task.parent || task.cancelled) return null;

        return task.can_change ? (
          <StatusCheckbox
            taskId={task._id}
            title={task.title}
            status={task.status}
            onChanged={load}
          />
        ) : (
          <Checkbox
            checked={task.status === "Completed"}
            disabled
            aria-label={`Status of ${task.title}`}
          />
        );
      },
    },
    {
      title: "Task",
      dataIndex: "title",
      onCell: treeCell,
      render: (title, task) =>
        task.parent ? (
          <SubtaskCell
            taskId={task.parent._id}
            subtask={task.subtask}
            canChange={!task.parent.cancelled && task.subtask.can_change}
            onDone={(done) =>
              changeSubtask(task.parent._id, task.subtask._id, done)
            }
            showPerson={false}
          />
        ) : (
        <Button
          type="link"
          style={{ padding: 0, height: "auto", whiteSpace: "normal" }}
        >
          {title}
        </Button>
      ),
    },
    {
      title: "Assigned to",
      dataIndex: "assignee_id",
      render: (assigneeId, task) =>
        task.parent ? (
          task.subtask.assignee_name || null
        ) : isManager && !task.cancelled ? (
          <div onClick={(event) => event.stopPropagation()}>
          <AssigneeSelect
            members={team.members}
            value={assigneeId}
            style={{ width: 140 }}
            aria-label={`Assignee of ${task.title}`}
            onChange={(next) =>
              run(
                () => assignTask(task._id, team._id, next),
                next ? "Task assigned" : "Task unassigned"
              )
            }
          />
          </div>
        ) : (
          <>
            {nameOf(assigneeId) || "Unassigned"}
            {assigneeId === team.my_user_id ? " (you)" : ""}
          </>
        ),
    },
    { title: "Due", dataIndex: "due_date" },
    {
      title: "Priority",
      dataIndex: "priority",
      render: (value) => <Tag color={PRIORITY_COLORS[value]}>{value}</Tag>,
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (value, task) =>
        task.cancelled ? (
          <Tag>Cancelled</Tag>
        ) : (
          <Tag color={STATUS_COLORS[value]}>{value}</Tag>
        ),
    },
  ];

  if (isManager) {
    columns.push({
      title: "Action",
      render: (_, task) =>
        task.parent ? null : (
        <div onClick={(event) => event.stopPropagation()}>
        {task.cancelled ? (
          <Button
            type="link"
            onClick={() =>
              run(() => cancelTask(task._id, false), "Task restored")
            }
          >
            Restore
          </Button>
        ) : (
          <Popconfirm
            title="Cancel this task?"
            okText="Yes"
            cancelText="No"
            onConfirm={() =>
              run(() => cancelTask(task._id, true), "Task cancelled")
            }
          >
            <Button type="link" danger>
              Cancel task
            </Button>
          </Popconfirm>
        )}
        </div>
        ),
    });
  }

  return (
    <Card
      variant="borderless"
      title="Team tasks"
    >
      {isManager && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "flex-end",
            gap: 8,
            marginBottom: 16,
          }}
        >
          <Button onClick={() => setOpenModal("existing")}>
            Assign existing
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setOpenModal("new")}
          >
            New task
          </Button>
        </div>
      )}

      <Table
        columns={columns}
        dataSource={rows}
        // A click anywhere on a task or subtask opens its panel here
        onRow={(row) => ({
          onClick: () => setOpenTaskId((row.parent || row)._id),
          style: { cursor: "pointer" },
        })}
        expandable={{
          expandedRowKeys: rows.map((row) => row._id),
          expandIcon: () => null,
          indentSize: 0,
        }}
        rowClassName={(row) => (row.parent ? "tp-sub-row" : "")}
        rowKey="_id"
        loading={loading || saving}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{ emptyText: "No tasks yet" }}
        scroll={{ x: "max-content" }}
      />

      <TaskPanel
        taskId={openTaskId}
        onClose={() => setOpenTaskId(null)}
        onTaskChanged={load}
        onSubtasksChanged={load}
        onDeleted={load}
      />

      {isManager && (
        <>
          <TeamTaskModal
            open={openModal === "new"}
            members={team.members}
            saving={saving}
            onCreate={createAndClose}
            onClose={() => setOpenModal(null)}
          />
          <AssignExistingModal
            open={openModal === "existing"}
            members={team.members}
            saving={saving}
            onAssign={assignAndClose}
            onClose={() => setOpenModal(null)}
          />
        </>
      )}
    </Card>
  );
}

export default TeamTasks;
