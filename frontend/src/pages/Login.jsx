
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

import {
  Button,
  Card,
  Input,
  Typography,
  Space,
  Form,
  message,
} from "antd";

import {
  AppstoreOutlined,
  MailOutlined,
  LockOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";

const { Title, Paragraph, Text } = Typography;

function Login() {
  const primaryColor = "#8B6FD6";
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const handleLogin = async (values) => {
    try {
      setLoading(true);

      const response = await axios.post(
        "http://127.0.0.1:8000/auth/login",
        {
          email: values.email,
          password: values.password,
        }
      );

      // Store the JWT token
      localStorage.setItem(
        "access_token",
        response.data.access_token
      );
      localStorage.setItem(
  "user",
  JSON.stringify(response.data.user)
);

      message.success("Login successful!");

      // Navigate to dashboard
      navigate("/dashboard");

    } catch (error) {
      message.error(
        error.response?.data?.detail || "Login failed"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100svh",
        background: "#FAF8FF",
        fontFamily: "Arial, sans-serif",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* NAVBAR */}
      <div
        style={{
          padding: "5px 7%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Space size="small">
          <AppstoreOutlined
            style={{ fontSize: 30, color: primaryColor }}
          />

          <Title level={3} style={{ margin: 0, color: primaryColor }}>
            TaskPro
          </Title>
        </Space>

        <Text style={{ color: "#777084" }}>
          New to TaskPro?
        </Text>
      </div>

      {/* LOGIN SECTION */}
      <div
        style={{
          flex: 1,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          padding: "30px 20px 60px",
          background:
            "linear-gradient(135deg, #F2ECFF, #FFFFFF, #EDE5FF)",
        }}
      >
        <Card
          style={{
            width: "100%",
            maxWidth: 430,
            borderRadius: 16,
            boxShadow: "0 8px 30px rgba(139,111,214,0.12)",
          }}
          styles={{
            body: {
              padding: "40px 35px",
            },
          }}
        >
          {/* HEADING */}
          <div style={{ textAlign: "center", marginBottom: 30 }}>
            <Title
              level={2}
              style={{ color: "#33264F", marginBottom: 8 }}
            >
              Welcome Back!
            </Title>

            <Paragraph style={{ color: "#777084" }}>
              Login to continue managing your tasks.
            </Paragraph>
          </div>

          {/* LOGIN FORM */}
          <Form
            layout="vertical"
            onFinish={handleLogin}
          >
            <Form.Item
              label="Email Address"
              name="email"
              rules={[
                {
                  required: true,
                  message: "Please enter your email",
                },
                {
                  type: "email",
                  message: "Please enter a valid email",
                },
              ]}
            >
              <Input
                size="large"
                prefix={<MailOutlined style={{ color: "#A99ACB" }} />}
                placeholder="Enter your email"
              />
            </Form.Item>

            <Form.Item
              label="Password"
              name="password"
              rules={[
                {
                  required: true,
                  message: "Please enter your password",
                },
              ]}
            >
              <Input.Password
                size="large"
                prefix={<LockOutlined style={{ color: "#A99ACB" }} />}
                placeholder="Enter your password"
              />
            </Form.Item>

            <Form.Item style={{ marginTop: 30 }}>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                loading={loading}
                icon={<ArrowRightOutlined />}
                style={{
                  background: primaryColor,
                  height: 48,
                  borderRadius: 8,
                }}
              >
                Login
              </Button>
            </Form.Item>
          </Form>

          {/* SIGNUP LINK */}
          <div style={{ textAlign: "center", marginTop: 15 }}>
            <Text style={{ color: "#777084" }}>
              Don't have an account?{" "}
            </Text>

            <Text
              strong
              style={{ color: primaryColor, cursor: "pointer" }}
              onClick={() => navigate("/signup")}
            >
              Sign Up
            </Text>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default Login;
