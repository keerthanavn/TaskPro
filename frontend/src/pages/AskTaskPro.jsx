import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Button,
  Card,
  Input,
  Layout,
  Space,
  Spin,
  Typography,
  message,
} from "antd";
import { ClearOutlined, SendOutlined } from "@ant-design/icons";

import Sidebar from "../components/Sidebar";
import TaskResults from "../components/chat/TaskResults";
import TaskDraftCard from "../components/chat/TaskDraftCard";
import UpdatePreviewCard from "../components/chat/UpdatePreviewCard";
import DeleteConfirmCard from "../components/chat/DeleteConfirmCard";
import { errorText } from "../components/chat/taskDisplay";
import { sendMessage } from "../services/assistantService";
import { getCategories } from "../services/categoryService";

const { Content } = Layout;
const { Title, Text } = Typography;

const EXAMPLES = [
  "Show all my high-priority tasks",
  "What should I complete today?",
  "What are my overdue tasks?",
  "Show my tasks due this week",
  "Create a task called Learn Spring Boot, high priority, due Saturday",
];

function AskTaskPro() {
  // Kept in this page only: leaving or logging out clears the conversation
  const [messages, setMessages] = useState([]);
  const [lastTaskIds, setLastTaskIds] = useState([]);
  const [categories, setCategories] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const nextKey = useRef(0);
  // Lets "Clear" discard a reply that is still on its way
  const conversation = useRef(0);
  const endRef = useRef(null);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch((err) =>
        message.error(errorText(err, "Unable to load categories"))
      );
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, loading]);

  const addMessage = (entry) => {
    nextKey.current += 1;
    const key = nextKey.current;
    setMessages((current) => [...current, { ...entry, key }]);
  };

  const send = async (text) => {
    const question = text.trim();
    if (!question || loading) return;

    const current = conversation.current;
    const history = messages.slice(-10).map((item) => ({
      role: item.role,
      text: item.text.slice(0, 2000),
    }));

    addMessage({ role: "user", text: question });
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const reply = await sendMessage({
        message: question,
        history,
        last_task_ids: lastTaskIds,
        today: dayjs().format("YYYY-MM-DD"),
        tz_offset_minutes: new Date().getTimezoneOffset(),
      });

      if (current !== conversation.current) return;

      if (reply.tasks.length > 0) {
        setLastTaskIds(reply.tasks.map((task) => task.id));
      }

      addMessage({ role: "assistant", text: reply.reply, data: reply });
    } catch (err) {
      if (current !== conversation.current) return;
      setError(errorText(err, "Ask TaskPro could not answer"));
      setInput(question);
      // The question was not answered, so take it out of the history
      setMessages((list) => list.slice(0, -1));
    } finally {
      if (current === conversation.current) setLoading(false);
    }
  };

  const clear = () => {
    conversation.current += 1;
    setMessages([]);
    setLastTaskIds([]);
    setError(null);
    setLoading(false);
  };

  // After an update, "it" in a follow-up means the task just changed
  const rememberTask = (task) => setLastTaskIds([task._id]);

  // A deleted task must not be picked up by a follow-up like "it"
  const forgetTasks = () => setLastTaskIds([]);

  const choose = (task, { action, changes }) => {
    const deleting = action === "delete";
    setLastTaskIds([task.id]);
    addMessage({
      role: "assistant",
      text: deleting
        ? `Confirm to delete "${task.title}". This cannot be undone.`
        : `Check the change to "${task.title}" and confirm to save.`,
      data: { type: deleting ? "delete" : "update", tasks: [task], changes },
    });
  };

  const newestDraft = [...messages]
    .reverse()
    .find((item) => item.data?.type === "draft")?.key;

  const renderData = ({ key, data }) => {
    if (!data) return null;

    if (data.type === "tasks" && data.tasks.length > 0) {
      return <TaskResults tasks={data.tasks} />;
    }

    if (data.type === "choose") {
      return (
        <TaskResults
          tasks={data.tasks}
          selectDisabled={loading}
          onSelect={(task) => choose(task, data)}
        />
      );
    }

    if (data.type === "draft") {
      return (
        <TaskDraftCard
          initial={data.draft}
          categories={categories}
          superseded={key !== newestDraft}
          onSaved={rememberTask}
        />
      );
    }

    if (data.type === "update") {
      return (
        <UpdatePreviewCard
          task={data.tasks[0]}
          changes={data.changes}
          onSaved={rememberTask}
        />
      );
    }

    if (data.type === "delete") {
      return <DeleteConfirmCard task={data.tasks[0]} onDeleted={forgetTasks} />;
    }

    return null;
  };

  return (
    <Layout
      style={{ minHeight: "100vh", flexDirection: "row", background: "#FAF8FF" }}
    >
      <Sidebar />

      <Layout style={{ flex: 1, minWidth: 0, background: "#FAF8FF" }}>
        <Content style={{ padding: 20 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <Title level={2} style={{ color: "#33264F", marginBottom: 5 }}>
                Ask TaskPro
              </Title>
              <Text type="secondary">
                Find, create, update and delete tasks. Nothing changes until you confirm.
              </Text>
            </div>
            <Button
              icon={<ClearOutlined />}
              disabled={messages.length === 0}
              onClick={clear}
            >
              Clear conversation
            </Button>
          </div>

          <Card style={{ marginTop: 20, borderRadius: 16 }}>
            <div
              aria-live="polite"
              style={{ height: "calc(100vh - 330px)", minHeight: 260, overflowY: "auto" }}
            >
              {messages.length === 0 && (
                <Space wrap>
                  {EXAMPLES.map((example) => (
                    <Button
                      key={example}
                      onClick={() => send(example)}
                      style={{ whiteSpace: "normal", height: "auto", textAlign: "left" }}
                    >
                      {example}
                    </Button>
                  ))}
                </Space>
              )}

              {messages.map((item) => {
                const mine = item.role === "user";

                return (
                  <div
                    key={item.key}
                    style={{
                      display: "flex",
                      justifyContent: mine ? "flex-end" : "flex-start",
                      marginBottom: 12,
                    }}
                  >
                    <div
                      style={{
                        maxWidth: mine ? "80%" : 640,
                        width: mine ? "auto" : "100%",
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          background: mine ? "#8B6FD6" : "#F2ECFF",
                          color: mine ? "#FFFFFF" : "#33264F",
                          borderRadius: 12,
                          padding: "8px 12px",
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {item.text}
                      </div>
                      {renderData(item)}
                    </div>
                  </div>
                );
              })}

              {loading && <Spin />}
              <div ref={endRef} />
            </div>

            {error && (
              <Alert type="error" showIcon title={error} style={{ marginTop: 12 }} />
            )}

            <Space.Compact style={{ width: "100%", marginTop: 12 }}>
              <Input
                aria-label="Message"
                placeholder="Ask about your tasks..."
                maxLength={1000}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPressEnter={() => send(input)}
              />
              <Button
                type="primary"
                icon={<SendOutlined />}
                loading={loading}
                disabled={!input.trim()}
                onClick={() => send(input)}
              >
                Send
              </Button>
            </Space.Compact>
          </Card>
        </Content>
      </Layout>
    </Layout>
  );
}

export default AskTaskPro;
