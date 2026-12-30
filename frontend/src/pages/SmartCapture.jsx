import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import dayjs from "dayjs";

import {
  Layout,
  Typography,
  Card,
  Tabs,
  Input,
  Button,
  Upload,
  Select,
  DatePicker,
  Row,
  Col,
  Alert,
  message,
} from "antd";

import {
  ThunderboltOutlined,
  InboxOutlined,
  DeleteOutlined,
  SaveOutlined,
} from "@ant-design/icons";

import Sidebar from "../components/Sidebar";
import { getCategories } from "../services/categoryService";
import {
  captureFromText,
  captureFromFile,
  saveDraft,
} from "../services/smartCaptureService";

const { Content } = Layout;
const { Title, Text } = Typography;

const ACCEPTED_FILES = ".pdf,.docx,.txt,.png,.jpg,.jpeg";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const PRIORITIES = ["High", "Medium", "Low"];
const STATUSES = ["Pending", "In Progress", "Completed"];

const toOptions = (values) =>
  values.map((value) => ({ label: value, value }));

// Fields the existing task form requires before a task can be saved
const missingFields = (draft) =>
  [
    draft.title.trim().length < 2 && "title",
    !draft.category_id && "category",
    !draft.due_date && "due date",
    !draft.priority && "priority",
  ].filter(Boolean);

const errorText = (error, fallback) => {
  const detail = error.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
};

function Field({ label, invalid, children }) {
  return (
    <label style={{ display: "block" }}>
      <Text type={invalid ? "danger" : "secondary"}>{label}</Text>
      {children}
    </label>
  );
}

function SmartCapture() {
  const [mode, setMode] = useState("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [drafts, setDrafts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const nextKey = useRef(0);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch((error) =>
        message.error(errorText(error, "Unable to load categories"))
      );
  }, []);

  const handleExtract = async () => {
    try {
      setExtracting(true);

      const today = dayjs().format("YYYY-MM-DD");
      const found =
        mode === "text"
          ? await captureFromText(text.trim(), today)
          : await captureFromFile(file, today);

      if (found.length === 0) {
        message.info("No tasks were found in this content");
        return;
      }

      // Added to the list so earlier unsaved drafts are not lost
      setDrafts((current) => [
        ...current,
        ...found.map((draft) => ({
          ...draft,
          status: "Pending",
          key: (nextKey.current += 1),
        })),
      ]);
    } catch (error) {
      message.error(errorText(error, "Unable to extract tasks"));
    } finally {
      setExtracting(false);
    }
  };

  const chooseFile = (selected) => {
    if (selected.size > MAX_FILE_SIZE) {
      message.error("File size cannot exceed 10 MB");
    } else {
      setFile(selected);
    }

    // Keep the file in state; it is sent when the user clicks Extract
    return Upload.LIST_IGNORE;
  };

  const updateDraft = (key, changes) => {
    setDrafts((current) =>
      current.map((draft) =>
        draft.key === key ? { ...draft, ...changes } : draft
      )
    );
  };

  const removeDraft = (key) => {
    setDrafts((current) => current.filter((draft) => draft.key !== key));
  };

  // Saved drafts leave the list; failed ones stay so they can be retried
  const confirmDrafts = async (selected) => {
    setSaving(true);
    let saved = 0;

    for (const draft of selected) {
      try {
        await saveDraft(draft);
        removeDraft(draft.key);
        saved += 1;
      } catch (error) {
        message.error(
          `${draft.title}: ${errorText(error, "Unable to save task")}`
        );
      }
    }

    setSaving(false);

    if (saved > 0) {
      message.success(`${saved} task${saved > 1 ? "s" : ""} saved to My Tasks`);
    }
  };

  const readyDrafts = drafts.filter(
    (draft) => missingFields(draft).length === 0
  );

  const categoryOptions = categories.map((category) => ({
    label: category.name,
    value: category._id,
  }));

  const inputTabs = [
    {
      key: "text",
      label: "Text",
      children: (
        <Input.TextArea
          aria-label="Instructions"
          rows={6}
          maxLength={100000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Example: Send the project report to the client by Friday, high priority. Also book a review meeting next Monday."
        />
      ),
    },
    {
      key: "file",
      label: "Upload file",
      children: (
        <Upload.Dragger
          accept={ACCEPTED_FILES}
          showUploadList={false}
          beforeUpload={chooseFile}
          disabled={extracting}
        >
          <p>
            <InboxOutlined style={{ fontSize: 36, color: "#1D4ED8" }} />
          </p>
          <p>{file ? file.name : "Click or drag a file here"}</p>
          <Text type="secondary">PDF, DOCX, TXT, PNG or JPG, up to 10 MB</Text>
        </Upload.Dragger>
      ),
    },
  ];

  return (
    <Layout
      style={{
        minHeight: "100vh",
        flexDirection: "row",
        background: "#EFF4FF",
      }}
    >
      <Sidebar />

      <Layout style={{ flex: 1, minWidth: 0, background: "#EFF4FF" }}>
        <Content style={{ padding: 20 }}>
          <Title level={2} style={{ color: "#0B1B3F", marginBottom: 5 }}>
            Smart Capture
          </Title>

          <Text type="secondary">
            Turn notes or documents into tasks. Nothing is saved until you
            confirm it.
          </Text>

          <Card style={{ marginTop: 20, borderRadius: 16 }}>
            <Tabs activeKey={mode} onChange={setMode} items={inputTabs} />

            <Button
              type="primary"
              icon={<ThunderboltOutlined />}
              loading={extracting}
              disabled={mode === "text" ? text.trim().length < 3 : !file}
              onClick={handleExtract}
              style={{ marginTop: 16 }}
            >
              Extract tasks
            </Button>
          </Card>

          {drafts.length > 0 && (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                  margin: "24px 0 12px",
                }}
              >
                <Title level={4} style={{ margin: 0 }}>
                  Drafts to review ({drafts.length})
                </Title>

                <Button
                  type="primary"
                  icon={<SaveOutlined />}
                  loading={saving}
                  disabled={readyDrafts.length === 0}
                  onClick={() => confirmDrafts(readyDrafts)}
                >
                  Save all ready ({readyDrafts.length})
                </Button>
              </div>

              {categories.length === 0 && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 12 }}
                  title={
                    <>
                      Every task needs a category.{" "}
                      <Link to="/categories">Create one first</Link> (your
                      drafts will be cleared when you leave this page).
                    </>
                  }
                />
              )}

              {drafts.map((draft) => {
                const missing = missingFields(draft);

                return (
                  <Card
                    key={draft.key}
                    style={{ marginBottom: 12, borderRadius: 14 }}
                  >
                    <Row gutter={[12, 12]}>
                      <Col xs={24}>
                        <Field label="Title" invalid={missing.includes("title")}>
                          <Input
                            value={draft.title}
                            disabled={saving}
                            onChange={(e) =>
                              updateDraft(draft.key, { title: e.target.value })
                            }
                          />
                        </Field>
                      </Col>

                      <Col xs={24}>
                        <Field label="Description">
                          <Input.TextArea
                            autoSize={{ minRows: 2, maxRows: 6 }}
                            value={draft.description}
                            disabled={saving}
                            onChange={(e) =>
                              updateDraft(draft.key, {
                                description: e.target.value,
                              })
                            }
                          />
                        </Field>
                      </Col>

                      <Col xs={24} sm={12} xl={6}>
                        <Field
                          label="Category"
                          invalid={missing.includes("category")}
                        >
                          <Select
                            style={{ width: "100%" }}
                            placeholder={
                              draft.category_name
                                ? `Suggested: ${draft.category_name}`
                                : "Select category"
                            }
                            value={draft.category_id ?? undefined}
                            disabled={saving}
                            options={categoryOptions}
                            onChange={(value) =>
                              updateDraft(draft.key, { category_id: value })
                            }
                          />
                        </Field>
                      </Col>

                      <Col xs={24} sm={12} xl={6}>
                        <Field
                          label="Due date"
                          invalid={missing.includes("due date")}
                        >
                          <DatePicker
                            style={{ width: "100%" }}
                            value={
                              draft.due_date ? dayjs(draft.due_date) : null
                            }
                            disabled={saving}
                            onChange={(date) =>
                              updateDraft(draft.key, {
                                due_date: date
                                  ? date.format("YYYY-MM-DD")
                                  : null,
                              })
                            }
                          />
                        </Field>
                      </Col>

                      <Col xs={24} sm={12} xl={6}>
                        <Field
                          label="Priority"
                          invalid={missing.includes("priority")}
                        >
                          <Select
                            style={{ width: "100%" }}
                            placeholder="Select priority"
                            value={draft.priority ?? undefined}
                            disabled={saving}
                            options={toOptions(PRIORITIES)}
                            onChange={(value) =>
                              updateDraft(draft.key, { priority: value })
                            }
                          />
                        </Field>
                      </Col>

                      <Col xs={24} sm={12} xl={6}>
                        <Field label="Status">
                          <Select
                            style={{ width: "100%" }}
                            value={draft.status}
                            disabled={saving}
                            options={toOptions(STATUSES)}
                            onChange={(value) =>
                              updateDraft(draft.key, { status: value })
                            }
                          />
                        </Field>
                      </Col>
                    </Row>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                        marginTop: 16,
                      }}
                    >
                      <Text type={missing.length ? "warning" : "success"}>
                        {missing.length
                          ? `Fill in: ${missing.join(", ")}`
                          : "Ready to save"}
                      </Text>

                      <div style={{ display: "flex", gap: 8 }}>
                        <Button
                          danger
                          icon={<DeleteOutlined />}
                          disabled={saving}
                          onClick={() => removeDraft(draft.key)}
                        >
                          Remove
                        </Button>

                        <Button
                          icon={<SaveOutlined />}
                          disabled={saving || missing.length > 0}
                          onClick={() => confirmDrafts([draft])}
                        >
                          Save
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </>
          )}
        </Content>
      </Layout>
    </Layout>
  );
}

export default SmartCapture;
