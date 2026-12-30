import { useCallback, useEffect, useState } from "react";
import dayjs from "dayjs";
import {
  Button,
  Card,
  Empty,
  FloatButton,
  Grid,
  Layout,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";

import Sidebar from "../components/Sidebar";
import DashboardHeader from "../components/DashboardHeader";
import TaskStats from "../components/TaskStats";
import TaskFilters from "../components/TaskFilters";
import StatusCheckbox from "../components/StatusCheckbox";
import { NO_FILTERS, matchesFilters } from "../components/taskFilter";
import { getTasks } from "../services/taskService";
import { getCategories } from "../services/categoryService";

const { Content } = Layout;
const { Text } = Typography;

const PRIORITY_COLORS = { High: "red", Medium: "orange", Low: "green" };
const STATUS_COLORS = {
  Completed: "success",
  Pending: "warning",
  "In Progress": "processing",
};

function Dashboard() {
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;
  const navigate = useNavigate();

  const [tasks, setTasks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);

  const load = useCallback(
    () =>
      Promise.all([getTasks(), getCategories()])
        .then(([taskList, categoryList]) => {
          setTasks(taskList);
          setCategories(categoryList);
        })
        .catch((error) =>
          message.error(error.response?.data?.detail || "Failed to fetch tasks")
        )
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    load();
    // The chat pop-up announces its changes
    window.addEventListener("tasksChanged", load);
    return () => window.removeEventListener("tasksChanged", load);
  }, [load]);

  // Assigned tasks use the creator's category, so they carry its name
  const categoryName = (id) =>
    categories.find((item) => item._id === id)?.name ||
    tasks.find((task) => task.category_id === id)?.category_name ||
    "Unknown";

  const today = dayjs().format("YYYY-MM-DD");
  const dueToday = tasks.filter(
    (task) => task.due_date === today && task.status !== "Completed"
  );

  const words = search.trim().toLowerCase();
  const rows = tasks
    .filter(
      (task) =>
        matchesFilters(task, filters) &&
        (task.title.toLowerCase().includes(words) ||
          categoryName(task.category_id).toLowerCase().includes(words))
    )
    // Open tasks first, nearest due date on top
    .sort(
      (a, b) =>
        (a.status === "Completed") - (b.status === "Completed") ||
        (a.due_date || "9999").localeCompare(b.due_date || "9999")
    );

  const openTask = (task) =>
    navigate("/tasks", { state: { openTaskId: task._id } });
  const newTask = () => navigate("/tasks", { state: { add: true } });

  const dueLabel = (date) => {
    if (!date) return "-";
    if (date === today) return "Today";
    const value = dayjs(date);
    return value.format(value.year() === dayjs().year() ? "D MMM" : "D MMM YYYY");
  };

  const replaceTask = (updated) =>
    setTasks((list) =>
      list.map((task) => (task._id === updated._id ? updated : task))
    );

  const columns = [
    {
      key: "done",
      width: 44,
      render: (_, task) => (
        <StatusCheckbox
          taskId={task._id}
          title={task.title}
          status={task.status}
          onChanged={replaceTask}
        />
      ),
    },
    {
      title: "Task",
      dataIndex: "title",
      render: (title, task) => (
        <>
          <Button
            type="link"
            onClick={(e) => {
              e.stopPropagation();
              openTask(task);
            }}
            style={{
              padding: 0,
              height: "auto",
              whiteSpace: "normal",
              textAlign: "left",
              color: "#0B1B3F",
              fontWeight: 700,
              overflowWrap: "anywhere",
            }}
          >
            {title}
          </Button>
          {isMobile && (
            <div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {task.priority} · {categoryName(task.category_id)} ·{" "}
                {dueLabel(task.due_date)} · {task.status}
              </Text>
            </div>
          )}
        </>
      ),
    },
    ...(isMobile
      ? []
      : [
          {
            title: "Category",
            dataIndex: "category_id",
            width: 150,
            render: categoryName,
          },
          { title: "Due", dataIndex: "due_date", width: 140, render: dueLabel },
          {
            title: "Priority",
            dataIndex: "priority",
            width: 110,
            render: (value) =>
              value ? <Tag color={PRIORITY_COLORS[value]}>{value}</Tag> : "-",
          },
          {
            title: "Status",
            dataIndex: "status",
            width: 130,
            render: (value) => <Tag color={STATUS_COLORS[value]}>{value}</Tag>,
          },
        ]),
  ];

  return (
    <Layout style={{ minHeight: "100vh", flexDirection: "row", background: "#F6F9FF" }}>
      <Sidebar />

      <Layout style={{ background: "#F6F9FF", minWidth: 0, flex: "1 1 0%" }}>
        <Content style={{ padding: isMobile ? 16 : 24, minWidth: 0 }}>
          <DashboardHeader
            dueToday={dueToday.length}
            highToday={dueToday.filter((task) => task.priority === "High").length}
            search={search}
            onSearch={setSearch}
            onNewTask={newTask}
          />

          <TaskStats tasks={tasks} dueToday={dueToday} categoryName={categoryName} />

          <div style={{ margin: "20px 0 16px" }}>
            <TaskFilters value={filters} onChange={setFilters} categories={categories} />
          </div>

          <Card variant="borderless" styles={{ body: { padding: isMobile ? 8 : 16 } }}>
            <Table
              columns={columns}
              dataSource={rows}
              rowKey="_id"
              loading={loading}
              pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
              locale={{
                emptyText: (
                  <Empty
                    description={
                      tasks.length ? "No tasks match these filters" : "No tasks available"
                    }
                  />
                ),
              }}
              onRow={(task) => ({
                onClick: () => openTask(task),
                style: { cursor: "pointer" },
              })}
            />
          </Card>

          {isMobile && (
            <FloatButton
              type="primary"
              icon={<PlusOutlined />}
              aria-label="New task"
              onClick={newTask}
              style={{ right: 16, bottom: 72, width: 52, height: 52, zIndex: 800 }}
            />
          )}
        </Content>
      </Layout>
    </Layout>
  );
}

export default Dashboard;
