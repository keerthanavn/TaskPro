import { Card, Layout, Typography } from "antd";

import Sidebar from "../components/Sidebar";
import ChatPanel from "../components/chat/ChatPanel";

const { Content } = Layout;
const { Title, Text } = Typography;

function AskTaskPro() {
  return (
    <Layout
      style={{ minHeight: "100vh", flexDirection: "row", background: "#F6F9FF" }}
    >
      <Sidebar />

      <Layout style={{ flex: 1, minWidth: 0, background: "#F6F9FF" }}>
        <Content style={{ padding: 20 }}>
          <Title level={2} style={{ color: "#0B1B3F", marginBottom: 5 }}>
            Ask TaskPro
          </Title>
          <Text type="secondary">
            Find, create, update and delete tasks. Nothing changes until you confirm.
          </Text>

          <Card style={{ marginTop: 20 }}>
            <ChatPanel />
          </Card>
        </Content>
      </Layout>
    </Layout>
  );
}

export default AskTaskPro;
