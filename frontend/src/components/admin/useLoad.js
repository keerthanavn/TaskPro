import { useCallback, useEffect, useState } from "react";

import api from "../../services/api";
import { errorText } from "../../services/adminService";

// Loads one address and can load it again after a change
export default function useLoad(url) {
  const [state, setState] = useState({ data: null, error: "" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    let current = true;

    api
      .get(url)
      .then((response) => current && setState({ data: response.data, error: "" }))
      .catch((error) => {
        if (error.response?.data?.detail === "code_needed") window.location.assign("/admin");
        if (current) setState({ data: null, error: errorText(error) });
      });

    return () => {
      current = false;
    };
  }, [url, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);

  return { ...state, reload };
}
