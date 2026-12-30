import { Button, Popconfirm, Select, Table, Tag, Typography } from "antd";

import { DeleteOutlined } from "@ant-design/icons";

const { Text } = Typography;

function MemberTable({
  members,
  myUserId,
  isManager,
  loading,
  onChangeRole,
  onRemove,
}) {
  const columns = [
    {
      title: "Name",
      dataIndex: "name",
      render: (name, member) => (
        <Text strong>
          {name}
          {member.user_id === myUserId ? " (you)" : ""}
        </Text>
      ),
    },
    { title: "Email", dataIndex: "email" },
    {
      title: "Role",
      dataIndex: "role",
      render: (role, member) =>
        isManager ? (
          <Select
            value={role}
            style={{ width: 125 }}
            aria-label={`Role of ${member.name}`}
            onChange={(value) => onChangeRole(member, value)}
            options={[
              { value: "member", label: "Member" },
              { value: "manager", label: "Manager" },
            ]}
          />
        ) : (
          <Tag color={role === "manager" ? "blue" : "default"}>
            {role === "manager" ? "Manager" : "Member"}
          </Tag>
        ),
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (status) =>
        status === "active" ? (
          <Tag color="success">Joined</Tag>
        ) : (
          <Tag color="warning">Invited</Tag>
        ),
    },
  ];

  if (isManager) {
    columns.push({
      title: "Action",
      render: (_, member) =>
        member.user_id === myUserId ? null : (
          <Popconfirm
            title={
              member.status === "invited"
                ? "Cancel this invitation?"
                : `Remove ${member.name} from the team?`
            }
            okText="Yes"
            cancelText="No"
            onConfirm={() => onRemove(member)}
          >
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label={`Remove ${member.name}`}
            />
          </Popconfirm>
        ),
    });
  }

  return (
    <Table
      columns={columns}
      dataSource={members}
      rowKey="user_id"
      loading={loading}
      pagination={false}
      scroll={{ x: "max-content" }}
    />
  );
}

export default MemberTable;
