import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { Alert, Button, Input, Space, Spin, message } from "antd";
import { AudioOutlined, ClearOutlined, SendOutlined } from "@ant-design/icons";

import TaskResults from "./TaskResults";
import TaskDraftCard from "./TaskDraftCard";
import UpdatePreviewCard from "./UpdatePreviewCard";
import DeleteConfirmCard from "./DeleteConfirmCard";
import { errorText } from "./taskDisplay";
import { useVoiceInput } from "./useVoiceInput";
import { sendMessage } from "../../services/assistantService";
import { getCategories } from "../../services/categoryService";

const EXAMPLES = [
  "Show all my high-priority tasks",
  "What should I complete today?",
  "What are my overdue tasks?",
  "Show my tasks due this week",
  "Create a task called Learn Spring Boot, high priority, due Saturday",
];

// The Ask TaskPro conversation, used by the full page and by the pop-up
function ChatPanel({ compact = false, active = true }) {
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

  const voice = useVoiceInput(setInput);
  const stopVoice = voice.stop;

  // Stop the microphone when the chat is closed, hidden or removed
  useEffect(() => {
    if (!active) return undefined;
    return stopVoice;
  }, [active, stopVoice]);

  const addMessage = (entry) => {
    nextKey.current += 1;
    const key = nextKey.current;
    setMessages((current) => [...current, { ...entry, key }]);
  };

  const send = async (text) => {
    const question = text.trim();
    if (!question || loading) return;
    voice.stop();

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
    voice.stop();
    conversation.current += 1;
    setMessages([]);
    setLastTaskIds([]);
    setError(null);
    setLoading(false);
  };

  // After an update, "it" in a follow-up means the task just changed
  const rememberTask = (task) => {
    setLastTaskIds([task._id]);
    window.dispatchEvent(new Event("tasksChanged"));
  };

  // A deleted task must not be picked up by a follow-up like "it"
  const forgetTasks = () => {
    setLastTaskIds([]);
    window.dispatchEvent(new Event("tasksChanged"));
  };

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
    <div
      style={
        compact
          ? { flex: 1, minHeight: 0, display: "flex", flexDirection: "column", padding: 12 }
          : undefined
      }
    >
      {messages.length > 0 && (
        <div style={{ textAlign: "right", marginBottom: 6 }}>
          <Button size="small" icon={<ClearOutlined />} onClick={clear}>
            Clear conversation
          </Button>
        </div>
      )}
            <div
              aria-live="polite"
              style={
                compact
                  ? { flex: 1, minHeight: 0, overflowY: "auto" }
                  : { height: "calc(100vh - 330px)", minHeight: 260, overflowY: "auto" }
              }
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
                          background: mine ? "#2563EB" : "#DCE7FF",
                          color: mine ? "#FFFFFF" : "#0B1B3F",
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

      {voice.listening && (
        <div role="status" style={{ color: "#C81E1E", marginTop: 12 }}>
          <span className="tp-rec-dot" /> Listening… {Math.floor(voice.seconds / 60)}:
          {String(voice.seconds % 60).padStart(2, "0")} of 2:00. Tap the mic to stop.
        </div>
      )}

      <Space.Compact style={{ width: "100%", marginTop: 12 }}>
        <Input
          aria-label="Message"
          placeholder={voice.listening ? "Listening..." : "Ask about your tasks..."}
          readOnly={voice.listening}
          maxLength={1000}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onPressEnter={() => send(input)}
        />
        {voice.supported && (
          <Button
            aria-label={voice.listening ? "Stop listening" : "Speak your message"}
            aria-pressed={voice.listening}
            danger={voice.listening}
            type={voice.listening ? "primary" : "default"}
            icon={<AudioOutlined />}
            onClick={() => (voice.listening ? voice.stop() : voice.start(input))}
          />
        )}
        <Button
          type="primary"
          aria-label="Send"
          icon={<SendOutlined />}
          loading={loading}
          disabled={!input.trim()}
          onClick={() => send(input)}
        >
          {compact ? null : "Send"}
        </Button>
      </Space.Compact>
    </div>
  );
}

export default ChatPanel;
