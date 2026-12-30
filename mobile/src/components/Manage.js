import React, { useState } from "react";
import { Alert, Linking, Text } from "react-native";
import { Sheet, Item, Button, Tap, Icon } from "./UI";
import { Field } from "./Fields";
import { useTheme } from "../theme";
export function Options({ open, label }) {
  const { c, small, title, card, field, row } = useTheme();
  return (
    <Tap
      accessibilityLabel={"Manage " + label}
      onPress={(e) => {
        e.stopPropagation();
        open();
      }}
      style={{ padding: 11, backgroundColor: c.paper, borderRadius: 18 }}
    >
      <Icon name="more-horizontal" size={18} />
    </Tap>
  );
}
export function Manage({ entry, close, remove, rename, busy, inspect }) {
  const { c, small, title, card, field, row } = useTheme();
  const { kind, target } = entry;
  const label = target.title || target.name;
  const [name, setName] = useState(label);
  const description =
    kind === "workspace"
      ? "This also removes its chats and sources."
      : kind === "source"
        ? "This removes the source from your workspace."
        : "This deletes all messages in this chat.";
  function confirm() {
    Alert.alert(
      "Delete " + kind + "?",
      label + "\n\n" + description + " This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: remove },
      ],
    );
  }
  return (
    <Sheet heading="Manage" close={close}>
      <Text style={small}>{label}</Text>
      {kind === "source" && (
        <Item
          label={
            target.source_type === "url"
              ? "Read saved webpage"
              : "Page preview & evidence"
          }
          icon="book-open"
          onPress={() => inspect(target.id, 1, target)}
        />
      )}
      {kind === "chat" && (
        <>
          <Field
            placeholder="Chat title"
            icon="edit-3"
            value={name}
            maxLength={150}
            onChangeText={setName}
          />
          <Button
            disabled={busy || !name.trim() || name.trim() === label}
            label="Save title"
            onPress={() => rename(name.trim())}
          />
        </>
      )}
      {kind === "source" && /^https?:\/\//i.test(target.source_url || "") && (
        <Item
          icon="external-link"
          label="Open original link"
          detail={target.source_url}
          onPress={() =>
            Linking.openURL(target.source_url).catch(() =>
              Alert.alert("Cannot open link"),
            )
          }
        />
      )}
      <Tap
        disabled={busy}
        style={{
          padding: 16,
          alignItems: "center",
          backgroundColor: "#FFF0EC",
          borderRadius: 16,
        }}
        onPress={confirm}
      >
        <Text style={{ color: "#B3261E", fontWeight: "700" }}>
          Delete {kind}
        </Text>
      </Tap>
    </Sheet>
  );
}
