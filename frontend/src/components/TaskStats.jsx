import { Card, Col, Row, Typography } from "antd";

const { Text } = Typography;

// The four boxes on top of the Dashboard
function TaskStats({ tasks = [], dueToday = [], categoryName }) {
  const total = tasks.length;
  const inProgress = tasks.filter((task) => task.status === "In Progress");
  const completed = tasks.filter((task) => task.status === "Completed").length;
  const share = (count) => (total ? Math.round((count / total) * 100) : 0);
  const categories = (list) => new Set(list.map((task) => task.category_id));
  const high = dueToday.filter((task) => task.priority === "High").length;
  const working = [...categories(inProgress)];

  const stats = [
    {
      title: "Total tasks",
      count: total,
      note: `${categories(tasks).size} ${categories(tasks).size === 1 ? "category" : "categories"}`,
      color: "#1D4ED8",
    },
    {
      title: "Due today",
      count: dueToday.length,
      note: `${high} high priority`,
      color: "#A8201A",
    },
    {
      title: "In progress",
      count: inProgress.length,
      note:
        working.length === 0
          ? "Nothing started"
          : working.length === 1
          ? `In ${categoryName(working[0])}`
          : `In ${working.length} categories`,
      color: "#8A5A00",
    },
    {
      title: "Completed",
      count: completed,
      note: `${share(completed)}% of all tasks`,
      color: "#1E6B3A",
    },
  ];

  return (
    <Row gutter={[16, 16]}>
      {stats.map((item) => (
        <Col xs={12} lg={6} key={item.title}>
          <Card variant="borderless" styles={{ body: { padding: "14px 18px" } }}>
            <Text style={{ color: "#1F2937" }}>{item.title}</Text>
            <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.3 }}>
              {item.count}
            </div>
            <div style={{ height: 6, borderRadius: 3, background: "#DCE7FF", margin: "4px 0 6px" }}>
              <div
                style={{
                  height: 6,
                  borderRadius: 3,
                  width: `${share(item.count)}%`,
                  background: item.color,
                }}
              />
            </div>
            <Text style={{ color: "#1F2937", fontSize: 12 }}>{item.note}</Text>
          </Card>
        </Col>
      ))}
    </Row>
  );
}

export default TaskStats;
