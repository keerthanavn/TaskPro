import { useEffect } from "react";

import { Form, Input, Modal } from "antd";

// Used for both creating and editing a team
function TeamFormModal({ open, team, saving, onSave, onClose }) {
  const [form] = Form.useForm();

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        name: team?.name || "",
        description: team?.description || "",
      });
    }
  }, [open, team, form]);

  return (
    <Modal
      title={team ? "Edit Team" : "Create New Team"}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={saving}
      okText={team ? "Update" : "Create"}
      forceRender
    >
      <Form form={form} name="team" layout="vertical" onFinish={onSave}>
        <Form.Item
          name="name"
          label="Team Name"
          rules={[
            {
              required: true,
              whitespace: true,
              min: 2,
              message: "Enter at least 2 characters",
            },
          ]}
        >
          <Input maxLength={50} placeholder="Enter team name" />
        </Form.Item>

        <Form.Item name="description" label="Description">
          <Input.TextArea
            rows={3}
            maxLength={300}
            placeholder="What is this team for? (optional)"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default TeamFormModal;
