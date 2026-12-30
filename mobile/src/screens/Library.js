import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { Button, Item } from "../components/UI";
import { title, small, field, card, c } from "../theme";
export default function Library({
  tab,
  user,
  rows,
  select,
  busy,
  login,
  logout,
  spaces,
  attach,
  reload,
}) {
  const [filter, setFilter] = useState("");
  const profile = tab === "Profile",
    files = tab === "Files";
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 12, paddingVertical: 24 }}
    >
      <Text style={title}>{tab}</Text>
      {!user ? (
        <View style={{ ...card, gap: 18 }}>
          <Text style={{ fontSize: 19, fontWeight: "600" }}>
            Your workspace, across devices
          </Text>
          <Text style={small}>
            Sign in to access saved conversations, PDFs and web sources.
          </Text>
          <Button label="Sign in or register" onPress={login} />
        </View>
      ) : profile ? (
        <>
          <View style={{ ...card, gap: 6 }}>
            <Text style={{ fontSize: 22, fontWeight: "700" }}>
              {user.full_name}
            </Text>
            <Text style={small}>{user.email}</Text>
          </View>
          <Item icon="layers" label="Manage workspaces" onPress={spaces} />
          <Item icon="log-out" label="Sign out" onPress={logout} />
        </>
      ) : (
        <>
          <TextInput
            placeholder={"Search " + tab.toLowerCase()}
            value={filter}
            onChangeText={setFilter}
            style={field}
          />
          {files && <Button label="Upload PDF" onPress={attach} />}
          {!rows.length && !busy && (
            <Text style={small}>
              {files
                ? "Your uploaded PDFs and links will appear here."
                : "Your conversations will appear here."}
            </Text>
          )}
          {rows
            .filter((x) => x.title.toLowerCase().includes(filter.toLowerCase()))
            .map((x) => (
              <Item
                key={x.id}
                icon={
                  files
                    ? x.source_type === "url"
                      ? "link"
                      : "file-text"
                    : "message-square"
                }
                label={x.title}
                detail={
                  files ? x.status : new Date(x.updated_at).toLocaleDateString()
                }
                onPress={() => select(x)}
              />
            ))}
          <Button light label="Refresh" onPress={reload} />
        </>
      )}
      {busy && <ActivityIndicator color={c.orange} />}
    </ScrollView>
  );
}
