import { useCallback, useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Layout,
  Row,
  Spin,
  Tabs,
  Tag,
  Typography,
} from "antd";
import {
  BulbOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  HistoryOutlined,
  ReloadOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import Sidebar from "../components/Sidebar";
import { errorText } from "../components/chat/taskDisplay";
import { getInsights, getReport } from "../services/reportService";

const { Content } = Layout;
const { Title, Text } = Typography;

// Status colours, always shown with a name and an icon, never colour alone
const PARTS = {
  completed: { label: "Completed", color: "#15803D", icon: <CheckCircleOutlined /> },
  in_progress: { label: "In Progress", color: "#2563EB", icon: <SyncOutlined /> },
  pending: { label: "Pending", color: "#D98E04", icon: <ClockCircleOutlined /> },
  overdue: { label: "Overdue", color: "#D62F2F", icon: <ExclamationCircleOutlined /> },
  older_overdue: { label: "Older overdue", color: "#9B1C1C", icon: <HistoryOutlined /> },
  upcoming: { label: "Coming up", color: "#6D4AFF", icon: <CalendarOutlined /> },
};

const STATUS_KEYS = ["completed", "in_progress", "pending", "overdue"];

const CARD = { borderRadius: 16, height: "100%", boxShadow: "0 2px 10px rgba(11, 27, 63, 0.06)" };

const currentParams = () => ({
  today: dayjs().format("YYYY-MM-DD"),
  tz_offset_minutes: new Date().getTimezoneOffset(),
});

const statusKey = (task, today) => {
  if (task.status === "Completed") return "completed";
  if (task.due_date && task.due_date < today) return "overdue";
  return task.status === "In Progress" ? "in_progress" : "pending";
};

function Dot({ color }) {
  return (
    <span
      style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: color, marginRight: 8 }}
    />
  );
}

// Box shown on hover: the count and the first few task names
function Hover({ title, tasks }) {
  return (
    <div
      style={{
        background: "#FFFFFF",
        border: "1px solid #DCE4F5",
        borderRadius: 12,
        padding: "10px 14px",
        boxShadow: "0 8px 24px rgba(11, 27, 63, 0.14)",
        maxWidth: 260,
      }}
    >
      <Text strong>
        {title}: {tasks.length}
      </Text>
      {tasks.slice(0, 4).map((task, index) => (
        <div key={index}>
          <Text ellipsis style={{ maxWidth: 230 }}>
            • {task.title}
          </Text>
        </div>
      ))}
      {tasks.length > 4 && <Text type="secondary">+{tasks.length - 4} more</Text>}
    </div>
  );
}

function Tile({ part, label, value, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={{
        width: "100%",
        textAlign: "left",
        cursor: "pointer",
        background: active ? `${part.color}12` : "#FFFFFF",
        border: `2px solid ${active ? part.color : "#E6ECF8"}`,
        borderRadius: 16,
        padding: "14px 16px",
        font: "inherit",
      }}
    >
      <span style={{ color: part.color, fontSize: 20 }}>{part.icon}</span>
      <div style={{ fontSize: 30, fontWeight: 700, color: "#0B1B3F", lineHeight: 1.3 }}>{value}</div>
      <div style={{ color: "#4A5878", fontWeight: 600 }}>{label}</div>
    </button>
  );
}

function TaskList({ title, color, tasks }) {
  return (
    <Card
      style={CARD}
      title={
        <>
          <Dot color={color} />
          {title} ({tasks.length})
        </>
      }
      styles={{ body: { maxHeight: 320, overflowY: "auto" } }}
    >
      {tasks.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No tasks here" />
      ) : (
        tasks.map((task, index) => (
          <div
            key={index}
            style={{
              borderLeft: `4px solid ${color}`,
              background: "#F8FAFF",
              borderRadius: 10,
              padding: "10px 14px",
              marginBottom: 8,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <Text strong style={{ overflowWrap: "anywhere" }}>
                {task.title}
              </Text>
              <br />
              <Text type="secondary">Due {dayjs(task.due_date).format("D MMM YYYY")}</Text>
            </div>
            <Tag>{task.priority}</Tag>
          </div>
        ))
      )}
    </Card>
  );
}

function Insights({ period }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Requested by the user, so that opening the page costs no AI call
  const generate = async () => {
    setLoading(true);
    setError(null);

    try {
      setResult(await getInsights(period, currentParams()));
    } catch (err) {
      setError(errorText(err, "Unable to generate observations"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      title={period === "daily" ? "AI observations and suggestions" : "AI weekly observations"}
      style={{ borderRadius: 14, marginTop: 16 }}
      extra={
        <Button type="primary" icon={<BulbOutlined />} loading={loading} onClick={generate}>
          {result ? "Regenerate" : "Generate"}
        </Button>
      }
    >
      {error && <Alert type="error" showIcon title={error} />}
      {!error && !result && (
        <Text type="secondary">
          Select Generate to have AI comment on these numbers.
        </Text>
      )}
      {result?.message && <Text>{result.message}</Text>}
      {!error && result && !result.message && (
        <Row gutter={[24, 12]}>
          {[
            ["Observations", result.observations],
            [
              period === "daily" ? "Suggestions" : "Suggestions for next week",
              result.recommendations,
            ],
          ].map(([heading, lines]) => (
            <Col xs={24} md={12} key={heading}>
              <Text strong>{heading}</Text>
              <ul style={{ paddingLeft: 20 }}>
                {lines.map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
            </Col>
          ))}
        </Row>
      )}
    </Card>
  );
}

function Report({ period }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState(null);
  const request = useRef(0);

  // State is only set once the server answers, so this is safe in an effect
  const load = useCallback(() => {
    const id = (request.current += 1);

    return getReport(period, currentParams())
      .then((data) => {
        if (id !== request.current) return;
        setReport(data);
        setError(null);
        // Old AI text must not sit beside new numbers
        setVersion((value) => value + 1);
      })
      .catch((err) => {
        if (id === request.current) {
          setError(errorText(err, "Unable to load the report"));
        }
      })
      .finally(() => {
        if (id === request.current) setLoading(false);
      });
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  const reload = () => {
    setLoading(true);
    setError(null);
    load();
  };

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        title={error}
        action={<Button onClick={reload}>Retry</Button>}
      />
    );
  }

  if (loading || !report) return <Spin size="large" />;

  const { summary, groups, data_notes: notes } = report;
  const daily = period === "daily";
  const today = daily ? report.date : report.today;

  const labels = {
    ...Object.fromEntries(Object.entries(PARTS).map(([key, part]) => [key, part.label])),
    ...(daily
      ? { overdue: "Overdue", upcoming: "Next 7 days" }
      : { overdue: "Overdue this week", older_overdue: "Older overdue", upcoming: "Next week" }),
  };

  const tiles = [
    ...STATUS_KEYS,
    ...(groups.older_overdue?.length ? ["older_overdue"] : []),
    "upcoming",
  ];

  // Daily "overdue" is from earlier days, so it is not a slice of today's tasks
  const slices = STATUS_KEYS.filter((key) => !(daily && key === "overdue"))
    .map((key) => ({ key, value: groups[key].length, fill: PARTS[key].color }))
    .filter((slice) => slice.value > 0);

  // Start on whatever needs attention first
  const active =
    selected ||
    ["overdue", "older_overdue", "in_progress", "pending", "completed", "upcoming"].find(
      (key) => groups[key]?.length
    ) ||
    "pending";

  const bars = report.days.map((day) => {
    const row = { ...day, label: `${day.day} ${dayjs(day.date).format("D")}` };
    STATUS_KEYS.forEach((key) => {
      row[key] = day.tasks.filter((task) => statusKey(task, today) === key).length;
    });
    return row;
  });
  const barKeys = STATUS_KEYS.filter((key) => bars.some((row) => row[key] > 0));
  const day = bars.find((row) => row.date === selected);

  const list = day
    ? { title: `Tasks on ${dayjs(day.date).format("ddd, D MMM")}`, color: "#2563EB", tasks: day.tasks }
    : { title: labels[active] || "Tasks", color: PARTS[active]?.color || "#2563EB", tasks: groups[active] || [] };

  const done = daily ? summary.completed_today : summary.completed_in_week;

  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: 12,
        }}
      >
        <Text type="secondary">
          {daily
            ? dayjs(report.date).format("dddd, D MMMM YYYY")
            : `${dayjs(report.start).format("D MMM")} to ${dayjs(report.end).format("D MMM YYYY")}`}
          {" · Select a card or a chart to see its tasks"}
        </Text>
        <Button icon={<ReloadOutlined />} onClick={reload}>
          Refresh
        </Button>
      </div>

      <Row gutter={[12, 12]}>
        {tiles.map((key) => (
          <Col xs={12} md={8} xl={{ flex: 1 }} key={key}>
            <Tile
              part={PARTS[key]}
              label={labels[key]}
              value={groups[key].length}
              active={!day && active === key}
              onClick={() => setSelected(key)}
            />
          </Col>
        ))}
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={10}>
          <Card title={daily ? "Today's progress" : "This week's progress"} style={CARD}>
            {slices.length === 0 ? (
              <Empty description={daily ? "No tasks due today" : "No tasks due this week"} />
            ) : (
              <div style={{ position: "relative" }}>
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={slices}
                      dataKey="value"
                      nameKey="key"
                      innerRadius={78}
                      outerRadius={112}
                      paddingAngle={slices.length > 1 ? 2 : 0}
                      cornerRadius={6}
                      cursor="pointer"
                      onClick={(slice) => setSelected(slice.key ?? slice.payload?.key)}
                    />
                    <Tooltip
                      wrapperStyle={{ zIndex: 5 }}
                      content={({ active: shown, payload }) =>
                        shown && payload?.length ? (
                          <Hover title={labels[payload[0].payload.key]} tasks={groups[payload[0].payload.key]} />
                        ) : null
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    pointerEvents: "none",
                  }}
                >
                  <div style={{ fontSize: 34, fontWeight: 700, color: "#0B1B3F" }}>
                    {Math.round(summary.completion_percentage)}%
                  </div>
                  <Text type="secondary">
                    {summary.completed} of {summary.total} done
                  </Text>
                </div>
              </div>
            )}
            <div style={{ textAlign: "center" }}>
              {slices.map((slice) => (
                <span key={slice.key} style={{ marginRight: 16, whiteSpace: "nowrap" }}>
                  <Dot color={slice.fill} />
                  {PARTS[slice.key].label} {slice.value}
                </span>
              ))}
              <div>
                <Text type="secondary">
                  {done} task{done === 1 ? "" : "s"} finished {daily ? "today" : "this week"}
                </Text>
              </div>
            </div>
          </Card>
        </Col>

        <Col xs={24} lg={14}>
          <TaskList {...list} />
        </Col>

        <Col span={24}>
          <Card title={daily ? "Coming up, day by day" : "This week, day by day"} style={CARD}>
            {barKeys.length === 0 ? (
              <Empty description={daily ? "Nothing due in the next 7 days" : "No tasks due this week"} />
            ) : (
              <>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart
                    data={bars}
                    style={{ cursor: "pointer" }}
                    onClick={(state) => {
                      const row = bars[Number(state?.activeTooltipIndex ?? NaN)];
                      if (row) setSelected(row.date);
                    }}
                  >
                    <CartesianGrid vertical={false} stroke="#E6ECF8" />
                    <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#C9D4EC" }} />
                    <YAxis allowDecimals={false} width={32} tickLine={false} axisLine={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(37, 99, 235, 0.07)" }}
                      content={({ active: shown, payload }) =>
                        shown && payload?.length ? (
                          <Hover
                            title={dayjs(payload[0].payload.date).format("ddd, D MMM")}
                            tasks={payload[0].payload.tasks}
                          />
                        ) : null
                      }
                    />
                    {barKeys.map((key) => (
                      <Bar key={key} dataKey={key} stackId="day" maxBarSize={44} stroke="#FFFFFF" strokeWidth={2} radius={4}>
                        {bars.map((row) => (
                          <Cell
                            key={row.date}
                            fill={PARTS[key].color}
                            fillOpacity={day && day.date !== row.date ? 0.35 : 1}
                          />
                        ))}
                      </Bar>
                    ))}
                  </BarChart>
                </ResponsiveContainer>
                <div style={{ textAlign: "center" }}>
                  {barKeys.map((key) => (
                    <span key={key} style={{ marginRight: 16, whiteSpace: "nowrap" }}>
                      <Dot color={PARTS[key].color} />
                      {PARTS[key].label}
                    </span>
                  ))}
                </div>
              </>
            )}
          </Card>
        </Col>
      </Row>

      {(notes.completed_without_date > 0 || notes.without_due_date > 0) && (
        <Alert
          type="info"
          showIcon
          style={{ marginTop: 16 }}
          title={[
            notes.completed_without_date > 0 &&
              `${notes.completed_without_date} completed task(s) have no completion date, so they are not in "finished" counts.`,
            notes.without_due_date > 0 &&
              `${notes.without_due_date} task(s) have no due date.`,
          ]
            .filter(Boolean)
            .join(" ")}
        />
      )}

      <Insights key={version} period={period} />
    </>
  );
}

function ProductivityReports() {
  return (
    <Layout
      style={{ minHeight: "100vh", flexDirection: "row", background: "#F6F9FF" }}
    >
      <Sidebar />

      <Layout style={{ flex: 1, minWidth: 0, background: "#F6F9FF" }}>
        <Content style={{ padding: 20 }}>
          <Title level={2} style={{ color: "#0B1B3F", marginBottom: 5 }}>
            Productivity Reports
          </Title>
          <Text type="secondary">Daily and weekly progress from your tasks.</Text>

          <Tabs
            style={{ marginTop: 12 }}
            items={[
              { key: "daily", label: "Daily report", children: <Report period="daily" /> },
              { key: "weekly", label: "Weekly report", children: <Report period="weekly" /> },
            ]}
          />
        </Content>
      </Layout>
    </Layout>
  );
}

export default ProductivityReports;
