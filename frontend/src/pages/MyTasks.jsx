

import { useEffect, useState } from "react";
import dayjs from "dayjs";
import axios from "axios";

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
} from "antd";

import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  SearchOutlined,
} from "@ant-design/icons";

import Sidebar from "../components/Sidebar";

const { Content } = Layout;
const { Title, Text } = Typography;

const API_URL = "http://127.0.0.1:8000/tasks";

// Get JWT token for authenticated requests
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
  const [filterStatus, setFilterStatus] = useState("All");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);

  const [form] = Form.useForm();

  // Convert backend task data into frontend format
  const formatTask = (task) => ({
    ...task,
    id: task._id,
    dueDate: task.due_date,
  });

  // GET ALL TASKS
  const fetchTasks = async () => {
    try {
      setLoading(true);

      const response = await axios.get(
        `${API_URL}/`,
        getAuthConfig()
      );

      setTasks(response.data.map(formatTask));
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

  // Fetch tasks when page opens
  useEffect(() => {
    fetchTasks();
  }, []);

  // OPEN ADD TASK MODAL
  const openAddModal = () => {
    setEditingTask(null);

    form.resetFields();

    form.setFieldsValue({
      priority: "Medium",
      status: "Pending",
    });

    setIsModalOpen(true);
  };

  // OPEN EDIT TASK MODAL
  const openEditModal = (record) => {
    setEditingTask(record);

    form.setFieldsValue({
      title: record.title,
      description: record.description,
      category: record.category,
      dueDate: record.dueDate
        ? dayjs(record.dueDate)
        : null,
      priority: record.priority,
      status: record.status,
    });

    setIsModalOpen(true);
  };

  // CREATE OR UPDATE TASK
  const handleSaveTask = async () => {
    try {
      const values = await form.validateFields();

      const taskData = {
        title: values.title,
        description: values.description || "",
        category: values.category,
        due_date: values.dueDate.format("YYYY-MM-DD"),
        priority: values.priority,
        status: values.status,
      };

      if (editingTask) {
        // UPDATE TASK
        const response = await axios.put(
          `${API_URL}/${editingTask.id}`,
          taskData,
          getAuthConfig()
        );

        const updatedTask = formatTask(response.data.task);

        setTasks((previousTasks) =>
          previousTasks.map((task) =>
            task.id === editingTask.id
              ? updatedTask
              : task
          )
        );

        message.success("Task updated successfully");
      } else {
        // CREATE TASK
        const response = await axios.post(
          `${API_URL}/`,
          taskData,
          getAuthConfig()
        );

        const newTask = formatTask(response.data.task);

        setTasks((previousTasks) => [
          ...previousTasks,
          newTask,
        ]);

        message.success("Task added successfully");
      }

      setIsModalOpen(false);
      form.resetFields();
      setEditingTask(null);

    } catch (error) {
      if (error.errorFields) {
        // Ant Design displays form validation errors.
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

    const matchesStatus =
      filterStatus === "All" ||
      task.status === filterStatus;

    return matchesSearch && matchesStatus;
  });

  // TABLE COLUMNS
  const columns = [
    {
      title: "Task Name",
      dataIndex: "title",
      key: "title",
      render: (title) => (
        <Text strong style={{ color: "#33264F" }}>
          {title}
        </Text>
      ),
    },
    {
      title: "Description",
      dataIndex: "description",
      key: "description",
    },
    {
      title: "Category",
      dataIndex: "category",
      key: "category",
    },
    {
      title: "Due Date",
      dataIndex: "dueDate",
      key: "dueDate",
    },
    {
      title: "Priority",
      dataIndex: "priority",
      key: "priority",
      render: (priority) => (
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
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status) => (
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
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_, record) => (
        <Space size="middle">
          <Button
            type="text"
            icon={<EditOutlined />}
            style={{ color: "#8B6FD6" }}
            onClick={() => openEditModal(record)}
          />

          <Popconfirm
            title="Delete this task?"
            description="Are you sure you want to delete this task?"
            onConfirm={() => handleDeleteTask(record.id)}
            okText="Yes"
            cancelText="No"
          >
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Layout
      style={{
        minHeight: "100vh",
        width: "100%",
        maxWidth: "100%",
        flexDirection: "row",
        background: "#FAF8FF",
      }}
    >
      {/* SIDEBAR */}
      <Sidebar />

      {/* MAIN CONTENT */}
      <Layout
        style={{
          background: "#FAF8FF",
          flex: 1,
          minWidth: 0,
        }}
      >
        <Content style={{ padding: 20 }}>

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
                  color: "#33264F",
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
                background: "#8B6FD6",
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
                marginBottom: 24,
                width: "100%",
              }}
            >
              <Input
                placeholder="Search tasks..."
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                style={{ width: 250 }}
                allowClear
              />

              <Select
                value={filterStatus}
                onChange={setFilterStatus}
                style={{ width: 160 }}
                options={[
                  { label: "All Tasks", value: "All" },
                  { label: "Pending", value: "Pending" },
                  { label: "In Progress", value: "In Progress" },
                  { label: "Completed", value: "Completed" },
                ]}
              />
            </Space>

            <Table
              columns={columns}
              dataSource={filteredTasks}
              rowKey="id"
              loading={loading}
              pagination={{
                pageSize: 5,
                showSizeChanger: false,
              }}
              scroll={{ x: "max-content" }}
            />
          </Card>

          {/* ADD / EDIT MODAL */}
          <Modal
            title={editingTask ? "Edit Task" : "Add New Task"}
            open={isModalOpen}
            onCancel={() => {
              setIsModalOpen(false);
              setEditingTask(null);
              form.resetFields();
            }}
            onOk={handleSaveTask}
            okText={editingTask ? "Update Task" : "Add Task"}
            okButtonProps={{
              style: { background: "#8B6FD6" },
            }}
            destroyOnHidden
          >
            <Form
              form={form}
              layout="vertical"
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
                name="category"
                rules={[
                  {
                    required: true,
                    message: "Please enter task category",
                  },
                ]}
              >
                <Input placeholder="Example: Learning, Development" />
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
            </Form>
          </Modal>

        </Content>
      </Layout>
    </Layout>
  );
}

export default MyTasks;
