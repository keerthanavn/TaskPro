import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, Form, Input, message } from "antd";
import AuthCard from "../components/AuthCard";
import api from "../services/api";
import { clearSession } from "../services/session";

function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const save = async ({ password }) => {
    try {
      setLoading(true);
      const response = await api.post("/auth/reset-password", {
        token: params.get("token") || "",
        new_password: password,
      });
      clearSession();
      message.success(response.data.message);
      navigate("/login");
    } catch (error) {
      message.error(error.response?.data?.detail || "Cannot change the password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard title="Choose a new password" text="This link works once.">
      <Form layout="vertical" onFinish={save}>
        <Form.Item
          label="New Password"
          name="password"
          extra="At least 8 characters, with a capital letter, small letter, number and symbol."
          rules={[{ required: true, min: 8, message: "At least 8 characters" }]}
        >
          <Input.Password size="large" autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          label="Confirm New Password"
          name="confirm"
          dependencies={["password"]}
          rules={[
            { required: true, message: "Confirm your new password" },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || getFieldValue("password") === value
                  ? Promise.resolve()
                  : Promise.reject(new Error("Passwords do not match")),
            }),
          ]}
        >
          <Input.Password size="large" autoComplete="new-password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" size="large" block loading={loading}>
          Save new password
        </Button>
      </Form>
      <div style={{ textAlign: "center", marginTop: 16 }}>
        <Link to="/forgot-password">Ask for a new link</Link>
      </div>
    </AuthCard>
  );
}

export default ResetPassword;
