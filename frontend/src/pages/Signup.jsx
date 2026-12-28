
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
  UserOutlined,
  MailOutlined,
  LockOutlined,
  ArrowRightOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
} from "@ant-design/icons";

import { useNavigate } from "react-router-dom";
import axios from "axios";

const { Title, Paragraph, Text } = Typography;

function Signup() {
  const primaryColor = "#8B6FD6";

  const navigate = useNavigate();

  // Create form instance
  const [form] = Form.useForm();

  // Watch password while typing
  const password = Form.useWatch("password", form) || "";

  // Password requirements
  const passwordRules = [
    {
      label: "At least 8 characters",
      test: password.length >= 8,
    },
    {
      label: "One uppercase letter (A-Z)",
      test: /[A-Z]/.test(password),
    },
    {
      label: "One lowercase letter (a-z)",
      test: /[a-z]/.test(password),
    },
    {
      label: "One number (0-9)",
      test: /[0-9]/.test(password),
    },
    {
      label: "One special character (@, #, !)",
      test: /[^A-Za-z0-9]/.test(password),
    },
  ];

  // Handle signup form submission
  const handleSignup = async (values) => {
    try {
      // Send user details to FastAPI
      const response = await axios.post(
        "http://127.0.0.1:8000/users/register",
        {
          name: values.name,
          email: values.email,
          password: values.password,
        }
      );

      // Show success message
      message.success(response.data.message);

      // Navigate to login page
      navigate("/login");

    } catch (error) {
      // Handle backend errors
      const detail = error.response?.data?.detail;

      let errorMessage = "Registration failed. Please try again.";

      if (typeof detail === "string") {
        errorMessage = detail;
      } else if (Array.isArray(detail) && detail.length > 0) {
        errorMessage = detail[0].msg;
      } else if (!error.response) {
        errorMessage = "Cannot connect to the server.";
      }

      message.error(errorMessage);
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

          <Title
            level={3}
            style={{ margin: 0, color: primaryColor }}
          >
            TaskPro
          </Title>
        </Space>

        <Text style={{ color: "#777084" }}>
          Already have an account?
        </Text>
      </div>

      {/* SIGNUP SECTION */}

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
            maxWidth: 450,
            borderRadius: 16,
            boxShadow: "0 8px 30px rgba(139,111,214,0.12)",
          }}
          styles={{
            body: {
              padding: "35px",
            },
          }}
        >

          {/* HEADING */}

          <div
            style={{
              textAlign: "center",
              marginBottom: 25,
            }}
          >
            <Title
              level={2}
              style={{
                color: "#33264F",
                marginBottom: 8,
              }}
            >
              Create Account
            </Title>

            <Paragraph style={{ color: "#777084" }}>
              Join TaskPro and organize your day better.
            </Paragraph>
          </div>

          {/* SIGNUP FORM */}

          <Form
            form={form}
            layout="vertical"
            onFinish={handleSignup}
          >

            {/* FULL NAME */}

            <Form.Item
              label="Full Name"
              name="name"
              rules={[
                {
                  required: true,
                  message: "Please enter your name",
                },
                {
                  min: 2,
                  message: "Name must contain at least 2 characters",
                },
              ]}
            >
              <Input
                size="large"
                prefix={
                  <UserOutlined
                    style={{ color: "#A99ACB" }}
                  />
                }
                placeholder="Enter your full name"
              />
            </Form.Item>

            {/* EMAIL */}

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
                prefix={
                  <MailOutlined
                    style={{ color: "#A99ACB" }}
                  />
                }
                placeholder="Enter your email"
              />
            </Form.Item>

            {/* PASSWORD */}

            <Form.Item
              label="Password"
              name="password"
              rules={[
                {
                  required: true,
                  message: "Please enter your password",
                },
                {
                  validator: (_, value) => {
                    if (
                      !value ||
                      passwordRules.every((rule) => rule.test)
                    ) {
                      return Promise.resolve();
                    }

                    return Promise.reject(new Error(" "));
                  },
                },
              ]}
            >
              <Input.Password
                size="large"
                prefix={
                  <LockOutlined
                    style={{ color: "#A99ACB" }}
                  />
                }
                placeholder="Create a password"
              />
            </Form.Item>

            {/* PASSWORD REQUIREMENTS */}

            {!passwordRules.every((rule) => rule.test) && (
              <div
                style={{
                  marginTop: -18,
                  marginBottom: 20,
                  padding: 14,
                  background: "#FAF8FF",
                  borderRadius: 8,
                }}
              >
                <Text
                  strong
                  style={{ color: "#33264F" }}
                >
                  Password requirements
                </Text>

                <div style={{ marginTop: 10 }}>
                  {passwordRules.map((rule, index) => (
                    <div
                      key={index}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 9,
                        marginBottom: 7,
                      }}
                    >
                      {rule.test ? (
                        <CheckCircleFilled
                          style={{ color: "#22A06B" }}
                        />
                      ) : (
                        <CloseCircleFilled
                          style={{ color: "#E5484D" }}
                        />
                      )}

                      <Text
                        style={{
                          color: rule.test
                            ? "#22A06B"
                            : "#E5484D",
                          fontSize: 13,
                        }}
                      >
                        {rule.label}
                      </Text>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CONFIRM PASSWORD */}

            <Form.Item
              label="Confirm Password"
              name="confirmPassword"
              dependencies={["password"]}
              rules={[
                {
                  required: true,
                  message: "Please confirm your password",
                },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (
                      !value ||
                      getFieldValue("password") === value
                    ) {
                      return Promise.resolve();
                    }

                    return Promise.reject(
                      new Error("Passwords do not match")
                    );
                  },
                }),
              ]}
            >
              <Input.Password
                size="large"
                prefix={
                  <LockOutlined
                    style={{ color: "#A99ACB" }}
                  />
                }
                placeholder="Confirm your password"
              />
            </Form.Item>

            {/* CREATE ACCOUNT BUTTON */}

            <Form.Item style={{ marginTop: 25 }}>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                icon={<ArrowRightOutlined />}
                style={{
                  background: primaryColor,
                  height: 48,
                  borderRadius: 8,
                }}
              >
                Create Account
              </Button>
            </Form.Item>

          </Form>

          {/* LOGIN LINK */}

          <div
            style={{
              textAlign: "center",
              marginTop: 10,
            }}
          >
            <Text style={{ color: "#777084" }}>
              Already have an account?{" "}
            </Text>

            <Text
              strong
              style={{
                color: primaryColor,
                cursor: "pointer",
              }}
              onClick={() => navigate("/login")}
            >
              Login
            </Text>
          </div>

        </Card>
      </div>
    </div>
  );
}

export default Signup;
