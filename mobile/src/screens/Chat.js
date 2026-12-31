import { Suggestions } from "../components/Suggestions";
import { Message, LiveAnswer } from "../components/Answer";
import { DeepLight } from "../components/DeepLight";
import { Voice } from "../components/Voice";
import { Mark } from "../components/Fields";
import React, { useRef } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import { useTheme } from "../theme";
import { Tap, Icon } from "../components/UI";

function Welcome() {
  const { c } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        paddingBottom: 22,
      }}
    >
      <LinearGradient
        colors={c.dark ? ["#523523", "#362A22"] : ["#FFFFFF", "#FFEEE1"]}
        style={{
          width: 68,
          height: 68,
          borderRadius: 23,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderColor: c.dark ? c.line : "white",
          boxShadow: "0 8px 24px rgba(172,77,20,0.09)",
        }}
      >
        <Mark size={38} />
      </LinearGradient>
      <Text
        style={{
          fontSize: 27,
          letterSpacing: -1,
          fontWeight: "600",
          textAlign: "center",
          color: c.ink,
        }}
      >
        What can I help with?
      </Text>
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
  const { c, small, card, row } = useTheme();
  const [active, setActive] = React.useState(false);
  const last = useRef(null);
  const keepPosition = useRef(false);
  const scroll = useRef();
  const follow = useRef(true);
  const onCite = useRef(cite);
  onCite.current = cite;
  const renderRow = React.useCallback(
    ({ item }) => <Message item={item} cite={onCite.current} />,
    [],
  );
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderRow}
        initialNumToRender={7}
        maxToRenderPerBatch={5}
        windowSize={5}
        style={{ flex: 1 }}
        ref={scroll}
        keyboardDismissMode="on-drag"
        scrollEventThrottle={64}
        onScroll={({ nativeEvent: e }) => {
          follow.current =
            e.contentSize.height -
              e.contentOffset.y -
              e.layoutMeasurement.height <
            110;
        }}
        ListEmptyComponent={progress ? null : <Welcome />}

        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingVertical: 12, gap: 14 }}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          const id = items.at(-1)?.id;
          if (
            !keepPosition.current &&
            ((progress && follow.current) || id !== last.current)
          )
            scroll.current?.scrollToEnd({ animated: false });
          last.current = id;
          keepPosition.current = false;
        }}
        ListHeaderComponent={
          older ? (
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
          ) : null
        }
        ListFooterComponent={
          <>
            {progress && (
              <>
                <Message item={{ role: "user", content: progress.question }} />
                <LiveAnswer progress={progress} />
              </>
            )}
            {busy && !progress && (
              <View style={{ ...row, gap: 8 }}>
                <ActivityIndicator color={c.orange} />
                <Text style={small}>{busy}</Text>
              </View>
            )}
          </>
        }
      />
      {!busy && !active && (
        <Suggestions {...{ draft, setDraft, space, choose, attach }} />
      )}
      <View
        style={{
          ...card,
          overflow: "hidden",
          borderRadius: 27,
          backgroundColor: c.dark ? "#302D2BED" : "#FFFFFFE8",
          borderColor: c.dark ? "#51463F" : "#FFFFFF",
          boxShadow: "0 5px 22px rgba(63,39,25,0.10)",
          padding: 10,
          gap: 6,
          marginBottom: 10,
        }}
      >
        {depth === "Deep" && <DeepLight />}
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
          multiline
          editable={!busy && !active}
          placeholder={active ? "Listening…" : "Message SmartDoc"}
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
