
import { API_URL as SERVER_URL } from "../config";
import { useEffect, useState } from "react";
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
  message,
  Upload,
  Grid,
} from "antd";

import {
  PlusOutlined,
  SearchOutlined,
  UploadOutlined,
  ReloadOutlined,
  ArrowLeftOutlined,
} from "@ant-design/icons";

import Sidebar from "../components/Sidebar";
import TaskFilters from "../components/TaskFilters";
import StatusCheckbox from "../components/StatusCheckbox";
import TaskPanel from "../components/TaskPanel";
import { treeCell } from "../components/treeCell";
import SubtaskCell from "../components/SubtaskCell";
import { NO_FILTERS, matchesFilters } from "../components/taskFilter";

const { Content } = Layout;
const { Title, Text } = Typography;

const TASKS_URL = `${SERVER_URL}/tasks`;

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
  // The task shown in the side panel
  const [openTaskId, setOpenTaskId] = useState(null);

  // The Dashboard can ask this page to open a task or the Add Task form
  const location = useLocation();
  const navigate = useNavigate();

  const [isModalOpen, setIsModalOpen] = useState(
    () => location.state?.add === true
  );
  const [categories, setCategories] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(false);

  const [form] = Form.useForm();

  const [selectedFiles, setSelectedFiles] = useState([]);

  // Responsive breakpoint
  const screens = Grid.useBreakpoint();
  const isMobile = screens.md === false;


  // Convert backend task data into frontend format
  const formatTask = (task, categoryList = categories) => {
    const matchedCategory = categoryList.find(
      (category) => category._id === task.category_id
    );

    return {
      ...task,
      id: task._id || task.id,
      dueDate: task.due_date,
      category: matchedCategory?.name || task.category_name || "Unknown",
      attachments: task.attachments || [],
    };
  };

  // GET ALL CATEGORIES
  const fetchCategories = async () => {
    try {
      setCategoryLoading(true);

      const response = await axios.get(
        `${SERVER_URL}/categories/`,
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
        `${TASKS_URL}/`,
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

      if (openTaskId) setOpenTaskId(openTaskId);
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
    setSelectedFiles([]);

    form.resetFields();

    form.setFieldsValue({
      priority: "Medium",
      status: "Pending",
    });

    setIsModalOpen(true);
  };

  // A notification was clicked while this page is open
  useEffect(() => {
    const open = (event) => setOpenTaskId(event.detail);

    window.addEventListener("openTask", open);
    return () => window.removeEventListener("openTask", open);
  });

  // CREATE TASK
  const handleSaveTask = async () => {
    try {
      const values = await form.validateFields();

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

      const response = await axios.post(
        `${TASKS_URL}/`,
        formData,
        getAuthConfig()
      );

      const newTask = formatTask(response.data.task);

      setTasks((previousTasks) => [...previousTasks, newTask]);

      setIsModalOpen(false);
      form.resetFields();
      setSelectedFiles([]);

      message.success("Task added successfully");
    } catch (error) {
      if (error.errorFields) {
        return;
      }

      console.error(error);

      message.error(error.response?.data?.detail || "Unable to save task");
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

  const changeTask = (id, change) =>
    setTasks((list) =>
      list.map((task) => (task.id === id ? change(task) : task))
    );

  const changeSubtasks = (taskId, change) =>
    setTasks((list) =>
      list.map((task) =>
        task.id === taskId ? { ...task, subtasks: change(task.subtasks) } : task
      )
    );

  const changeSubtask = (taskId, subtaskId, done) =>
    changeSubtasks(taskId, (subtasks) =>
      subtasks.map((item) =>
        item._id === subtaskId
          ? { ...item, done, status: done ? "Completed" : "Pending" }
          : item
      )
    );

  // Subtasks are child rows of their task, so they stay on its page
  const rows = filteredTasks.map((task) => ({
    ...task,
    children: task.subtasks?.length
      ? task.subtasks.map((subtask, index) => ({
          last: index === task.subtasks.length - 1,
          id: `${task.id}:${subtask._id}`,
          title: subtask.title,
          dueDate: subtask.due_date,
          priority: subtask.priority,
          status: subtask.status,
          category: "",
          subtask,
          parent: task,
        }))
      : undefined,
  }));

  // MAIN TABLE (category and priority are hidden on phones)
  const columns = [
    {
      key: "done",
      width: 44,
      render: (_, record) =>
        record.parent || record.can_change_status === false ? null : (
        <StatusCheckbox
          taskId={record.id}
          title={record.title}
          status={record.status}
          onChanged={(updated) =>
            setTasks((list) =>
              list.map((task) =>
                task.id === record.id
                  ? { ...task, ...formatTask(updated) }
                  : task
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
      onCell: treeCell,
      render: (title, record) =>
        record.parent ? (
          <SubtaskCell
            taskId={record.parent.id}
            subtask={record.subtask}
            canChange={record.subtask.can_change}
            onDone={(done) =>
              changeSubtask(record.parent.id, record.subtask._id, done)
            }
          />
        ) : (
        <>
          <Text
            strong
            style={{
              color: "#0B1B3F",
              overflowWrap: "anywhere",
            }}
          >
            {title}
          </Text>
          {record.team_name && (
            <div>
              <Tag color="blue">Team: {record.team_name}</Tag>
            </div>
          )}
        </>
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
        background: "#F6F9FF",
      }}
    >
      <Sidebar />

      <Layout
        style={{
          background: "#F6F9FF",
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
                background: "#2563EB",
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
              dataSource={rows}
              expandable={{
                // Always open, with no expand button
                expandedRowKeys: rows.map((row) => row.id),
                expandIcon: () => null,
                indentSize: 0,
              }}
              rowClassName={(record) => (record.parent ? "tp-sub-row" : "")}
              rowKey="id"
              loading={loading}
              pagination={{
                pageSize: 10,
                showSizeChanger: false,
              }}
              tableLayout="fixed"
              // Phones slide sideways instead of squeezing the names
              scroll={isMobile ? { x: 540 } : undefined}
              onRow={(record) => ({
                // A subtask row opens its task
                onClick: () => setOpenTaskId((record.parent || record).id),
                style: {
                  cursor: "pointer",
                },
              })}
            />
          </Card>

          <TaskPanel
            taskId={openTaskId}
            onClose={() => setOpenTaskId(null)}
            onTaskChanged={(updated) =>
              changeTask(updated.id, (task) => ({
                ...task,
                ...formatTask(updated),
              }))
            }
            onSubtasksChanged={changeSubtasks}
            onDeleted={(id) =>
              setTasks((list) => list.filter((task) => task.id !== id))
            }
          />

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
            onOk={() => handleSaveTask()}
            okText="Add Task"
            okButtonProps={{
              style: { background: "#2563EB" },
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
