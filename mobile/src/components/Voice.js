import React, { useState, useEffect, useRef } from "react";
import { Alert, View, Text } from "react-native";
import {
  ExpoSpeechRecognitionModule as speech,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { Tap, Icon } from "./UI";
import { useTheme } from "../theme";
export function Voice({ draft, setDraft, busy, active, setActive }) {
  const { c, small, title, card, field, row } = useTheme();
  const original = useRef(""),
    listening = useRef(false);
  const [waiting, setWaiting] = useState(false);
  useSpeechRecognitionEvent("result", (e) => {
    if (listening.current && e.results[0])
      setDraft(
        [original.current, e.results[0].transcript]
          .filter(Boolean)
          .join(" ")
          .slice(0, 4000),
      );
  });
  useSpeechRecognitionEvent("end", () => {
    listening.current = false;
    setActive(false);
  });
  useSpeechRecognitionEvent("error", (e) => {
    if (listening.current && e.error !== "aborted")
      Alert.alert("Voice typing", e.message);
    listening.current = false;
    setActive(false);
  });
  useEffect(
    () => () => {
      if (listening.current) speech.abort();
    },
    [],
  );
  async function start() {
    if (active) {
      speech.stop();
      return;
    }
    setWaiting(true);
    try {
      if (!(await speech.requestPermissionsAsync()).granted)
        throw Error(
          "Allow microphone access in Android settings to dictate a question.",
        );
      original.current = draft;
      listening.current = true;
      setActive(true);
      speech.start({
        lang: Intl.DateTimeFormat().resolvedOptions().locale,
        interimResults: true,
        continuous: false,
      });
    } catch (e) {
      listening.current = false;
      setActive(false);
      Alert.alert("Voice typing", e.message);
    } finally {
      setWaiting(false);
    }
  }
  return (
    <View style={row}>
      {active && (
        <Tap
          accessibilityLabel="Cancel dictation"
          style={{ padding: 10 }}
          onPress={() => {
            listening.current = false;
            speech.abort();
            setDraft(original.current);
            setActive(false);
          }}
        >
          <Icon name="x" />
        </Tap>
      )}
      <Tap
        disabled={busy || waiting}
        accessibilityLabel={active ? "Stop dictation" : "Dictate question"}
        onPress={start}
        style={{
          padding: 10,
          borderRadius: 24,
          backgroundColor: active ? c.ink : "transparent",
        }}
      >
        <Icon
          name={active ? "square" : "mic"}
          color={active ? c.surface : c.ink}
        />
      </Tap>
    </View>
  );
}
