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
import { c, row, small, title, card } from "../theme";
import { Tap, Icon } from "../components/UI";

const actions = [
  ["file-plus", "Upload PDF", "From your phone"],
  ["link", "Add a link", "Ask about a page"],
  ["align-left", "Summarize", "Find the key ideas"],
  ["help-circle", "Ask a question", "Explore a topic"],
];
function Welcome({ select, user }) {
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
                  ? ["#FFEEE0", "#FFD0AC"]
                  : i === 3
                    ? ["#34312F", "#181716"]
                    : ["#FFFFFF", "#F1F0EB"]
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
                    backgroundColor: i === 3 ? "#FFFFFF21" : "white",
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
  const mine = item.role === "user";
  return (
    <View
      style={{
        ...card,
        alignSelf: mine ? "flex-end" : "flex-start",
        maxWidth: mine ? "87%" : "100%",
        borderColor: mine ? "#FFDEC7" : c.line,
        backgroundColor: mine ? c.peach : "white",
        gap: 10,
      }}
    >
      {!mine && (
        <View style={{ ...row, gap: 7 }}>
          <Icon name="zap" size={16} color={c.orange} />
          <Text style={{ fontWeight: "700" }}>smartdoc</Text>
          <View style={{ flex: 1 }} />
          <Tap
            accessibilityLabel="Copy answer"
            onPress={() => Clipboard.setStringAsync(item.content)}
          >
            <Icon size={17} name="copy" color={c.muted} />
          </Tap>
        </View>
      )}
      <Text selectable style={{ fontSize: 16, lineHeight: 24, color: c.ink }}>
        {item.content.split(/(\*\*[^*]+\*\*)/g).map((s, i) =>
          i % 2 ? (
            <Text key={i} style={{ fontWeight: "700" }}>
              {s.slice(2, -2)}
            </Text>
          ) : (
            s
          ),
        )}
      </Text>
      {item.citations?.map((ref, i) => (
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
          if (items.length) scroll.current?.scrollToEnd();
        }}
      >
        {items.length ? (
          items.map((m) => <Message key={m.id} item={m} cite={cite} />)
        ) : (
          <Welcome user={user} select={select} />
        )}
        {busy && (
          <View style={{ ...row, gap: 8 }}>
            <ActivityIndicator color={c.orange} />
            <Text style={small}>{busy}</Text>
          </View>
        )}
      </ScrollView>
      <View style={{ ...card, padding: 12, gap: 6, marginBottom: 10 }}>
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
          editable={!busy}
          placeholder="Ask about your sources…"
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
        <View style={{ ...row, gap: 10 }}>
          <Tap
            disabled={!!busy}
            onPress={attach}
            accessibilityLabel="Attach PDF"
            style={{ padding: 11, borderRadius: 24, backgroundColor: c.paper }}
          >
            <Icon name="paperclip" />
          </Tap>
          <Tap onPress={changeDepth} style={{ ...row, gap: 6, padding: 9 }}>
            <Icon name="sliders" size={15} />
            <Text style={small}>{depth}</Text>
            <Icon name="chevron-down" size={14} />
          </Tap>
          <View style={{ flex: 1 }} />
          <Tap
            accessibilityLabel="Send question"
            disabled={!!busy || !draft.trim()}
            onPress={send}
            style={{ backgroundColor: c.orange, padding: 11, borderRadius: 24 }}
          >
            <Icon name="arrow-up" color="white" size={22} />
          </Tap>
        </View>
      </View>
    </View>
  );
}
