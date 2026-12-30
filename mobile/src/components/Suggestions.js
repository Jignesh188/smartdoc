import React, { useState, useEffect } from "react";
import { ScrollView, Text, View } from "react-native";
import { Tap, Icon } from "./UI";
import { useTheme } from "../theme";
import { sources } from "../services/api";
const commands = {
  summarize: "Summarize the key points of my documents",
  findings: "Extract the key findings with page citations",
  tables: "Explain the most important tables and numbers",
  figures: "Describe the key charts and figures in my documents",
  compare: "Compare the main ideas across the uploaded sections",
};
export function Suggestions({ draft, setDraft, space, choose, attach }) {
  const { c, small, row } = useTheme();
  const match = /(?:^|\s)([@/])([\w-]*)$/.exec(draft);
  const [docs, setDocs] = useState([]),
    [error, setError] = useState(false);
  const at = match?.[1] === "@";
  useEffect(() => {
    let current = true;
    setDocs([]);
    setError(false);
    if (at && space)
      sources(space.id)
        .then((data) => {
          if (current) setDocs(data.filter((x) => x.status === "indexed"));
        })
        .catch(() => {
          if (current) setError(true);
        });
    return () => {
      current = false;
    };
  }, [at, space?.id]);
  if (!match) return null;
  const prefix = draft.slice(0, -match[2].length - 1);
  const list = at
    ? [{ title: "Upload PDF" }, ...docs]
    : Object.keys(commands).map((key) => ({ title: "/" + key, command: key }));
  return (
    <View style={{ marginBottom: 6 }}>
      {error && (
        <Text style={small}>Could not load sources. Try again in Files.</Text>
      )}
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 8 }}
      >
        {list
          .filter((x) => x.title.toLowerCase().includes(match[2].toLowerCase()))
          .slice(0, 9)
          .map((x) => (
            <Tap
              key={x.id || x.title}
              style={{
                ...row,
                gap: 6,
                padding: 12,
                borderRadius: 16,
                backgroundColor: c.peach,
              }}
              onPress={() => {
                setDraft(prefix + (x.command ? commands[x.command] : ""));
                if (x.id) choose(x);
                else if (!x.command) attach();
              }}
            >
              <Icon
                size={15}
                color={c.rust}
                name={at ? "paperclip" : "arrow-up-right"}
              />
              <Text
                numberOfLines={1}
                style={{ ...small, color: c.ink, maxWidth: 185 }}
              >
                {x.title}
              </Text>
            </Tap>
          ))}
      </ScrollView>
    </View>
  );
}
