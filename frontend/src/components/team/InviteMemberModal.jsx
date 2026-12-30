import { Form, Input, Modal, Select } from "antd";

function InviteMemberModal({ open, saving, onInvite, onClose }) {
  const [form] = Form.useForm();

  // Keep what was typed if the invitation fails
  const handleFinish = async (values) => {
    if (await onInvite(values)) {
      form.resetFields();
    }
  };

  return (
    <Modal
      title="Invite a Member"
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={saving}
      okText="Send Invite"
      forceRender
    >
      <Form
        form={form}
        name="invite"
        layout="vertical"
        initialValues={{ role: "member" }}
        onFinish={handleFinish}
      >
        <Form.Item
          name="email"
          label="Email"
          extra="The person must already have a TaskPro account."
          rules={[
            {
              required: true,
              type: "email",
              message: "Enter a valid email address",
            },
          ]}
        >
          <Input placeholder="name@example.com" />
        </Form.Item>

        <Form.Item name="role" label="Role">
          <Select
            options={[
              { value: "member", label: "Member" },
              { value: "manager", label: "Manager" },
            ]}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default InviteMemberModal;
