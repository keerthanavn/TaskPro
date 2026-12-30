import { useEffect, useState } from "react";

import { DatePicker, Form, Input, Modal, Select, message } from "antd";

import AssigneeSelect from "./AssigneeSelect";
import { getCategories } from "../../services/categoryService";

// Create a new task for the team
function TeamTaskModal({ open, members, saving, onCreate, onClose }) {
  const [form] = Form.useForm();
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    if (open) {
      getCategories()
        .then(setCategories)
        .catch(() => message.error("Unable to load categories"));
    }
  }, [open]);

  const handleFinish = async ({ dueDate, ...values }) => {
    const task = { ...values, due_date: dueDate.format("YYYY-MM-DD") };

    if (await onCreate(task)) {
      form.resetFields();
    }
  };

  return (
    <Modal
      title="New Team Task"
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={saving}
      okText="Create"
      forceRender
    >
      <Form
        form={form}
        name="team-task"
        layout="vertical"
        initialValues={{ priority: "Medium" }}
        onFinish={handleFinish}
      >
        <Form.Item
          name="title"
          label="Task Name"
          rules={[
            {
              required: true,
              whitespace: true,
              min: 2,
              message: "Enter at least 2 characters",
            },
          ]}
        >
          <Input maxLength={200} placeholder="Enter task name" />
        </Form.Item>

        <Form.Item name="description" label="Description">
          <Input.TextArea rows={3} maxLength={5000} />
        </Form.Item>

        <Form.Item
          name="category_id"
          label="Category"
          rules={[{ required: true, message: "Please select a category" }]}
        >
          <Select
            placeholder="Select a category"
            options={categories.map((item) => ({
              value: item._id,
              label: item.name,
            }))}
          />
        </Form.Item>

        <Form.Item
          name="dueDate"
          label="Due Date"
          rules={[{ required: true, message: "Please select due date" }]}
        >
          <DatePicker style={{ width: "100%" }} format="YYYY-MM-DD" />
        </Form.Item>

        <Form.Item name="priority" label="Priority">
          <Select
            options={["High", "Medium", "Low"].map((value) => ({
              value,
              label: value,
            }))}
          />
        </Form.Item>

        <Form.Item name="assignee_id" label="Assign to">
          <AssigneeSelect members={members} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default TeamTaskModal;
