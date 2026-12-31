import React, { useState, useEffect, useSyncExternalStore } from "react";
import { View, Text, Image } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useTheme } from "../theme";
import { base } from "../services/api";
import {
  prepareAnswer,
  passagePreview,
  normalizeAiMarkdown,
} from "../services/answer";
import { Mark } from "./Fields";
import { Reading } from "./Reading";
import { Tap, Icon } from "./UI";
import Thinking from "./Thinking";

function Brand() {
  const { c, row } = useTheme();
  return (
    <View style={{ ...row, gap: 7 }}>
      <Mark size={19} />
      <Text style={{ color: c.ink, fontWeight: "700", fontSize: 15 }}>
        SmartDoc
      </Text>
    </View>
  );
}

export function LiveAnswer({ progress }) {
  const text = useSyncExternalStore(
    progress.feed.subscribe,
    progress.feed.snapshot,
  );
  return text ? (
    <View style={{ gap: 12, paddingVertical: 6 }}>
      <Brand />
      <Reading text={normalizeAiMarkdown(text, undefined, true)} />
    </View>
  ) : (
    <Thinking progress={progress} />
  );
}

function CopyAnswer({ text }) {
  const { c, row, small } = useTheme();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) {
      const id = setTimeout(() => setDone(false), 1800);
      return () => clearTimeout(id);
    }
  }, [done]);
  return (
    <Tap
      accessibilityLabel="Copy answer"
      style={{ ...row, gap: 7, alignSelf: "flex-start", paddingVertical: 10 }}
      onPress={async () => {
        await Clipboard.setStringAsync(text);
        setDone(true);
      }}
    >
      <Icon name={done ? "check" : "copy"} size={15} color={c.muted} />
      <Text style={small}>{done ? "Copied" : "Copy"}</Text>
    </Tap>
  );
}

export const Message = React.memo(function Message({ item, cite }) {
  const { c, small, row } = useTheme();
  const mine = item.role === "user";
  const answer = React.useMemo(
    () => (mine ? null : prepareAnswer(item)),
    [item, mine],
  );
  if (mine)
    return (
      <Text
        selectable
        style={{
          color: c.ink,
          alignSelf: "flex-end",
          maxWidth: "88%",
          backgroundColor: c.peach,
          paddingHorizontal: 16,
          paddingVertical: 11,
          borderRadius: 22,
          fontSize: 16,
          lineHeight: 23,
        }}
      >
        {item.content}
      </Text>
    );
  return (
    <View style={{ gap: 12, paddingVertical: 6 }}>
      <Brand />
      <Reading text={answer.text} refs={answer.refs} cite={cite} />
      {answer.refs
        .filter(
          (ref) =>
            ref.kind === "image" &&
            ref.image_url?.startsWith("/api/v1/sources/"),
        )
        .map((ref) => (
          <Tap key={ref.index} onPress={() => cite(ref)}>
            <Image
              style={{ width: "100%", height: 180 }}
              resizeMode="contain"
              source={{ uri: base + ref.image_url.slice(7) }}
            />
            <Text style={small}>
              [{ref.index}] {ref.title}
            </Text>
          </Tap>
        ))}
      {!!answer.groups.length && (
        <View style={{ gap: 10, marginTop: 6 }}>
          <Text style={{ ...small, fontWeight: "600" }}>
            {answer.cited ? "Cited sources" : "Related passages"}
          </Text>
          {answer.groups.map((group) => (
            <View key={group[0].source_id} style={{ gap: 3 }}>
              <Text
                style={{
                  color: c.ink,
                  fontWeight: "600",
                  fontSize: 14,
                  lineHeight: 21,
                }}
              >
                {group[0].title || group[0].source_title}
              </Text>
              {group.map((ref) => (
                <Tap
                  key={ref.index}
                  onPress={() => cite(ref)}
                  style={{
                    ...row,
                    gap: 9,
                    paddingVertical: 7,
                    alignItems: "flex-start",
                  }}
                >
                  <Text
                    style={{ color: c.rust, fontWeight: "700", lineHeight: 20 }}
                  >
                    {ref.index}
                  </Text>
                  {!ref.source_url && !!ref.page_number && (
                    <Text style={small}>p. {ref.page_number}</Text>
                  )}
                  <Text
                    numberOfLines={2}
                    style={{ ...small, flex: 1, fontSize: 14, lineHeight: 20 }}
                  >
                    {passagePreview({
                      ...ref,
                      content_preview: ref.snippet || ref.content_preview || "",
                    })}
                  </Text>
                </Tap>
              ))}
            </View>
          ))}
        </View>
      )}
      <CopyAnswer text={item.content} />
    </View>
  );
});
