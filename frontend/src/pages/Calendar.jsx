

import { useState, useEffect } from "react";

import {
  Layout,
  Typography,
  Card,
  Button,
  Calendar as AntCalendar,
  Badge,
  Modal,
  Form,
  Input,
  DatePicker,
  Space,
  Empty,
  message,
  Select,
  ConfigProvider,
  Spin,
  Grid,
} from "antd";

import {
  LeftOutlined,
  RightOutlined,
  PlusOutlined,
} from "@ant-design/icons";

import dayjs from "dayjs";
import { useLocation, useNavigate } from "react-router-dom";

import Sidebar from "../components/Sidebar";
import StatusCheckbox from "../components/StatusCheckbox";
import { getCategories } from "../services/categoryService";
import { getTasks, createTask } from "../services/taskService";

const { Content } = Layout;
const { Title, Text } = Typography;

function Calendar() {

  const screens = Grid.useBreakpoint();
  const isMobile = screens.md === false;

  const navigate = useNavigate();
  // The dashboard can open this page on one day
  const asked = useLocation().state?.date;

  const [currentDate, setCurrentDate] = useState(() => dayjs(asked || undefined));
  const [selectedDate, setSelectedDate] = useState(() => dayjs(asked || undefined));
  const [isDayOpen, setIsDayOpen] = useState(Boolean(asked));
  const [categories, setCategories] = useState([]);

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form] = Form.useForm();

  // Fetch logged-in user's tasks
  useEffect(() => {
    fetchTasks();
    getCategories().then(setCategories).catch(() => {});
  }, []);

  const fetchTasks = async () => {
    try {
      setLoading(true);

      const data = await getTasks();

      setEvents(data);

    } catch (error) {
      message.error(
        error.response?.data?.detail ||
        "Failed to load calendar tasks"
      );
    } finally {
      setLoading(false);
    }
  };

  // Convert task due date into calendar date format
  const getTaskDate = (task) => {
    return dayjs(task.due_date).format("YYYY-MM-DD");
  };

  // Get badge color based on task status
  const getStatusColor = (status) => {

    if (status === "Completed") {
      return "#38A169";
    }

    if (status === "Pending") {
      return "#E5A000";
    }

    return "#1677FF";
  };

  // Previous month
  const previousMonth = () => {
    setCurrentDate((previous) =>
      previous.subtract(1, "month")
    );
  };

  // Next month
  const nextMonth = () => {
    setCurrentDate((previous) =>
      previous.add(1, "month")
    );
  };

  // Open Add Task modal
  const openAddEvent = () => {

    form.setFieldsValue({
      date: selectedDate,
      priority: "Medium",
    });
    setIsDayOpen(false);

    setIsModalOpen(true);
  };

  // Save task to MongoDB
  const handleAddEvent = async (values) => {

    try {
      setSaving(true);

      // The server reads tasks as form data
      const data = new FormData();
      data.append("title", values.title);
      data.append("category_id", values.category);
      data.append("priority", values.priority);
      data.append("due_date", values.date.format("YYYY-MM-DD"));
      await createTask(data);

      message.success("Task added successfully!");

      setSelectedDate(values.date);
      setCurrentDate(values.date);

      setIsModalOpen(false);
      form.resetFields();

      // Refresh calendar from backend
      await fetchTasks();

    } catch (error) {
      message.error(
        error.response?.data?.detail ||
        "Failed to add task"
      );
    } finally {
      setSaving(false);
    }
  };

  // Display tasks inside calendar date cells
  const dateCellRender = (date) => {

    const dateTasks = events.filter(
      (task) =>
        getTaskDate(task) === date.format("YYYY-MM-DD")
    );

    // Small screens have no room for titles, so mark the day with a dot
    if (isMobile) {
      return dateTasks.length > 0 ? (
        <span
          style={{
            display: "block",
            width: 6,
            height: 6,
            margin: "0 auto",
            borderRadius: "50%",
            background: "#2563EB",
          }}
        />
      ) : null;
    }

    return (
      <div style={{ marginTop: 8 }}>

        {dateTasks.slice(0, 3).map((task) => (

          <div
            key={task._id}
            style={{
              background: "#DCE7FF",
              borderRadius: 5,
              padding: "4px 6px",
              marginBottom: 5,
              overflow: "hidden",
            }}
          >

            <Badge
              color={getStatusColor(task.status)}
              text={
                <Text
                  style={{
                    fontSize: 11,
                    color: "#1E40AF",
                  }}
                >
                  {task.title}
                </Text>
              }
            />

          </div>

        ))}

        {dateTasks.length > 3 && (
          <Text type="secondary" style={{ fontSize: 10 }}>
            +{dateTasks.length - 3} more
          </Text>
        )}

      </div>
    );
  };

  // Get tasks for selected date
  const selectedEvents = events.filter(
    (task) =>
      getTaskDate(task) === selectedDate.format("YYYY-MM-DD")
  );

  return (

    <ConfigProvider
      theme={{
        token: {
          colorPrimary: "#2563EB",
          borderRadius: 10,
          fontFamily: "Arial, sans-serif",
        },
      }}
    >

      <Layout
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "row",
          background: "#F6F9FF",
        }}
      >

        <Sidebar />

        <Layout
          style={{
            flex: 1,
            minWidth: 0,
            background: "#F6F9FF",
          }}
        >

          <Content style={{ padding: 28 }}>

            {/* Page Header */}

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 16,
                marginBottom: 28,
              }}
            >

              <div>

                <Title
                  level={2}
                  style={{
                    color: "#0B1B3F",
                    margin: 0,
                  }}
                >
                  Calendar
                </Title>

                <Text type="secondary">
                  Manage your tasks and schedule
                </Text>

              </div>

              <Button
                type="primary"
                size="large"
                icon={<PlusOutlined />}
                onClick={openAddEvent}
              >
                Add Event
              </Button>

            </div>

            {/* Calendar Card */}

            <Card
              bordered={false}
              style={{
                borderRadius: 16,
                boxShadow: "0 3px 15px rgba(11,27,63,0.05)",
              }}
              styles={{ body: { padding: isMobile ? 12 : 24 } }}
            >

              {/* Calendar Header */}

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                  marginBottom: 24,
                }}
              >

                <div>

                  <Title
                    level={3}
                    style={{
                      margin: 0,
                      color: "#0B1B3F",
                    }}
                  >
                    {currentDate.format("MMMM YYYY")}
                  </Title>

                  <Text type="secondary">
                    Your monthly schedule
                  </Text>

                </div>

                <Space>

                  <Button
                    icon={<LeftOutlined />}
                    onClick={previousMonth}
                  />

                  <Button
                    onClick={() => {
                      setCurrentDate(dayjs());
                      setSelectedDate(dayjs());
                    }}
                  >
                    Today
                  </Button>

                  <Button
                    icon={<RightOutlined />}
                    onClick={nextMonth}
                  />

                </Space>

              </div>

              {/* Monthly Calendar */}

              {loading ? (

                <div style={{ textAlign: "center", padding: 50 }}>
                  <Spin size="large" />
                </div>

              ) : (

                <AntCalendar
                  value={currentDate}
                  headerRender={() => null}
                  fullscreen={!isMobile}
                  onSelect={(date, info) => {
                    setSelectedDate(date);
                    setCurrentDate(date);
                    if (info?.source === "date") setIsDayOpen(true);
                  }}
                  onPanelChange={(date) => {
                    setCurrentDate(date);
                    setSelectedDate(date);
                  }}
                  cellRender={(date, info) => {
                    if (info.type === "date") {
                      return dateCellRender(date);
                    }

                    return null;
                  }}
                />

              )}

            </Card>

          </Content>

        </Layout>

        {/* The tasks of the day that was clicked */}

        <Modal
          title={selectedDate.format("dddd, D MMMM YYYY")}
          open={isDayOpen}
          onCancel={() => setIsDayOpen(false)}
          footer={
            <Button type="primary" icon={<PlusOutlined />} onClick={openAddEvent}>
              Add task on this day
            </Button>
          }
          centered
        >
          {selectedEvents.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No tasks on this day" />
          ) : (
            <div style={{ maxHeight: "60vh", overflowY: "auto" }}>
              {selectedEvents.map((task) => (
                <div className="tp-dash-line" key={task._id}>
                  {task.can_change_status !== false && (
                    <StatusCheckbox
                      taskId={task._id}
                      title={task.title}
                      status={task.status}
                      onChanged={(updated) =>
                        setEvents((all) =>
                          all.map((item) =>
                            item._id === updated._id ? { ...item, ...updated } : item
                          )
                        )
                      }
                    />
                  )}
                  <button
                    type="button"
                    className="tp-dash-open"
                    onClick={() => navigate("/tasks", { state: { openTaskId: task._id } })}
                  >
                    <span style={{ fontWeight: 700 }}>{task.title}</span>
                    <small>
                      {task.priority} priority · {task.status}
                    </small>
                  </button>
                </div>
              ))}
            </div>
          )}
        </Modal>

        {/* Add Task Modal */}

        <Modal
          title="Add New Task"
          open={isModalOpen}
          onCancel={() => {
            setIsModalOpen(false);
            form.resetFields();
          }}
          onOk={() => form.submit()}
          okText="Save Task"
          confirmLoading={saving}
          centered
        >

          <Form
            form={form}
            layout="vertical"
            onFinish={handleAddEvent}
          >

            <Form.Item
              label="Task Name"
              name="title"
              rules={[
                {
                  required: true,
                  message: "Please enter a task name",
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
              label="Due Date"
              name="date"
              rules={[
                {
                  required: true,
                  message: "Please select a date",
                },
              ]}
            >
              <DatePicker
                style={{ width: "100%" }}
                format="DD-MM-YYYY"
              />
            </Form.Item>

            <Form.Item
              label="Category"
              name="category"
              rules={[{ required: true, message: "Please select a category" }]}
              extra={categories.length ? null : "Make a category first, on the Categories page."}
            >
              <Select
                options={categories.map((item) => ({ label: item.name, value: item._id }))}
              />
            </Form.Item>

            <Form.Item label="Priority" name="priority">
              <Select
                options={["High", "Medium", "Low"].map((value) => ({ label: value, value }))}
              />
            </Form.Item>

          </Form>

        </Modal>

      </Layout>

    </ConfigProvider>

  );
}

export default Calendar;
