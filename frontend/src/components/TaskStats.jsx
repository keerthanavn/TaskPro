
import {
  Card,
  Col,
  Row,
  Typography,
} from "antd";

import {
  AppstoreOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
} from "@ant-design/icons";

const { Title, Text } = Typography;

function TaskStats({ tasks = [] }) {

  const totalTasks = tasks.length;

  const completedTasks = tasks.filter(
    (task) => task.status === "Completed"
  ).length;

  const pendingTasks = tasks.filter(
    (task) => task.status === "Pending"
  ).length;

  const stats = [
    {
      title: "Total Tasks",
      count: totalTasks,
      icon: <AppstoreOutlined />,
      color: "#8B6FD6",
      background: "#F2ECFF",
    },
    {
      title: "Completed Tasks",
      count: completedTasks,
      icon: <CheckCircleOutlined />,
      color: "#38A169",
      background: "#E6F7ED",
    },
    {
      title: "Pending Tasks",
      count: pendingTasks,
      icon: <ClockCircleOutlined />,
      color: "#E5A000",
      background: "#FFF5DC",
    },
  ];

  return (
    <Row gutter={[20, 20]}>

      {stats.map((item) => (

        <Col xs={24} sm={12} md={8} key={item.title}>

          <Card
            style={{
              borderRadius: 14,
              border: "none",
              boxShadow: "0 4px 15px rgba(0,0,0,0.04)",
            }}
          >

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >

              <div>

                <Text style={{ color: "#777084" }}>
                  {item.title}
                </Text>

                <Title
                  level={2}
                  style={{
                    margin: "12px 0 0",
                    color: "#33264F",
                  }}
                >
                  {item.count}
                </Title>

              </div>

              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 12,
                  background: item.background,
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  fontSize: 23,
                  color: item.color,
                }}
              >
                {item.icon}
              </div>

            </div>

          </Card>

        </Col>

      ))}

    </Row>
  );
}

export default TaskStats;
