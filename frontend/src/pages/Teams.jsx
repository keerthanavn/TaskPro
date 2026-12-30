import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Layout,
  Typography,
  Card,
  Button,
  Col,
  Empty,
  Row,
  Spin,
  Tag,
  message,
} from "antd";

import { PlusOutlined, TeamOutlined } from "@ant-design/icons";

import Sidebar from "../components/Sidebar";
import TeamFormModal from "../components/team/TeamFormModal";
import {
  answerInvitation,
  createTeam,
  errorText,
  getTeams,
} from "../services/teamService";

const { Content } = Layout;
const { Title, Text, Paragraph } = Typography;

function Teams() {
  const navigate = useNavigate();

  const [data, setData] = useState({ teams: [], invitations: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchTeams = useCallback(
    () =>
      getTeams()
        .then(setData)
        .catch((error) =>
          message.error(errorText(error, "Unable to load teams"))
        )
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    fetchTeams();
  }, [fetchTeams]);

  const handleCreate = async (values) => {
    try {
      setSaving(true);
      const response = await createTeam(values);
      message.success("Team created");
      navigate(`/teams/${response.team_id}`);
    } catch (error) {
      message.error(errorText(error, "Unable to create team"));
    } finally {
      setSaving(false);
    }
  };

  const handleAnswer = async (teamId, accept) => {
    try {
      await answerInvitation(teamId, accept);
      message.success(accept ? "You joined the team" : "Invitation declined");
    } catch (error) {
      message.error(errorText(error, "Unable to answer the invitation"));
    }
    fetchTeams();
  };

  return (
    <Layout
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "row",
        background: "#F6F9FF",
      }}
    >
      <Sidebar />

      <Layout style={{ flex: 1, minWidth: 0, background: "#F6F9FF" }}>
        <Content style={{ padding: 30 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 16,
              marginBottom: 25,
            }}
          >
            <div>
              <Title level={2} style={{ margin: 0 }}>
                Teams
              </Title>
              <Text type="secondary">Work together with other people.</Text>
            </div>

            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setIsModalOpen(true)}
              style={{ height: 40 }}
            >
              Create Team
            </Button>
          </div>

          {data.invitations.length > 0 && (
            <Card
              title="Invitations"
              variant="borderless"
              style={{ marginBottom: 25 }}
            >
              {data.invitations.map((invitation) => (
                <div
                  key={invitation.team_id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                    padding: "8px 0",
                  }}
                >
                  <Text>
                    <strong>{invitation.invited_by}</strong> invited you to{" "}
                    <strong>{invitation.name}</strong> as {invitation.role}.
                  </Text>

                  <div style={{ display: "flex", gap: 8 }}>
                    <Button
                      type="primary"
                      onClick={() => handleAnswer(invitation.team_id, true)}
                    >
                      Accept
                    </Button>
                    <Button
                      onClick={() => handleAnswer(invitation.team_id, false)}
                    >
                      Decline
                    </Button>
                  </div>
                </div>
              ))}
            </Card>
          )}

          {loading ? (
            <Spin size="large" />
          ) : data.teams.length === 0 ? (
            <Card variant="borderless">
              <Empty description="You are not in a team yet" />
            </Card>
          ) : (
            <Row gutter={[16, 16]}>
              {data.teams.map((team) => (
                <Col xs={24} md={12} xl={8} key={team._id}>
                  <Card
                    hoverable
                    variant="borderless"
                    style={{ height: "100%" }}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/teams/${team._id}`)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        navigate(`/teams/${team._id}`);
                      }
                    }}
                  >
                    <Title level={4} style={{ marginTop: 0 }}>
                      <TeamOutlined /> {team.name}
                    </Title>

                    <Paragraph type="secondary" ellipsis={{ rows: 2 }}>
                      {team.description || "No description"}
                    </Paragraph>

                    <Tag color={team.my_role === "manager" ? "blue" : "default"}>
                      {team.my_role === "manager" ? "Manager" : "Member"}
                    </Tag>
                    <Text type="secondary">
                      {team.member_count}{" "}
                      {team.member_count === 1 ? "member" : "members"}
                    </Text>
                  </Card>
                </Col>
              ))}
            </Row>
          )}

          <TeamFormModal
            open={isModalOpen}
            saving={saving}
            onSave={handleCreate}
            onClose={() => setIsModalOpen(false)}
          />
        </Content>
      </Layout>
    </Layout>
  );
}

export default Teams;
