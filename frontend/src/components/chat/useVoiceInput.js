import { useCallback, useRef, useState } from "react";
import { message } from "antd";

// Not every browser can turn speech into text
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

export const MAX_SECONDS = 120;

const ERRORS = {
  "not-allowed": "Allow the microphone to use voice",
  "service-not-allowed": "Voice is blocked in this browser",
  "audio-capture": "No microphone was found",
  network: "Voice needs an internet connection",
};

// The browser ends a recognition by itself after a pause, so a new one is
// started until the user stops or the time limit is reached.
export function useVoiceInput(onText) {
  const [seconds, setSeconds] = useState(null); // null when not listening
  const session = useRef(null);

  const stop = useCallback(() => {
    const active = session.current;
    if (!active) return;

    session.current = null;
    clearInterval(active.timer);
    active.recognition?.abort();
    setSeconds(null);
  }, []);

  const start = (typed) => {
    if (session.current) return; // never two microphones at once

    const active = { kept: typed.trim() ? `${typed.trim()} ` : "" };
    session.current = active;
    const startedAt = Date.now();

    const fail = (text) => {
      stop();
      message.error(text);
    };

    const listen = () => {
      const recognition = new SpeechRecognition();
      let heard = "";
      recognition.lang = navigator.language || "en-IN";
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onresult = (event) => {
        if (session.current !== active) return;
        heard = Array.from(event.results, (r) => r[0].transcript).join("");
        onText((active.kept + heard).slice(0, 1000));
      };
      recognition.onerror = (event) => {
        if (session.current !== active) return;
        // Silence is not a failure; onend starts listening again
        if (event.error === "no-speech" || event.error === "aborted") return;
        fail(ERRORS[event.error] || "Could not hear you. Please type instead.");
      };
      recognition.onend = () => {
        if (session.current !== active) return;
        if (heard.trim()) active.kept += `${heard.trim()} `;
        try {
          listen();
        } catch {
          fail("Voice stopped. Tap the mic to start again.");
        }
      };

      active.recognition = recognition;
      recognition.start();
    };

    active.timer = setInterval(() => {
      const passed = Math.floor((Date.now() - startedAt) / 1000);
      if (passed >= MAX_SECONDS) {
        stop();
        message.info("Voice stopped after 2 minutes");
      } else {
        setSeconds(passed);
      }
    }, 250);

    try {
      setSeconds(0);
      listen();
    } catch {
      fail("Could not start the microphone");
    }
  };

  return {
    supported: Boolean(SpeechRecognition),
    listening: seconds !== null,
    seconds,
    start,
    stop,
  };
}
