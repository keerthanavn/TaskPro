

import { useState, useEffect } from "react";

import {
  Layout,
  Typography,
  Card,
  Button,
  List,
  Tag,
  message,
  Spin,
  Empty,
  Grid,
} from "antd";



import { useNavigate } from "react-router-dom";

import Sidebar from "../components/Sidebar";
import DashboardHeader from "../components/DashboardHeader";
import TaskStats from "../components/TaskStats";

import { getTasks } from "../services/taskService";

const { Content } = Layout;
const { Title, Text } = Typography;

function Dashboard() {
  const screens = Grid.useBreakpoint();

  const isMobile = !screens.md;
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const navigate = useNavigate();

  useEffect(() => {
    fetchTasks();
  }, []);

  const fetchTasks = async () => {
    try {
      setLoading(true);

      const data = await getTasks();

      setTasks(data);

    } catch (error) {
      message.error(
        error.response?.data?.detail ||
        "Failed to fetch tasks"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout
      style={{
        minHeight: "100vh",
        width: "100%",
        background: "#FAF8FF",
        display: "flex",
        flexDirection: "row",
      }}
    >

      {/* SIDEBAR */}

      <Sidebar />

      {/* MAIN CONTENT */}

      <Layout
        style={{
          background: "#FAF8FF",
          minWidth: 0,
          width: 0,
          flex: "1 1 0%",
        }}
      >

        <Content
  style={{
    padding: isMobile ? "16px" : "35px",
    minWidth: 0,
    width: "100%",
  }}
>
          {/* HEADER */}

          <DashboardHeader />

          {/* STATISTICS */}

          <TaskStats tasks={tasks} />

          {/* RECENT TASKS */}

          <Card
            style={{
              marginTop: 30,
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
                flexWrap: "wrap",
                gap: 15,
                marginBottom: 20,
              }}
            >

              <Title
                level={4}
                style={{
                  margin: 0,
                  color: "#33264F",
                }}
              >
                Recent Tasks
              </Title>

              <Button
                type="primary"
                
                onClick={() => navigate("/tasks")}
                style={{
                  background: "#8B6FD6",
                }}
              >
                task
              </Button>

            </div>

            {loading ? (

              <div style={{ textAlign: "center", padding: 30 }}>
                <Spin size="large" />
              </div>

            ) : (

              <List
                dataSource={tasks.slice(0, 5)}
                locale={{
                  emptyText: (
                    <Empty description="No tasks available" />
                  ),
                }}
                renderItem={(item) => (

                  <List.Item
                    key={item._id}
                    actions={[
                      <Tag
                        color={
                          item.status === "Completed"
                            ? "success"
                            : item.status === "Pending"
                            ? "warning"
                            : "processing"
                        }
                      >
                        {item.status}
                      </Tag>,
                    ]}
                  >

                    <List.Item.Meta
                      title={
                        <Text strong style={{ color: "#33264F" }}>
                          {item.title}
                        </Text>
                      }
                      description={item.category}
                    />

                  </List.Item>

                )}
              />

            )}

          </Card>

        </Content>

      </Layout>

    </Layout>
  );
}

export default Dashboard;
