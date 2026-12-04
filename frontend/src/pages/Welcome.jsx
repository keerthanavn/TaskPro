import { useNavigate } from "react-router-dom";
import {
  Button,
  Col,
  Row,
  Typography,
  Space,
} from "antd";

import {
  ArrowRightOutlined,
  AppstoreOutlined,
} from "@ant-design/icons";

const { Title, Paragraph } = Typography;

function Welcome() {
  const primaryColor = "#8B6FD6";
  const navigate = useNavigate();

  

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#faf8ff",
        fontFamily: "Arial, sans-serif",
      }}
    >
      {/* NAVBAR */}

      <div
        style={{
          padding: "20px 7%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <Space size="small">
          <AppstoreOutlined
            style={{ fontSize: 50, color: primaryColor }}
          />
          <Title
            level={3}
            style={{ margin: 0, color: primaryColor }}
          >
            TaskPro
          </Title>
        </Space>

        <Space wrap size="middle">
          <Button onClick={() => navigate("/login")}>Login</Button>
          <Button type="primary" onClick={() => navigate("/signup")}>
            Sign Up
          </Button>
        </Space>
      </div>

      {/* HERO SECTION */}

      <div
        style={{
          padding: "35px 7% 85px",
          background:
            "linear-gradient(135deg, #F2ECFF, #FFFFFF, #EDE5FF)",
        }}
      >
        <Row gutter={[48, 48]} align="middle">
          <Col xs={24} md={13}>
            

            <Title
              style={{
                fontSize: "clamp(38px, 5vw, 58px)",
                lineHeight: 1.2,
                color: "#33264F",
                marginTop: 24,
              }}
            >
              Organize Your Day,
              <br />
              <span style={{ color: primaryColor }}>
                Achieve More.
              </span>
            </Title>

            <Paragraph
              style={{
                fontSize: 17,
                color: "#777084",
                maxWidth: 500,
                lineHeight: 1.9,
              }}
            >
              Welcome to TaskPro! Manage your tasks,
              plan your schedule and stay productive
              every day.
            </Paragraph>

            <Space wrap size="middle">
              <Button
                type="primary"
                size="large"
                icon={<ArrowRightOutlined />}
                 onClick={() => navigate("/signup")}
              >
                Get Started
              </Button>

              
            </Space>

            
          </Col>

          

<Col xs={24} md={11}>
  <div
    style={{
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
    }}
  >
    <img
      src="/taskpro-hero.png"
      alt="Task management illustration"
      style={{
        width: "100%",
        maxWidth: 480,
        height: "auto",
        objectFit: "contain",
      }}
    />
  </div>
</Col> 
        </Row>
      </div>

     
    </div>
  );
}

export default Welcome;
