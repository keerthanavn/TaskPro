
import { useEffect, useState } from "react";
import dayjs from "dayjs";
import axios from "axios";
import { useLocation, useNavigate } from "react-router-dom";

import {
  Layout,
  Typography,
  Card,
  Button,
  Table,
  Tag,
  Input,
  Select,
  Modal,
  Form,
  DatePicker,
  Space,
  Popconfirm,
  message,
  Upload,
  Grid,
  Drawer,
  Descriptions,
} from "antd";

import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  SearchOutlined,
  UploadOutlined,
  PaperClipOutlined,
  FilePdfOutlined,
  ReloadOutlined,
  ArrowLeftOutlined,
} from "@ant-design/icons";

import Sidebar from "../components/Sidebar";
import TaskFilters from "../components/TaskFilters";
import StatusCheckbox from "../components/StatusCheckbox";
import { NO_FILTERS, matchesFilters } from "../components/taskFilter";

const { Content } = Layout;
const { Title, Text } = Typography;

const API_URL = "http://127.0.0.1:8000/tasks";

// Get JWT token
const getAuthConfig = () => {
  const token = localStorage.getItem("access_token");

  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

function MyTasks() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);

  const [searchText, setSearchText] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);

  // The Dashboard can ask this page to open a task or the Add Task form
  const location = useLocation();
  const navigate = useNavigate();

  const [isModalOpen, setIsModalOpen] = useState(
    () => location.state?.add === true
  );
  const [editingTask, setEditingTask] = useState(null);

  const [categories, setCategories] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(false);

  // Separate forms for Add Task and Drawer Edit
  const [form] = Form.useForm();
  const [drawerForm] = Form.useForm();

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [removedAttachments, setRemovedAttachments] = useState([]);

  // Responsive breakpoint
  const screens = Grid.useBreakpoint();
  const isMobile = screens.md === false;

  // Task details Drawer
  const [selectedTask, setSelectedTask] = useState(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isDrawerEdit, setIsDrawerEdit] = useState(false);

  // Convert backend task data into frontend format
  const formatTask = (task, categoryList = categories) => {
    const matchedCategory = categoryList.find(
      (category) => category._id === task.category_id
    );

    return {
      ...task,
      id: task._id || task.id,
      dueDate: task.due_date,
      category: matchedCategory?.name || "Unknown",
      attachments: task.attachments || [],
    };
  };

  // GET ALL CATEGORIES
  const fetchCategories = async () => {
    try {
      setCategoryLoading(true);

      const response = await axios.get(
        "http://127.0.0.1:8000/categories/",
        getAuthConfig()
      );

      setCategories(response.data);
      return response.data;
    } catch (error) {
      console.error(error);

      message.error(
        error.response?.data?.detail || "Unable to load categories"
      );
    } finally {
      setCategoryLoading(false);
    }
  };

  // GET ALL TASKS
  const fetchTasks = async (categoryList = categories) => {
    try {
      setLoading(true);

      const response = await axios.get(
        `${API_URL}/`,
        getAuthConfig()
      );

      setTasks(
        response.data.map((task) =>
          formatTask(task, categoryList)
        )
      );
    } catch (error) {
      console.error(error);

      if (error.response?.status === 401) {
        message.error("Session expired or invalid. Please login again.");
      } else {
        message.error(
          error.response?.data?.detail || "Unable to load tasks"
        );
      }
    } finally {
      setLoading(false);
    }
  };

  // Fetch tasks and categories when page opens
  useEffect(() => {
    const loadData = async () => {
      const categoryData = await fetchCategories();
      await fetchTasks(categoryData || []);

      const { openTaskId } = location.state || {};
      // Forget the request, so a page reload does not repeat it
      if (location.state) navigate(location.pathname, { replace: true });

      if (openTaskId) {
        try {
          const response = await axios.get(
            `${API_URL}/${openTaskId}`,
            getAuthConfig()
          );
          setSelectedTask(formatTask(response.data, categoryData || []));
          setIsDetailsOpen(true);
        } catch (error) {
          message.error(
            error.response?.data?.detail || "Unable to load task details"
          );
        }
      }
    };

    loadData();
  }, []);

  // REFRESH TASKS AND CATEGORIES
  const handleRefresh = async () => {
    const categoryData = await fetchCategories();

    if (categoryData) {
      await fetchTasks(categoryData);
    }
  };

  // Reload when the chat pop-up changes a task
  useEffect(() => {
    window.addEventListener("tasksChanged", handleRefresh);
    return () => window.removeEventListener("tasksChanged", handleRefresh);
  });

  // OPEN ADD TASK MODAL
  const openAddModal = () => {
    setEditingTask(null);
    setSelectedFiles([]);

    form.resetFields();

    form.setFieldsValue({
      priority: "Medium",
      status: "Pending",
    });

    setIsModalOpen(true);
  };

  // OPEN TASK DETAILS
  // OPEN TASK DETAILS
const openTaskDetails = async (record) => {
  try {
    const response = await axios.get(
      `${API_URL}/${record.id}`,
      getAuthConfig()
    );

    const taskDetails = formatTask(response.data);

    setSelectedTask(taskDetails);
    setIsDrawerEdit(false);
    setIsDetailsOpen(true);

  } catch (error) {
    console.error(error);

    message.error(
      error.response?.data?.detail ||
      "Unable to load task details"
    );
  }
};

  // OPEN EDIT MODE INSIDE THE SAME DRAWER
  
// OPEN EDIT MODE INSIDE THE SAME DRAWER
const openDrawerEdit = async () => {
  if (!selectedTask) return;

  try {
    const response = await axios.get(
      `${API_URL}/${selectedTask.id}/edit`,
      getAuthConfig()
    );

    const latestTask = formatTask(response.data);

    setSelectedTask(latestTask);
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
        `${API_URL}/${record.id}/attachments/${encodeURIComponent(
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

  // CREATE OR UPDATE TASK
  const handleSaveTask = async (formType) => {
    try {
      const activeForm =
        formType === "drawer" ? drawerForm : form;

      const values = await activeForm.validateFields();

      const formData = new FormData();

      formData.append("title", values.title);
      formData.append("description", values.description || "");
      formData.append("category_id", values.category_id);
      formData.append("due_date", values.dueDate.format("YYYY-MM-DD"));
      formData.append("priority", values.priority);
      formData.append("status_value", values.status);

      selectedFiles.forEach((file) => {
        formData.append("files", file);
      });
      if (formType === "drawer") {
  removedAttachments.forEach((storedName) => {
    formData.append("remove_attachments", storedName);
  });
}

      if (formType === "drawer" && editingTask) {
        const response = await axios.put(
          `${API_URL}/${editingTask.id}`,
          formData,
          getAuthConfig()
        );

        const updatedTask = formatTask(response.data.task);

        setTasks((previousTasks) =>
          previousTasks.map((task) =>
            task.id === editingTask.id ? updatedTask : task
          )
        );

        setSelectedTask(updatedTask);
        setIsDrawerEdit(false);
        setEditingTask(null);
        setSelectedFiles([]);
        drawerForm.resetFields();

        message.success("Task updated successfully");
      } else {
        const response = await axios.post(
          `${API_URL}/`,
          formData,
          getAuthConfig()
        );

        const newTask = formatTask(response.data.task);

        setTasks((previousTasks) => [
          ...previousTasks,
          newTask,
        ]);

        setIsModalOpen(false);
        form.resetFields();
        setSelectedFiles([]);

        message.success("Task added successfully");
      }
    } catch (error) {
      if (error.errorFields) {
        return;
      }

      console.error(error);

      message.error(
        error.response?.data?.detail || "Unable to save task"
      );
    }
  };

  // DELETE TASK
  const handleDeleteTask = async (id) => {
    try {
      await axios.delete(
        `${API_URL}/${id}`,
        getAuthConfig()
      );

      setTasks((previousTasks) =>
        previousTasks.filter((task) => task.id !== id)
      );

      setSelectedTask(null);
      setIsDetailsOpen(false);
      setIsDrawerEdit(false);
      setEditingTask(null);

      message.success("Task deleted successfully");
    } catch (error) {
      console.error(error);

      message.error(
        error.response?.data?.detail || "Unable to delete task"
      );
    }
  };

  // FILTER TASKS
  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.title.toLowerCase().includes(searchText.toLowerCase()) ||
      task.category.toLowerCase().includes(searchText.toLowerCase());

    return matchesSearch && matchesFilters(task, filters);
  });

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

  // MAIN TABLE (category and priority are hidden on phones)
  const columns = [
    {
      key: "done",
      width: 44,
      render: (_, record) => (
        <StatusCheckbox
          taskId={record.id}
          title={record.title}
          status={record.status}
          onChanged={(updated) =>
            setTasks((list) =>
              list.map((task) =>
                task.id === record.id ? formatTask(updated) : task
              )
            )
          }
        />
      ),
    },
    {
      title: "Task Name",
      dataIndex: "title",
      key: "title",
      render: (title) => (
        <Text
          strong
          style={{
            color: "#0B1B3F",
            overflowWrap: "anywhere",
          }}
        >
          {title}
        </Text>
      ),
    },
    {
      title: "Due Date",
      dataIndex: "dueDate",
      key: "dueDate",
      width: isMobile ? 110 : 160,
      render: (date) => date || "-",
    },
    ...(isMobile
      ? []
      : [
          {
            title: "Category",
            dataIndex: "category",
            key: "category",
            width: 150,
          },
          {
            title: "Priority",
            dataIndex: "priority",
            key: "priority",
            width: 110,
            render: (priority) => getPriorityTag(priority),
          },
        ]),
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: isMobile ? 115 : 150,
      render: (status) => getStatusTag(status),
    },
  ];

  return (
    <Layout
      style={{
        minHeight: "100vh",
        width: "100%",
        maxWidth: "100%",
        flexDirection: "row",
        background: "#EFF4FF",
      }}
    >
      <Sidebar />

      <Layout
        style={{
          background: "#EFF4FF",
          flex: 1,
          minWidth: 0,
        }}
      >
        <Content
          style={{
            padding: isMobile ? 12 : 20,
            paddingTop: isMobile ? 12 : 20,
            minWidth: 0,
          }}
        >
          {/* PAGE HEADER */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 20,
              marginBottom: 30,
            }}
          >
            <div>
              <Title
                level={2}
                style={{
                  color: "#0B1B3F",
                  marginBottom: 5,
                }}
              >
                My Tasks
              </Title>

              <Text type="secondary">
                Manage and organize all your tasks in one place.
              </Text>
            </div>

            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={openAddModal}
              style={{
                background: "#1D4ED8",
                height: 42,
              }}
            >
              Add Task
            </Button>
          </div>

          {/* TASK TABLE */}
          <Card
            bordered={false}
            style={{
              borderRadius: 16,
              boxShadow: "0 4px 15px rgba(0,0,0,0.04)",
            }}
          >
            {/* SEARCH AND FILTER */}
            <Space
              wrap
              style={{
                marginBottom: 16,
                width: "100%",
              }}
            >
              <Button
                icon={<ReloadOutlined />}
                onClick={handleRefresh}
                loading={loading || categoryLoading}
              >
                Refresh
              </Button>

              <Input
                placeholder="Search tasks..."
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                style={{
                  width: isMobile ? "100%" : 250,
                  maxWidth: "100%",
                }}
                allowClear
              />
            </Space>

            <div style={{ marginBottom: 16 }}>
              <TaskFilters
                value={filters}
                onChange={setFilters}
                categories={categories}
              />
            </div>

            <Table
              columns={columns}
              dataSource={filteredTasks}
              rowKey="id"
              loading={loading}
              pagination={{
                pageSize: 10,
                showSizeChanger: false,
              }}
              tableLayout="fixed"
              onRow={(record) => ({
                onClick: () => openTaskDetails(record),
                style: {
                  cursor: "pointer",
                },
              })}
            />
          </Card>

          {/* TASK DETAILS AND EDIT DRAWER */}
          <Drawer
            title={
              isDrawerEdit ? "Edit Task" : "Task Details"
            }
            placement="right"
            width={screens.md ? 520 : "100%"}
            open={isDetailsOpen}
            onClose={() => {
              setIsDetailsOpen(false);
              setIsDrawerEdit(false);
              setEditingTask(null);
              setSelectedFiles([]);
              drawerForm.resetFields();
            }}
          >
            {selectedTask && (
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
                          loading={categoryLoading}
                          options={categories.map((category) => ({
                            label: category.name,
                            value: category._id,
                          }))}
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

                    <Space
                      style={{
                        width: "100%",
                        marginTop: 12,
                        justifyContent: "flex-end",
                      }}
                    >
                      <Button onClick={cancelDrawerEdit}>
                        Cancel
                      </Button>

                      <Button
                        type="primary"
                        icon={<EditOutlined />}
                        onClick={() => handleSaveTask("drawer")}
                        style={{ background: "#1D4ED8" }}
                      >
                        Save Changes
                      </Button>
                    </Space>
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
                      {selectedTask.title}
                    </Title>

                    <Descriptions
                      column={1}
                      bordered
                      size="small"
                    >
                      <Descriptions.Item label="Description">
                        {selectedTask.description || "-"}
                      </Descriptions.Item>

                      <Descriptions.Item label="Category">
                        {selectedTask.category}
                      </Descriptions.Item>

                      <Descriptions.Item label="Due Date">
                        {selectedTask.dueDate || "-"}
                      </Descriptions.Item>

                      <Descriptions.Item label="Priority">
                        {getPriorityTag(selectedTask.priority)}
                      </Descriptions.Item>

                      <Descriptions.Item label="Status">
                        {getStatusTag(selectedTask.status)}
                      </Descriptions.Item>

                      <Descriptions.Item label="Attachments">
                        {selectedTask.attachments?.length > 0 ? (
                          <Space direction="vertical">
                            {selectedTask.attachments.map(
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
                                      selectedTask,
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

                    <Space
                      style={{
                        width: "100%",
                        marginTop: 24,
                        justifyContent: "space-between",
                      }}
                    >
                      <Popconfirm
                        title="Delete this task?"
                        description="Are you sure you want to delete this task?"
                        onConfirm={() =>
                          handleDeleteTask(selectedTask.id)
                        }
                        okText="Yes"
                        cancelText="No"
                      >
                        <Button danger icon={<DeleteOutlined />}>
                          Delete
                        </Button>
                      </Popconfirm>

                      <Button
                        type="primary"
                        icon={<EditOutlined />}
                        onClick={openDrawerEdit}
                        style={{ background: "#1D4ED8" }}
                      >
                        Edit Task
                      </Button>
                    </Space>
                  </>
                )}
              </>
            )}
          </Drawer>

          {/* ADD TASK MODAL */}
          <Modal
            title="Add New Task"
            open={isModalOpen}
            width={isMobile ? "calc(100vw - 24px)" : 520}
            onCancel={() => {
              setIsModalOpen(false);
              setSelectedFiles([]);
              form.resetFields();
            }}
            onOk={() => handleSaveTask("modal")}
            okText="Add Task"
            okButtonProps={{
              style: { background: "#1D4ED8" },
            }}
            destroyOnHidden
          >
            <Form
              form={form}
              layout="vertical"
              initialValues={{ priority: "Medium", status: "Pending" }}
              style={{ marginTop: 20 }}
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
                  loading={categoryLoading}
                  options={categories.map((category) => ({
                    label: category.name,
                    value: category._id,
                  }))}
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

              {/* FILE UPLOAD */}
              <Form.Item label="Attachments">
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
          </Modal>
        </Content>
      </Layout>
    </Layout>
  );
}

export default MyTasks;
