import { useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, Form, Input, message } from "antd";
import AuthCard from "../components/AuthCard";
import api from "../services/api";

function ForgotPassword() {
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState("");

  const send = async ({ email }) => {
    try {
      setLoading(true);
      const response = await api.post("/auth/forgot-password", { email });
      setSent(response.data.message);
    } catch (error) {
      message.error(error.response?.data?.detail || "Cannot send the email now");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard title="Forgot password" text="We will email you a reset link.">
      {sent ? (
        <Alert type="success" showIcon title={sent} />
      ) : (
        <Form layout="vertical" onFinish={send}>
          <Form.Item
            label="Email Address"
            name="email"
            rules={[{ required: true, type: "email", message: "Enter your email" }]}
          >
            <Input size="large" autoComplete="email" />
          </Form.Item>
          <Button type="primary" htmlType="submit" size="large" block loading={loading}>
            Send reset link
          </Button>
        </Form>
      )}
      <div style={{ textAlign: "center", marginTop: 16 }}>
        <Link to="/login">Back to Login</Link>
      </div>
    </AuthCard>
  );
}

export default ForgotPassword;
