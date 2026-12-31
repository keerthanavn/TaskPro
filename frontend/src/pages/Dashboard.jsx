import { useCallback, useEffect, useState } from "react";
import dayjs from "dayjs";
import { Button, Card, Col, Empty, FloatButton, Grid, Layout, Row, Spin, Tag, message } from "antd";
import { PlusOutlined, RightOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";

import Sidebar from "../components/Sidebar";
import DashboardHeader from "../components/DashboardHeader";
import StatusCheckbox from "../components/StatusCheckbox";
import TaskStats from "../components/TaskStats";
import api from "../services/api";
import { getTasks } from "../services/taskService";
import { getCategories } from "../services/categoryService";

const { Content } = Layout;

const SHOWN = 5;
const CARD = { height: "100%", borderRadius: 16 };

// One clickable line in the Teams and Recent activity boxes
function Line({ title, note, strong, onClick, children }) {
  return (
    <div className="tp-dash-line">
      <button type="button" className="tp-dash-open" onClick={onClick}>
        <span style={{ fontWeight: strong ? 700 : 500 }}>{title}</span>
        {note && <small>{note}</small>}
      </button>
      {children || <RightOutlined style={{ color: "#5B76B8" }} />}
    </div>
  );
}

function Dashboard() {
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;
  const navigate = useNavigate();

  const [tasks, setTasks] = useState([]);
  const [teams, setTeams] = useState({ teams: [], invitations: [] });
  const [activity, setActivity] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  // Tasks ticked on this visit stay on screen, so a wrong tick can be undone
  const [ticked, setTicked] = useState(() => new Set());

  const fail = (error, text) => message.error(error.response?.data?.detail || text);

  const load = useCallback(() => {
    getTasks()
      .then(setTasks)
      .catch((error) => fail(error, "Failed to fetch tasks"))
      .finally(() => setLoading(false));
    getCategories().then(setCategories).catch(() => {});
    api
      .get("/teams/")
      .then((response) => setTeams(response.data))
      .catch((error) => fail(error, "Failed to load teams"));
    api
      .get("/notifications")
      .then((response) => setActivity(response.data.items.slice(0, SHOWN)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    // The chat pop-up announces its changes
    window.addEventListener("tasksChanged", load);
    return () => window.removeEventListener("tasksChanged", load);
  }, [load]);

  const today = dayjs().format("YYYY-MM-DD");
  const open = tasks.filter((task) => task.status !== "Completed" && !task.cancelled);
  const byDate = (a, b) => (a.due_date || "9999").localeCompare(b.due_date || "9999");
  const dueNow = tasks
    .filter(
      (task) =>
        !task.cancelled &&
        task.due_date &&
        task.due_date <= today &&
        (task.status !== "Completed" || ticked.has(task._id))
    )
    .sort(byDate);
  const comingNext = open.filter((task) => task.due_date > today).sort(byDate);
  const list = dueNow.slice(0, SHOWN);
  const next = comingNext.slice(0, SHOWN - list.length);
  const week = Array.from({ length: 7 }, (_, index) => dayjs().add(index, "day"));

  // Assigned tasks use the creator's category, so they carry its name
  const categoryName = (id) =>
    categories.find((item) => item._id === id)?.name ||
    tasks.find((task) => task.category_id === id)?.category_name ||
    "Unknown";

  const openTask = (id) => navigate("/tasks", { state: { openTaskId: id } });
  const newTask = () => navigate("/tasks", { state: { add: true } });

  const replaceTask = (updated) => {
    setTicked((ids) => new Set(ids).add(updated._id));
    setTasks((all) =>
      all.map((task) => (task._id === updated._id ? { ...task, ...updated } : task))
    );
  };

  const answer = async (teamId, accept) => {
    try {
      await api.post(`/teams/${teamId}/invitation`, { accept });
      message.success(accept ? "You joined the team" : "Invitation declined");
      load();
    } catch (error) {
      fail(error, "Unable to answer the invitation");
    }
  };

  const openNotice = (item) => {
    api.post("/notifications/read", { id: item._id }).catch(() => {});
    if (item.task_id) openTask(item.task_id);
    else navigate("/teams");
  };

  const due = (task) => {
    if (!task.due_date) return "No date";
    if (task.due_date === today) return "Today";
    return task.due_date < today
      ? `Late, was due ${dayjs(task.due_date).format("D MMM")}`
      : dayjs(task.due_date).format("ddd, D MMM");
  };

  const taskLine = (task) => (
    <div className="tp-dash-line" key={task._id}>
      {task.can_change_status !== false && (
        <StatusCheckbox
          taskId={task._id}
          title={task.title}
          status={task.status}
          onChanged={replaceTask}
        />
      )}
      <button type="button" className="tp-dash-open" onClick={() => openTask(task._id)}>
        <span
          style={{
            fontWeight: 700,
            textDecoration: task.status === "Completed" ? "line-through" : "none",
          }}
        >
          {task.title}
        </span>
        <small
          style={
            task.due_date < today && task.status !== "Completed"
              ? { color: "#B42318", fontWeight: 700 }
              : undefined
          }
        >
          {due(task)}
        </small>
      </button>
      {task.priority === "High" && <Tag color="red">High</Tag>}
    </div>
  );

  return (
    <Layout style={{ minHeight: "100vh", flexDirection: "row", background: "#F6F9FF" }}>
      <Sidebar />

      <Layout style={{ background: "#F6F9FF", minWidth: 0, flex: "1 1 0%" }}>
        <Content style={{ padding: isMobile ? 16 : 24, minWidth: 0 }}>
          <DashboardHeader
            dueToday={open.filter((task) => task.due_date === today).length}
            highToday={
              open.filter((task) => task.due_date === today && task.priority === "High").length
            }
            onNewTask={newTask}
          />

          <TaskStats
            tasks={tasks.filter((task) => !task.cancelled)}
            dueToday={open.filter((task) => task.due_date === today)}
            categoryName={categoryName}
          />

          <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
            <Col xs={24} xl={8}>
              <Card
                variant="borderless"
                style={CARD}
                title="Today"
                extra={
                  <Button type="link" onClick={() => navigate("/tasks")}>
                    All tasks
                  </Button>
                }
              >
                {loading ? (
                  <Spin />
                ) : list.length + next.length === 0 ? (
                  <Empty description="You are all caught up">
                    <Button type="primary" onClick={newTask}>
                      Add a task
                    </Button>
                  </Empty>
                ) : (
                  <>
                    {list.length === 0 && <p className="tp-dash-label">Nothing due today</p>}
                    {list.map(taskLine)}
                    {next.length > 0 && <p className="tp-dash-label">Coming next</p>}
                    {next.map(taskLine)}
                  </>
                )}
                {dueNow.length > SHOWN && (
                  <Button type="link" style={{ padding: 0 }} onClick={() => navigate("/tasks")}>
                    {dueNow.length - SHOWN} more
                  </Button>
                )}
              </Card>
            </Col>

            <Col xs={24} md={12} xl={8}>
              <Card
                variant="borderless"
                style={CARD}
                title="My teams"
                extra={
                  <Button type="link" onClick={() => navigate("/teams")}>
                    All teams
                  </Button>
                }
              >
                {teams.invitations.map((invite) => (
                  <Line
                    key={invite.team_id}
                    strong
                    title={`${invite.invited_by} invited you to ${invite.name}`}
                    note="Waiting for your answer"
                    onClick={() => navigate("/teams")}
                  >
                    <Button type="primary" onClick={() => answer(invite.team_id, true)}>
                      Accept
                    </Button>
                    <Button onClick={() => answer(invite.team_id, false)}>Decline</Button>
                  </Line>
                ))}
                {teams.teams.map((team) => {
                  const mine = open.filter(
                    (task) => task.team_id === team._id && task.can_change_status !== false
                  ).length;

                  return (
                    <Line
                      key={team._id}
                      strong
                      title={team.name}
                      note={`${team.member_count} ${team.member_count === 1 ? "member" : "members"} · ${
                        mine ? `${mine} open for you` : "nothing open for you"
                      }`}
                      onClick={() => navigate(`/teams/${team._id}`)}
                    />
                  );
                })}
                {!teams.teams.length && !teams.invitations.length && (
                  <Empty description="You are not in a team yet" />
                )}
              </Card>
            </Col>

            <Col xs={24} md={12} xl={8}>
              <Card variant="borderless" style={CARD} title="Recent activity">
                {activity.length === 0 ? (
                  <Empty description="Nothing new yet" />
                ) : (
                  activity.map((item) => (
                    <Line
                      key={item._id}
                      strong={!item.read}
                      title={item.text}
                      note={dayjs(item.created_at).format("D MMM, h:mm A")}
                      onClick={() => openNotice(item)}
                    />
                  ))
                )}
              </Card>
            </Col>
          </Row>

          <Card variant="borderless" style={{ marginTop: 16, borderRadius: 16 }} title="Next 7 days">
            <div className="tp-week">
              {week.map((day, index) => {
                const date = day.format("YYYY-MM-DD");
                const count = open.filter((task) => task.due_date === date).length;

                return (
                  <button
                    type="button"
                    key={date}
                    className={index === 0 ? "tp-day tp-today" : "tp-day"}
                    onClick={() => navigate("/calendar", { state: { date } })}
                    aria-label={`${day.format("dddd D MMMM")}, ${count} open tasks`}
                  >
                    <small>{day.format("ddd")}</small>
                    <strong>{day.date()}</strong>
                    <span className={count ? "tp-count" : "tp-count tp-none"}>{count}</span>
                  </button>
                );
              })}
            </div>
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
