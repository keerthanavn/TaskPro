import { useEffect, useState } from "react";

import { Form, Modal, Select, message } from "antd";

import AssigneeSelect from "./AssigneeSelect";
import { getTasks } from "../../services/taskService";

// Give one of my own personal tasks to the team
function AssignExistingModal({ open, members, saving, onAssign, onClose }) {
  const [form] = Form.useForm();
  const [tasks, setTasks] = useState([]);

  useEffect(() => {
    if (open) {
      getTasks()
        .then((list) =>
          setTasks(
            list.filter((task) => !task.team_id && task.status !== "Completed")
          )
        )
        .catch(() => message.error("Unable to load your tasks"));
    }
  }, [open]);

  const handleFinish = async (values) => {
    if (await onAssign(values.task_id, values.assignee_id)) {
      form.resetFields();
    }
  };

  return (
    <Modal
      title="Assign My Existing Task"
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={saving}
      okText="Assign"
      forceRender
    >
      <Form
        form={form}
        name="assign-existing"
        layout="vertical"
        onFinish={handleFinish}
      >
        <Form.Item
          name="task_id"
          label="Task"
          extra="The task becomes a team task and moves to the person you choose."
          rules={[{ required: true, message: "Please select a task" }]}
        >
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="Select one of your open tasks"
            options={tasks.map((task) => ({
              value: task._id,
              label: task.title,
            }))}
          />
        </Form.Item>

        <Form.Item
          name="assignee_id"
          label="Assign to"
          rules={[{ required: true, message: "Please select a person" }]}
        >
          <AssigneeSelect members={members} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default AssignExistingModal;
