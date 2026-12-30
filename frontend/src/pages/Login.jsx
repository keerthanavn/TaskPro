
import { API_URL } from "../config";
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
  MailOutlined,
  LockOutlined,
  ArrowRightOutlined,
} from "@ant-design/icons";

import Logo from "../components/Logo";

const { Title, Paragraph, Text } = Typography;

function Login() {
  const primaryColor = "#2563EB";
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const handleLogin = async (values) => {
    try {
      setLoading(true);

      const response = await axios.post(
        `${API_URL}/auth/login`,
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
        background: "#F6F9FF",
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
          <Logo size={34} />

          <Title level={3} style={{ margin: 0, color: primaryColor }}>
            TaskPro
          </Title>
        </Space>

        <Text style={{ color: "#1F2937" }}>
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
            "linear-gradient(135deg, #DCE7FF, #FFFFFF, #DCE7FF)",
        }}
      >
        <Card
          style={{
            width: "100%",
            maxWidth: 430,
            borderRadius: 16,
            boxShadow: "0 8px 30px rgba(29,78,216,0.12)",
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
              style={{ color: "#0B1B3F", marginBottom: 8 }}
            >
              Welcome Back!
            </Title>

            <Paragraph style={{ color: "#1F2937" }}>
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
                prefix={<MailOutlined style={{ color: "#5B76B8" }} />}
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
                prefix={<LockOutlined style={{ color: "#5B76B8" }} />}
                placeholder="Enter your password"
              />
            </Form.Item>

            <div style={{ textAlign: "right", marginTop: -12 }}>
              <Text
                strong
                style={{ color: primaryColor, cursor: "pointer" }}
                onClick={() => navigate("/forgot-password")}
              >
                Forgot password?
              </Text>
            </div>

            <Form.Item style={{ marginTop: 18 }}>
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
            <Text style={{ color: "#1F2937" }}>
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
