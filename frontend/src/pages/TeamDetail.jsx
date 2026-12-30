import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  Layout,
  Typography,
  Card,
  Button,
  Popconfirm,
  Result,
  Spin,
  Tabs,
  message,
} from "antd";

import {
  ArrowLeftOutlined,
  EditOutlined,
  UserAddOutlined,
} from "@ant-design/icons";

import Sidebar from "../components/Sidebar";
import TeamFormModal from "../components/team/TeamFormModal";
import InviteMemberModal from "../components/team/InviteMemberModal";
import MemberTable from "../components/team/MemberTable";
import TeamTasks from "../components/team/TeamTasks";
import TeamProgress from "../components/team/TeamProgress";
import {
  changeMemberRole,
  deleteTeam,
  errorText,
  getTeam,
  inviteMember,
  removeMember,
  updateTeam,
} from "../services/teamService";

const { Content } = Layout;
const { Title, Text } = Typography;

function TeamDetail() {
  const { teamId } = useParams();
  const navigate = useNavigate();

  const [team, setTeam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  const fetchTeam = useCallback(
    () =>
      getTeam(teamId)
        .then((data) => {
          setTeam(data);
          setLoadError("");
        })
        .catch((error) => {
          setTeam(null);
          setLoadError(errorText(error, "Unable to load the team"));
        })
        .finally(() => setLoading(false)),
    [teamId]
  );

  useEffect(() => {
    fetchTeam();
  }, [fetchTeam]);

  // Run a change, show the result, then reload the team
  const run = async (action, success) => {
    try {
      setSaving(true);
      await action();
      message.success(success);
      await fetchTeam();
      return true;
    } catch (error) {
      message.error(errorText(error, "Something went wrong"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (values) => {
    if (await run(() => updateTeam(teamId, values), "Team updated")) {
      setIsEditOpen(false);
    }
  };

  const handleInvite = async (values) => {
    try {
      setSaving(true);
      const { email_queued } = await inviteMember(teamId, values);
      if (email_queued) {
        message.success("Invitation saved. An email is being sent.");
      } else {
        message.warning(
          "Invitation saved. Email is not set up, so no email was sent.",
          6
        );
      }
      setIsInviteOpen(false);
      await fetchTeam();
      return true;
    } catch (error) {
      message.error(errorText(error, "Unable to send the invitation"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const leaveOrDelete = async (action, success) => {
    try {
      await action();
      message.success(success);
      navigate("/teams");
    } catch (error) {
      message.error(errorText(error, "Something went wrong"));
    }
  };

  const isManager = team?.my_role === "manager";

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
          <Button
            type="link"
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate("/teams")}
            style={{ paddingLeft: 0 }}
          >
            All teams
          </Button>

          {loading && <Spin size="large" style={{ display: "block" }} />}

          {!loading && loadError && (
            <Result status="warning" title={loadError} />
          )}

          {team && (
            <>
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
                    {team.name}
                  </Title>
                  <Text type="secondary">
                    {team.description || "No description"}
                  </Text>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {isManager && (
                    <Button
                      icon={<EditOutlined />}
                      onClick={() => setIsEditOpen(true)}
                    >
                      Edit
                    </Button>
                  )}

                  <Popconfirm
                    title="Leave this team?"
                    okText="Leave"
                    cancelText="Cancel"
                    onConfirm={() =>
                      leaveOrDelete(
                        () => removeMember(teamId, team.my_user_id),
                        "You left the team"
                      )
                    }
                  >
                    <Button>Leave Team</Button>
                  </Popconfirm>

                  {isManager && (
                    <Popconfirm
                      title="Delete this team?"
                      description="Members will no longer see it."
                      okText="Delete"
                      cancelText="Cancel"
                      onConfirm={() =>
                        leaveOrDelete(() => deleteTeam(teamId), "Team deleted")
                      }
                    >
                      <Button danger>Delete Team</Button>
                    </Popconfirm>
                  )}
                </div>
              </div>

              <Tabs
                destroyOnHidden
                items={[
                  {
                    key: "tasks",
                    label: "Tasks",
                    children: <TeamTasks team={team} />,
                  },
                  {
                    key: "members",
                    label: "Members",
                    children: (
                        <Card
                          variant="borderless"
                          title="Members"
                          extra={
                            isManager && (
                              <Button
                                type="primary"
                                icon={<UserAddOutlined />}
                                onClick={() => setIsInviteOpen(true)}
                              >
                                Invite
                              </Button>
                            )
                          }
                        >
                          <MemberTable
                            members={team.members}
                            myUserId={team.my_user_id}
                            isManager={isManager}
                            loading={saving}
                            onChangeRole={(member, role) =>
                              run(
                                () => changeMemberRole(teamId, member.user_id, role),
                                "Role updated"
                              )
                            }
                            onRemove={(member) =>
                              run(
                                () => removeMember(teamId, member.user_id),
                                "Member removed"
                              )
                            }
                          />
                        </Card>
                    ),
                  },
                  ...(isManager
                    ? [
                        {
                          key: "progress",
                          label: "Progress",
                          children: <TeamProgress teamId={teamId} />,
                        },
                      ]
                    : []),
                ]}
              />

              <TeamFormModal
                open={isEditOpen}
                team={team}
                saving={saving}
                onSave={handleUpdate}
                onClose={() => setIsEditOpen(false)}
              />

              <InviteMemberModal
                open={isInviteOpen}
                saving={saving}
                onInvite={handleInvite}
                onClose={() => setIsInviteOpen(false)}
              />
            </>
          )}
        </Content>
      </Layout>
    </Layout>
  );
}

export default TeamDetail;
