import { useState } from "react";

import { Button, Popconfirm, Upload, message } from "antd";
import { UploadOutlined } from "@ant-design/icons";

import api from "../services/api";
import { errorText } from "../services/teamService";

// Upload for the person doing the task. They remove only what they added.
function OwnFiles({ taskId, attachments, userFiles, onChanged }) {
  const [saving, setSaving] = useState(false);

  const run = async (action, success) => {
    try {
      setSaving(true);
      await action();
      message.success(success);
      await onChanged();
    } catch (error) {
      message.error(errorText(error, "Something went wrong"));
    } finally {
      setSaving(false);
    }
  };

  const upload = (file) => {
    const data = new FormData();
    data.append("files", file);
    run(() => api.post(`/tasks/${taskId}/files`, data), "File uploaded");
    return false;
  };

  return (
    <div style={{ marginTop: 8 }}>
      <Upload showUploadList={false} beforeUpload={upload}>
        <Button icon={<UploadOutlined />} loading={saving}>
          Upload your file
        </Button>
      </Upload>

      {(attachments || [])
        .filter((file) => file.uploaded_by && userFiles(file))
        .map((file) => (
          <Popconfirm
            key={file.stored_name}
            title="Remove this file?"
            okText="Yes"
            cancelText="No"
            onConfirm={() =>
              run(
                () =>
                  api.delete(`/tasks/${taskId}/files/${file.stored_name}`),
                "File removed"
              )
            }
          >
            <Button type="link" danger>
              Remove {file.original_name}
            </Button>
          </Popconfirm>
        ))}
    </div>
  );
}

export default OwnFiles;
