import { Button, Card, Space, Tag, Typography } from "antd";

import { PRIORITY_COLORS, STATUS_COLORS } from "./taskDisplay";

const { Text } = Typography;

// Task cards built from database records. onSelect is used to pick one of
// several matches for an update.
function TaskResults({ tasks, onSelect, selectDisabled }) {
  return (
    <Space orientation="vertical" style={{ width: "100%", marginTop: 8 }}>
      {tasks.map((task, index) => (
        <Card key={task.id} size="small" style={{ borderRadius: 10 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <Text strong style={{ overflowWrap: "anywhere" }}>
                {index + 1}. {task.title}
              </Text>
              <br />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {task.category_name} · Due {task.due_date || "not set"}
              </Text>
            </div>

            <div>
              {task.priority && (
                <Tag color={PRIORITY_COLORS[task.priority]}>{task.priority}</Tag>
              )}
              <Tag color={STATUS_COLORS[task.status]}>{task.status}</Tag>
              {onSelect && (
                <Button
                  size="small"
                  disabled={selectDisabled}
                  onClick={() => onSelect(task)}
                >
                  This one
                </Button>
              )}
            </div>
          </div>
        </Card>
      ))}
    </Space>
  );
}

export default TaskResults;
