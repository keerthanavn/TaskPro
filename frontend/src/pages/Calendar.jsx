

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
  Tag,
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
  CalendarOutlined,
} from "@ant-design/icons";

import dayjs from "dayjs";

import Sidebar from "../components/Sidebar";
import { getTasks, createTask } from "../services/taskService";

const { Content } = Layout;
const { Title, Text } = Typography;

function Calendar() {

  const screens = Grid.useBreakpoint();
  const isMobile = screens.md === false;

  const [currentDate, setCurrentDate] = useState(dayjs());
  const [selectedDate, setSelectedDate] = useState(dayjs());

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form] = Form.useForm();

  // Fetch logged-in user's tasks
  useEffect(() => {
    fetchTasks();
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
      category: "Task",
    });

    setIsModalOpen(true);
  };

  // Save task to MongoDB
  const handleAddEvent = async (values) => {

    try {
      setSaving(true);

      await createTask({
        title: values.title,
        category: values.category,
        due_date: values.date.format("YYYY-MM-DD"),
      });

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
                  onSelect={(date) => {
                    setSelectedDate(date);
                    setCurrentDate(date);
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

            {/* Selected Date Tasks */}

            <Card
              bordered={false}
              style={{
                marginTop: 24,
                borderRadius: 16,
                boxShadow: "0 3px 15px rgba(11,27,63,0.05)",
              }}
            >

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                  marginBottom: 20,
                }}
              >

                <div>

                  <Space>

                    <CalendarOutlined
                      style={{
                        color: "#2563EB",
                        fontSize: 20,
                      }}
                    />

                    <Title level={4} style={{ margin: 0 }}>
                      {selectedDate.format("DD MMMM YYYY")}
                    </Title>

                  </Space>

                  <div style={{ marginTop: 5 }}>
                    <Text type="secondary">
                      Tasks scheduled for this day
                    </Text>
                  </div>

                </div>

                <Tag color="purple">
                  {selectedEvents.length} Tasks
                </Tag>

              </div>

              {selectedEvents.length > 0 ? (

                selectedEvents.map((task) => (

                  <Card
                    key={task._id}
                    size="small"
                    style={{
                      marginBottom: 10,
                      background: "#F6F9FF",
                      borderRadius: 10,
                      border: "1px solid #DCE7FF",
                    }}
                  >

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >

                      <Text strong>
                        {task.title}
                      </Text>

                      <Space>

                        <Tag color="purple">
                          {task.category}
                        </Tag>

                        <Tag color={
                          task.status === "Completed"
                            ? "success"
                            : task.status === "Pending"
                            ? "warning"
                            : "processing"
                        }>
                          {task.status}
                        </Tag>

                      </Space>

                    </div>

                  </Card>

                ))

              ) : (

                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="No tasks scheduled for this day"
                />

              )}

            </Card>

          </Content>

        </Layout>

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
              rules={[
                {
                  required: true,
                  message: "Please select a category",
                },
              ]}
            >

              <Select
                options={[
                  { label: "Task", value: "Task" },
                  { label: "Meeting", value: "Meeting" },
                  { label: "Learning", value: "Learning" },
                  { label: "Development", value: "Development" },
                  { label: "Practice", value: "Practice" },
                ]}
              />

            </Form.Item>

          </Form>

        </Modal>

      </Layout>

    </ConfigProvider>

  );
}

export default Calendar;
