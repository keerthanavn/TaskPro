import { API_URL as SERVER_URL } from "../config";
import { useCallback, useEffect, useState } from "react";
import dayjs from "dayjs";
import axios from "axios";

import {
  Button,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Grid,
  Input,
  Popconfirm,
  Select,
  Space,
  Tag,
  Typography,
  Upload,
  message,
} from "antd";

import {
  DeleteOutlined,
  EditOutlined,
  FilePdfOutlined,
  PaperClipOutlined,
  UploadOutlined,
} from "@ant-design/icons";

import OwnFiles from "./OwnFiles";
import TaskTabs from "./TaskTabs";

const { Title, Text } = Typography;

const TASKS_URL = `${SERVER_URL}/tasks`;

const getAuthConfig = () => ({
  headers: {
    Authorization: `Bearer ${localStorage.getItem("access_token")}`,
  },
});

// The side panel of one task, used by My Tasks and by a team's task list
function TaskPanel({
  taskId,
  onClose,
  onTaskChanged,
  onSubtasksChanged,
  onDeleted,
}) {
  const screens = Grid.useBreakpoint();
  const [task, setTask] = useState(null);
  const [categories, setCategories] = useState([]);
  const [drawerForm] = Form.useForm();
  const [editingTask, setEditingTask] = useState(null);
  const [isDrawerEdit, setIsDrawerEdit] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [removedAttachments, setRemovedAttachments] = useState([]);

  const formatTask = useCallback(
    (item, categoryList = categories) => ({
      ...item,
      id: item._id || item.id,
      dueDate: item.due_date,
      category:
        categoryList.find((c) => c._id === item.category_id)?.name ||
        item.category_name ||
        "Unknown",
      attachments: item.attachments || [],
    }),
    [categories]
  );

  const load = () =>
    Promise.all([
      axios.get(`${SERVER_URL}/categories/`, getAuthConfig()),
      axios.get(`${TASKS_URL}/${taskId}`, getAuthConfig()),
    ])
      .then(([list, found]) => {
        setCategories(list.data);
        setTask(formatTask(found.data, list.data));
      })
      .catch((error) => {
        message.error(
          error.response?.data?.detail || "Unable to load task details"
        );
        onClose();
      });

  useEffect(() => {
    if (taskId) load();
    // Loaded when another task is chosen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  const open = Boolean(taskId) && task?.id === taskId;

  const close = () => {
    setIsDrawerEdit(false);
    setEditingTask(null);
    setSelectedFiles([]);
    drawerForm.resetFields();
    setTask(null);
    onClose();
  };

  // OPEN EDIT MODE INSIDE THE SAME DRAWER
  
// OPEN EDIT MODE INSIDE THE SAME DRAWER
const openDrawerEdit = async () => {
  if (!task) return;

  try {
    const response = await axios.get(
      `${TASKS_URL}/${task.id}/edit`,
      getAuthConfig()
    );

    const latestTask = formatTask(response.data);

    setTask(latestTask);
    setEditingTask(latestTask);

    drawerForm.setFieldsValue({
      title: latestTask.title,
      description: latestTask.description,
      category_id: latestTask.category_id,
      dueDate: latestTask.dueDate
        ? dayjs(latestTask.dueDate)
        : null,
      priority: latestTask.priority,
      status: latestTask.status,
    });

    setSelectedFiles([]);
    setRemovedAttachments([]);
    setIsDrawerEdit(true);

  } catch (error) {
    console.error(error);

    message.error(
      error.response?.data?.detail ||
      "Unable to fetch task for editing"
    );
  }
};

  // CANCEL DRAWER EDIT
  const cancelDrawerEdit = () => {
    setIsDrawerEdit(false);
    setEditingTask(null);
    setSelectedFiles([]);
    drawerForm.resetFields();
  };

  // OPEN OR DOWNLOAD ATTACHMENT
  const handleOpenAttachment = async (record, attachment) => {
    const newWindow = window.open("about:blank", "_blank");

    try {
      const response = await axios.get(
        `${TASKS_URL}/${record.id}/attachments/${encodeURIComponent(
          attachment.stored_name
        )}`,
        {
          ...getAuthConfig(),
          responseType: "blob",
        }
      );

      const blob = new Blob([response.data], {
        type: attachment.file_type || "application/octet-stream",
      });

      const fileURL = URL.createObjectURL(blob);

      const isPreviewable =
        attachment.file_type === "application/pdf" ||
        attachment.file_type?.startsWith("image/");

      if (isPreviewable) {
        if (newWindow) {
          newWindow.location.href = fileURL;
        } else {
          window.open(fileURL, "_blank");
        }
      } else {
        if (newWindow) {
          newWindow.close();
        }

        const link = document.createElement("a");
        link.href = fileURL;
        link.download = attachment.original_name;

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }

      setTimeout(() => {
        URL.revokeObjectURL(fileURL);
      }, 60000);
    } catch (error) {
      console.error(error);

      if (newWindow) {
        newWindow.close();
      }

      message.error(
        error.response?.status === 404
          ? "Attachment not found on server"
          : "Unable to open attachment"
      );
    }
  };

  // SAVE CHANGES
  const handleSaveTask = async () => {
    try {
      const values = await drawerForm.validateFields();
      const formData = new FormData();

      formData.append("title", values.title);
      formData.append("description", values.description || "");
      formData.append("category_id", values.category_id);
      formData.append("due_date", values.dueDate.format("YYYY-MM-DD"));
      formData.append("priority", values.priority);
      formData.append("status_value", values.status);
      selectedFiles.forEach((file) => formData.append("files", file));
      removedAttachments.forEach((storedName) =>
        formData.append("remove_attachments", storedName)
      );

      const response = await axios.put(
        `${TASKS_URL}/${editingTask.id}`,
        formData,
        getAuthConfig()
      );
      const updated = formatTask(response.data.task);

      setTask(updated);
      onTaskChanged(updated);
      setIsDrawerEdit(false);
      setEditingTask(null);
      setSelectedFiles([]);
      drawerForm.resetFields();
      message.success("Task updated successfully");
    } catch (error) {
      if (error.errorFields) return;
      message.error(error.response?.data?.detail || "Unable to save task");
    }
  };

  // Someone a task is assigned to changes only its status
  const handleStatusChange = async (status) => {
    const formData = new FormData();
    formData.append("status_value", status);

    try {
      const response = await axios.put(
        `${TASKS_URL}/${task.id}`,
        formData,
        getAuthConfig()
      );
      const updated = formatTask(response.data.task);

      setTask(updated);
      onTaskChanged(updated);
      message.success("Status updated");
    } catch (error) {
      message.error(error.response?.data?.detail || "Unable to update task");
    }
  };

  // DELETE TASK
  const handleDeleteTask = async (id) => {
    try {
      await axios.delete(`${TASKS_URL}/${id}`, getAuthConfig());
      onDeleted(id);
      close();
      message.success("Task deleted successfully");
    } catch (error) {
      message.error(error.response?.data?.detail || "Unable to delete task");
    }
  };

  // STATUS TAG
  const getStatusTag = (status) => (
    <Tag
      color={
        status === "Completed"
          ? "success"
          : status === "Pending"
          ? "warning"
          : "processing"
      }
    >
      {status}
    </Tag>
  );

  // PRIORITY TAG
  const getPriorityTag = (priority) => !priority ? "-" : (
    <Tag
      color={
        priority === "High"
          ? "red"
          : priority === "Medium"
          ? "orange"
          : "green"
      }
    >
      {priority}
    </Tag>
  );

  let actions = null;

  if (isDrawerEdit) {
    actions = (
      <Space>
        <Button onClick={cancelDrawerEdit}>Cancel</Button>
        <Button type="primary" icon={<EditOutlined />} onClick={handleSaveTask}>
          Save Changes
        </Button>
      </Space>
    );
  } else if (task && !["assignee", "viewer"].includes(task.access)) {
    actions = (
      <Space>
        <Popconfirm
          title="Delete this task?"
          description="Its subtasks are deleted too."
          onConfirm={() => handleDeleteTask(task.id)}
          okText="Yes"
          cancelText="No"
        >
          <Button danger icon={<DeleteOutlined />}>
            Delete
          </Button>
        </Popconfirm>

        <Button type="primary" icon={<EditOutlined />} onClick={openDrawerEdit}>
          Edit Task
        </Button>
      </Space>
    );
  }

  return (
          <Drawer
            title={
              isDrawerEdit ? "Edit" : "Details"
            }
            placement="right"
            width={screens.md ? 760 : "100%"}
            open={open}
            onClose={close}
            // Always visible, so editing needs no scrolling
            extra={actions}
          >
            {task && (
              <>
                {isDrawerEdit ? (
                  <>
                    <Form
                      form={drawerForm}
                      layout="vertical"
                    >
                      <Form.Item
                        label="Task Name"
                        name="title"
                        rules={[
                          {
                            required: true,
                            message: "Please enter task name",
                          },
                          {
                            min: 2,
                            message: "Task name must contain at least 2 characters",
                          },
                        ]}
                      >
                        <Input placeholder="Enter task name" />
                      </Form.Item>

                      <Form.Item
                        label="Description"
                        name="description"
                      >
                        <Input.TextArea
                          rows={3}
                          placeholder="Enter task description"
                        />
                      </Form.Item>

                      <Form.Item
                        label="Category"
                        name="category_id"
                        rules={[
                          {
                            required: true,
                            message: "Please select a category",
                          },
                        ]}
                      >
                        <Select
                          placeholder="Select a category"
                                                    options={[
                            ...categories.map((category) => ({
                              label: category.name,
                              value: category._id,
                            })),
                            // Another manager's team task keeps its category
                            ...(editingTask &&
                            !categories.some(
                              (c) => c._id === editingTask.category_id
                            )
                              ? [
                                  {
                                    label: editingTask.category,
                                    value: editingTask.category_id,
                                  },
                                ]
                              : []),
                          ]}
                          showSearch
                          optionFilterProp="label"
                          notFoundContent="No categories available"
                        />
                      </Form.Item>

                      <Form.Item
                        label="Due Date"
                        name="dueDate"
                        rules={[
                          {
                            required: true,
                            message: "Please select due date",
                          },
                        ]}
                      >
                        <DatePicker
                          style={{ width: "100%" }}
                          format="YYYY-MM-DD"
                        />
                      </Form.Item>

                      <Form.Item
                        label="Priority"
                        name="priority"
                        rules={[
                          {
                            required: true,
                            message: "Please select priority",
                          },
                        ]}
                      >
                        <Select
                          options={[
                            { label: "High", value: "High" },
                            { label: "Medium", value: "Medium" },
                            { label: "Low", value: "Low" },
                          ]}
                        />
                      </Form.Item>

                      <Form.Item
                        label="Status"
                        name="status"
                        rules={[
                          {
                            required: true,
                            message: "Please select status",
                          },
                        ]}
                      >
                        <Select
                          options={[
                            { label: "Pending", value: "Pending" },
                            { label: "In Progress", value: "In Progress" },
                            { label: "Completed", value: "Completed" },
                          ]}
                        />
                      </Form.Item>

                      <Form.Item label="Attachments">
                        {editingTask?.attachments
  ?.filter(
    (attachment) =>
      !removedAttachments.includes(attachment.stored_name)
  )
  .map((attachment) => (
    <Space key={attachment.stored_name}>
      <Text>{attachment.original_name}</Text>

      <Button
        danger
        type="link"
        onClick={() =>
          setRemovedAttachments((previous) => [
            ...previous,
            attachment.stored_name,
          ])
        }
      >
        Delete
      </Button>
    </Space>
  ))}
                        <Upload
                          multiple
                          beforeUpload={(file) => {
                            setSelectedFiles((previous) => [
                              ...previous,
                              file,
                            ]);

                            return false;
                          }}
                          onRemove={(file) => {
                            setSelectedFiles((previous) =>
                              previous.filter(
                                (item) => item.uid !== file.uid
                              )
                            );
                          }}
                          fileList={selectedFiles.map((file) => ({
                            uid: file.uid,
                            name: file.name,
                            status: "done",
                          }))}
                        >
                          <Button icon={<UploadOutlined />}>
                            Select Files
                          </Button>
                        </Upload>

                        <Text
                          type="secondary"
                          style={{ fontSize: 12 }}
                        >
                          Maximum file size: 10 MB
                        </Text>
                      </Form.Item>
                    </Form>

                  </>
                ) : (
                  <>
                    <Title
                      level={4}
                      style={{
                        color: "#0B1B3F",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {task.title}
                    </Title>

                    <Descriptions
                      column={1}
                      bordered
                      size="small"
                    >
                      <Descriptions.Item label="Description">
                        {task.description || "-"}
                      </Descriptions.Item>

                      <Descriptions.Item label="Category">
                        {task.category}
                      </Descriptions.Item>

                      <Descriptions.Item label="Due Date">
                        {task.dueDate || "-"}
                      </Descriptions.Item>

                      <Descriptions.Item label="Priority">
                        {getPriorityTag(task.priority)}
                      </Descriptions.Item>

                      <Descriptions.Item label="Status">
                        {task.access === "assignee" &&
                        !task.cancelled ? (
                          <Select
                            value={task.status}
                            style={{ width: 160 }}
                            aria-label="Status"
                            onChange={handleStatusChange}
                            options={["Pending", "In Progress", "Completed"].map(
                              (value) => ({ label: value, value })
                            )}
                          />
                        ) : (
                          getStatusTag(task.status)
                        )}
                      </Descriptions.Item>

                      {task.team_name && (
                        <>
                          <Descriptions.Item label="Team">
                            {task.team_name}
                            {task.cancelled && " (cancelled task)"}
                          </Descriptions.Item>
                          <Descriptions.Item label="Assigned to">
                            {task.assignee_name || "Unassigned"}
                          </Descriptions.Item>
                          <Descriptions.Item label="Assigned by">
                            {task.assigned_by_name || "-"}
                          </Descriptions.Item>
                        </>
                      )}

                      <Descriptions.Item label="Attachments">
                        {task.access === "assignee" &&
                          !task.cancelled && (
                            <OwnFiles
                              taskId={task.id}
                              attachments={task.attachments}
                              userFiles={(file) =>
                                file.uploaded_by === task.assignee_id
                              }
                              onChanged={async () => {
                                await load();
                                onTaskChanged({ id: task.id });
                              }}
                            />
                          )}
                        {task.attachments?.length > 0 ? (
                          <Space direction="vertical">
                            {task.attachments.map(
                              (attachment, index) => (
                                <Button
                                  key={attachment.stored_name || index}
                                  type="link"
                                  icon={
                                    attachment.file_type === "application/pdf"
                                      ? <FilePdfOutlined />
                                      : <PaperClipOutlined />
                                  }
                                  onClick={() =>
                                    handleOpenAttachment(
                                      task,
                                      attachment
                                    )
                                  }
                                  style={{
                                    padding: 0,
                                    whiteSpace: "normal",
                                    textAlign: "left",
                                  }}
                                >
                                  {attachment.original_name}
                                </Button>
                              )
                            )}
                          </Space>
                        ) : (
                          <Text type="secondary">
                            No files attached
                          </Text>
                        )}
                      </Descriptions.Item>
                    </Descriptions>

                    {/* Loaded again each time, so ticks in the list show here */}
                    {open && (
                      <TaskTabs
                        key={task.id}
                        task={task}
                        onSubtasksChanged={(subtasks) =>
                          onSubtasksChanged(task.id, () => subtasks)
                        }
                      />
                    )}

                  </>
                )}
              </>
            )}
          </Drawer>
  );
}

export default TaskPanel;
