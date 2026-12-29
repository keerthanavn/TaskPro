import { useCallback, useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Layout,
  Progress,
  Row,
  Spin,
  Statistic,
  Tabs,
  Typography,
} from "antd";
import { BulbOutlined, ReloadOutlined } from "@ant-design/icons";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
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
const { Title, Text, Paragraph } = Typography;

const PARTS = [
  { key: "completed", label: "Completed", color: "#38A169" },
  { key: "in_progress", label: "In Progress", color: "#1677FF" },
  { key: "pending", label: "Pending", color: "#E5A000" },
  { key: "overdue", label: "Overdue", color: "#E53E3E" },
];

const CARD = { borderRadius: 14, height: "100%" };

const currentParams = () => ({
  today: dayjs().format("YYYY-MM-DD"),
  tz_offset_minutes: new Date().getTimezoneOffset(),
});

function ChartCard({ title, empty, children }) {
  return (
    <Card title={title} style={CARD}>
      {empty ? (
        <Empty description="Not enough data" />
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          {children}
        </ResponsiveContainer>
      )}
    </Card>
  );
}

function TaskList({ title, tasks }) {
  return (
    <Card title={title} style={CARD}>
      {tasks.length === 0 ? (
        <Text type="secondary">None</Text>
      ) : (
        tasks.map((task, index) => (
          <Paragraph key={index} style={{ marginBottom: 8 }}>
            <Text strong>{task.title}</Text>
            <br />
            <Text type="secondary">
              Due {task.due_date} · Priority {task.priority}
            </Text>
          </Paragraph>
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

  const { summary, data_notes: notes } = report;
  const daily = period === "daily";
  const slices = PARTS.map((part) => ({
    name: part.label,
    value: summary[part.key],
    color: part.color,
  }));
  // Daily "overdue" counts earlier days, so it is not a slice of today's tasks
  const statusSlices = slices.filter(
    (slice) => slice.value > 0 && !(daily && slice.name === "Overdue")
  );
  const comparison = [
    { name: "Completed", value: summary.completed, color: "#38A169" },
    {
      name: "Not completed",
      value: summary.total - summary.completed,
      color: "#E5A000",
    },
  ];

  const cards = [
    [daily ? "Tasks due today" : "Tasks due this week", summary.total],
    ["Completed", summary.completed],
    ["Pending", summary.pending],
    ["In Progress", summary.in_progress],
    ["Overdue", summary.overdue],
    [daily ? "Finished today" : "Finished this week",
      daily ? summary.completed_today : summary.completed_in_week],
  ];

  const best = daily
    ? null
    : report.days
        .filter((day) => day.completed_on > 0)
        .sort((a, b) => b.completed_on - a.completed_on)[0];

  return (
    <>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 8,
          marginBottom: 12,
        }}
      >
        <Text type="secondary">
          {daily ? report.date : `${report.start} to ${report.end} (Monday to Sunday)`}
        </Text>
        <Button icon={<ReloadOutlined />} onClick={reload}>
          Refresh
        </Button>
      </div>

      <Row gutter={[12, 12]}>
        {cards.map(([title, value]) => (
          <Col xs={12} md={8} xl={4} key={title}>
            <Card style={CARD}>
              <Statistic title={title} value={value} />
            </Card>
          </Col>
        ))}
      </Row>

      <Card style={{ borderRadius: 14, marginTop: 16 }}>
        <Text strong>Completion of tasks due {daily ? "today" : "this week"}</Text>
        {summary.completion_percentage === null ? (
          <Paragraph type="secondary">No tasks are due, so there is nothing to measure.</Paragraph>
        ) : (
          <Progress percent={summary.completion_percentage} status="normal" strokeColor="#8B6FD6" />
        )}
        <Text type="secondary">
          {daily
            ? `Overdue counts all unfinished tasks from earlier days. Due in the next 7 days: ${summary.upcoming_7_days}.`
            : `Older overdue tasks from before this week: ${summary.older_overdue}. Due next week: ${summary.due_next_week}.`}
          {best && ` Most tasks finished on ${best.day} (${best.completed_on}).`}
        </Text>
      </Card>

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

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12}>
          <ChartCard title="Task status distribution" empty={statusSlices.length === 0}>
            <PieChart>
              <Pie data={statusSlices} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90}>
                {statusSlices.map((slice) => (
                  <Cell key={slice.name} fill={slice.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ChartCard>
        </Col>
        <Col xs={24} lg={12}>
          <ChartCard title="Completed vs not completed" empty={summary.total === 0}>
            <BarChart data={comparison}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} width={30} />
              <Tooltip />
              <Bar dataKey="value" name="Tasks">
                {comparison.map((item) => (
                  <Cell key={item.name} fill={item.color} />
                ))}
              </Bar>
            </BarChart>
          </ChartCard>
        </Col>

        {!daily && (
          <>
            <Col xs={24} lg={12}>
              <ChartCard title="Daily productivity trend (tasks finished)" empty={summary.completed_in_week === 0}>
                <LineChart data={report.days}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" />
                  <YAxis allowDecimals={false} width={30} />
                  <Tooltip />
                  <Line dataKey="completed_on" name="Finished" stroke="#8B6FD6" strokeWidth={2} />
                </LineChart>
              </ChartCard>
            </Col>
            <Col xs={24} lg={12}>
              <ChartCard title="Comparison across days (by due date)" empty={summary.total === 0}>
                <BarChart data={report.days}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" />
                  <YAxis allowDecimals={false} width={30} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="due" name="Due" fill="#C9BBEF" />
                  <Bar dataKey="due_completed" name="Completed" fill="#38A169" />
                </BarChart>
              </ChartCard>
            </Col>
          </>
        )}

        <Col xs={24} lg={12}>
          <TaskList title="Overdue (up to 5)" tasks={report.overdue_tasks} />
        </Col>
        <Col xs={24} lg={12}>
          <TaskList
            title={daily ? "Coming up in 7 days (up to 5)" : "Due next week (up to 5)"}
            tasks={report.upcoming_tasks}
          />
        </Col>
      </Row>

      <Insights key={version} period={period} />
    </>
  );
}

function ProductivityReports() {
  return (
    <Layout
      style={{ minHeight: "100vh", flexDirection: "row", background: "#FAF8FF" }}
    >
      <Sidebar />

      <Layout style={{ flex: 1, minWidth: 0, background: "#FAF8FF" }}>
        <Content style={{ padding: 20 }}>
          <Title level={2} style={{ color: "#33264F", marginBottom: 5 }}>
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
