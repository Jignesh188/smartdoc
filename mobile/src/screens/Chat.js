import { Suggestions } from "../components/Suggestions";
import { Reading } from "../components/Reading";
import { DeepLight } from "../components/DeepLight";
import { Voice } from "../components/Voice";
import { Mark } from "../components/Fields";
import React, { useRef } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import { useTheme } from "../theme";
import { Tap, Icon } from "../components/UI";

const actions = [
  ["file-plus", "Upload PDF", "From your phone"],
  ["link", "Add a link", "Ask about a page"],
  ["align-left", "Summarize", "Find the key ideas"],
  ["help-circle", "Ask a question", "Explore a topic"],
];
function Welcome({ select, user }) {
  const { c, small, title, card, field, row } = useTheme();
  return (
    <View style={{ gap: 22, paddingTop: 14 }}>
      <View>
        <Text style={{ ...small, fontWeight: "600", color: c.rust }}>
          {user ? "Hello, " + user.full_name.split(" ")[0] : "Guest workspace"}
        </Text>
        <Text
          style={{ ...title, fontSize: 35, letterSpacing: -1.6, marginTop: 6 }}
        >
          What would you like{"\n"}to{" "}
          <Text style={{ color: c.orange }}>explore?</Text>
        </Text>
      </View>
      <View
        style={{
          ...row,
          flexWrap: "wrap",
          justifyContent: "space-between",
          rowGap: 12,
        }}
      >
        {actions.map(([icon, label, hint], i) => (
          <Tap key={label} onPress={() => select(i)} style={{ width: "48.3%" }}>
            <LinearGradient
              colors={
                i === 0
                  ? c.dark
                    ? ["#58321F", "#432616"]
                    : ["#FFEEE0", "#FFD0AC"]
                  : i === 3
                    ? ["#34312F", "#181716"]
                    : [c.surface, c.dark ? "#312F2B" : "#F1F0EB"]
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                ...card,
                borderColor: i === 3 ? c.ink : i === 0 ? "#FFD8BE" : c.line,
                minHeight: 135,
                justifyContent: "space-between",
              }}
            >
              <View
                style={{
                  ...row,
                  justifyContent: "space-between",
                  marginBottom: 19,
                }}
              >
                <View
                  style={{
                    padding: 10,
                    borderRadius: 14,
                    backgroundColor: i === 3 ? "#FFFFFF21" : c.surface,
                  }}
                >
                  <Icon
                    name={icon}
                    color={i === 3 ? "white" : i === 0 ? c.rust : c.ink}
                  />
                </View>
                <Icon
                  size={16}
                  name="arrow-up-right"
                  color={i === 3 ? "white" : c.muted}
                />
              </View>
              <Text
                style={{
                  fontSize: 16,
                  letterSpacing: -0.35,
                  fontWeight: "700",
                  color: i === 3 ? "white" : c.ink,
                }}
              >
                {label}
              </Text>
              <Text
                style={{
                  ...small,
                  fontSize: 12,
                  color: i === 3 ? "#DDD" : c.muted,
                }}
              >
                {hint}
              </Text>
            </LinearGradient>
          </Tap>
        ))}
      </View>
    </View>
  );
}
function Message({ item, cite }) {
  const { c, small, title, card, field, row } = useTheme();
  const mine = item.role === "user";
  return (
    <View
      style={{
        ...card,
        alignSelf: mine ? "flex-end" : "flex-start",
        maxWidth: mine ? "87%" : "100%",
        borderColor: mine ? "#FFDEC7" : c.line,
        backgroundColor: mine ? c.peach : c.surface,
        gap: 10,
      }}
    >
      {!mine && (
        <View style={{ ...row, gap: 7 }}>
          <Mark size={20} />
          <Text style={{ color: c.ink, fontWeight: "700" }}>smartdoc</Text>
          <View style={{ flex: 1 }} />
          <Tap
            accessibilityLabel="Copy answer"
            onPress={() => Clipboard.setStringAsync(item.content)}
          >
            <Icon size={17} name="copy" color={c.muted} />
          </Tap>
        </View>
      )}
      {mine ? (
        <Text selectable style={{ color: c.ink, lineHeight: 24, fontSize: 16 }}>
          {item.content}
        </Text>
      ) : (
        <Reading text={item.content} refs={item.citations} cite={cite} />
      )}
      {(item.citations?.length
        ? item.citations
        : (item.retrieved_chunks || []).map((x, i) => ({
            ...x,
            index: i + 1,
            title: x.source_title,
            snippet: x.content_preview || "",
          }))
      ).map((ref, i) => (
        <Tap
          key={i}
          style={{
            ...row,
            gap: 8,
            padding: 11,
            borderRadius: 12,
            backgroundColor: c.paper,
          }}
          onPress={() => cite(ref)}
        >
          <Text style={{ color: c.rust }}>[{ref.index}]</Text>
          <Text numberOfLines={1} style={{ ...small, flex: 1 }}>
            {ref.title}
          </Text>
          <Icon name="arrow-up-right" size={15} />
        </Tap>
      ))}
    </View>
  );
}
export default function Chat({
  items,
  space,
  choose,
  progress,
  stop,
  older,
  user,
  draft,
  setDraft,
  attach,
  send,
  depth,
  changeDepth,
  busy,
  cite,
  source,
  clear,
}) {
  const { c, small, title, card, field, row } = useTheme();
  const [active, setActive] = React.useState(false);
  const last = useRef(null);
  const keepPosition = useRef(false);
  const scroll = useRef(),
    input = useRef();
  function select(i) {
    if (!i) return attach();
    if (i === 2)
      setDraft("Summarize the main ideas and cite the supporting passages.");
    if (i === 1 && !draft) setDraft("https://");
    input.current?.focus();
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingVertical: 12, gap: 14 }}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          const id = items.at(-1)?.id;
          if (!keepPosition.current && (progress || id !== last.current))
            scroll.current?.scrollToEnd();
          last.current = id;
          keepPosition.current = false;
        }}
      >
        {older && (
          <Tap
            disabled={!!busy}
            onPress={() => {
              keepPosition.current = true;
              older();
            }}
          >
            <Text style={{ ...small, textAlign: "center", padding: 8 }}>
              Load earlier messages
            </Text>
          </Tap>
        )}
        {items.length ? (
          items.map((m) => <Message key={m.id} item={m} cite={cite} />)
        ) : progress ? null : (
          <Welcome user={user} select={select} />
        )}
        {progress && (
          <>
            <Message item={{ role: "user", content: progress.question }} />
            {!!progress.text && (
              <Text
                selectable
                style={{ color: c.ink, fontSize: 16, lineHeight: 24 }}
              >
                {progress.text}
              </Text>
            )}
          </>
        )}
        {busy && (
          <View style={{ ...row, gap: 8 }}>
            <ActivityIndicator color={c.orange} />
            <Text style={small}>
              {progress?.text ? "Writing answer…" : busy}
            </Text>
          </View>
        )}
      </ScrollView>
      {!busy && !active && (
        <Suggestions {...{ draft, setDraft, space, choose, attach }} />
      )}
      <View
        style={{
          ...card,
          overflow: "hidden",
          padding: 10,
          gap: 6,
          marginBottom: 10,
        }}
      >
        {depth === "Deep" && <DeepLight draft={draft} />}
        {source && (
          <Tap onPress={clear} style={{ ...row, gap: 6 }}>
            <Icon name="file-text" size={16} />
            <Text style={{ ...small, flex: 1 }} numberOfLines={1}>
              {source.title}
            </Text>
            <Icon name="x" size={17} />
          </Tap>
        )}
        <TextInput
          ref={input}
          multiline
          editable={!busy && !active}
          placeholder={
            active ? "Listening…" : "Ask a question · @ sources · / prompts"
          }
          placeholderTextColor={c.muted}
          maxLength={4000}
          value={draft}
          onChangeText={setDraft}
          style={{
            fontSize: 16,
            paddingHorizontal: 6,
            maxHeight: 116,
            minHeight: 44,
            color: c.ink,
          }}
        />
        <View style={{ ...row, gap: 2 }}>
          <Tap
            disabled={!!busy || active}
            onPress={attach}
            accessibilityLabel="Attach PDF"
            style={{ padding: 11, borderRadius: 24, backgroundColor: c.paper }}
          >
            <Icon name="paperclip" />
          </Tap>
          {!active && (
            <Tap onPress={changeDepth} style={{ ...row, gap: 6, padding: 9 }}>
              <Icon name="sliders" size={15} />
              <Text style={small}>{depth}</Text>
              <Icon name="chevron-down" size={14} />
            </Tap>
          )}
          <View style={{ flex: 1 }} />
          <Voice {...{ draft, setDraft, active, setActive }} busy={!!busy} />
          <Tap
            accessibilityLabel={progress ? "Stop response" : "Send question"}
            disabled={!progress && (active || !!busy || !draft.trim())}
            onPress={progress ? stop : send}
            style={{ backgroundColor: c.orange, padding: 11, borderRadius: 24 }}
          >
            <Icon
              name={progress ? "square" : "arrow-up"}
              color={c.surface}
              size={22}
            />
          </Tap>
        </View>
      </View>
    </View>
  );
}
