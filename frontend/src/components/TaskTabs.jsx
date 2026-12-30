import { Tabs } from "antd";

import SubtaskList from "./SubtaskList";
import TaskActivity from "./TaskActivity";
import TaskComments from "./TaskComments";

// The parts under the task details
function TaskTabs({ task, onSubtasksChanged }) {
  const items = [
    {
      key: "subtasks",
      label: "Subtasks",
      children: (
        <SubtaskList
          taskId={task.id}
          parentStatus={task.status}
          onChanged={onSubtasksChanged}
        />
      ),
    },
    // Comments are for working together, so only team tasks have them
    ...(task.team_id
      ? [
          {
            key: "comments",
            label: "Comments",
            children: <TaskComments taskId={task.id} />,
          },
        ]
      : []),
    {
      key: "activity",
      label: "Activity",
      children: <TaskActivity taskId={task.id} />,
    },
  ];

  return <Tabs style={{ marginTop: 20 }} items={items} destroyOnHidden />;
}

export default TaskTabs;
