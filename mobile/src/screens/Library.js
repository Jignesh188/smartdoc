import { Field } from "../components/Fields";
import { Options } from "../components/Manage";
import { Tap } from "../components/UI";
import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { Button, Item } from "../components/UI";
import { useTheme } from "../theme";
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
  inspect,
  appearance,
  workspace,
  manage,
  depth,
  settings,
  addLink,
}) {
  const { c, small, title, card, field, row } = useTheme();
  const [filter, setFilter] = useState("");
  const [links, setLinks] = useState(false);
  const [sort, setSort] = useState("Upload date");
  const shown = rows.filter(
    (x) =>
      (tab !== "Files" || (x.source_type === "url") === links) &&
      [x.title, x.source_url]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );

  if (tab === "Files" && sort !== "Upload date")
    shown.sort((a, b) =>
      sort === "Name"
        ? a.title.localeCompare(b.title)
        : b.file_size_bytes - a.file_size_bytes,
    );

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
          <Text style={{ color: c.ink, fontSize: 19, fontWeight: "600" }}>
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
            <Text style={{ color: c.ink, fontSize: 22, fontWeight: "700" }}>
              {user.full_name}
            </Text>
            <Text style={small}>{user.email}</Text>
          </View>
          <Text style={small}>SETTINGS</Text>
          <Item
            icon="sun"
            label="Appearance"
            detail={appearance}
            onPress={() => settings("appearance")}
          />
          {workspace && (
            <Item
              icon="copy"
              label="Copy workspace ID"
              detail={workspace.id}
              onPress={() => settings("copy")}
            />
          )}
          <Item
            icon="sliders"
            label="Search depth"
            detail={depth}
            onPress={() => settings("depth")}
          />
          <Item
            icon="lock"
            label={user.has_password ? "Reset password" : "Create password"}
            onPress={() => settings("password")}
          />
          <Item
            icon="hard-drive"
            label="Document storage"
            onPress={() => settings("storage")}
          />
          <Item
            icon="image"
            label="Extracted images"
            onPress={() => settings("gallery")}
          />
          <Item icon="layers" label="Manage workspaces" onPress={spaces} />
          <Item
            icon="user-x"
            label="Delete account"
            onPress={() => settings("delete")}
          />
          <Item icon="log-out" label="Sign out" onPress={logout} />
        </>
      ) : (
        <>
          {files && (
            <View
              style={{
                flexDirection: "row",
                padding: 4,
                borderRadius: 18,
                backgroundColor: c.line,
              }}
            >
              {["PDFs", "Links"].map((label, i) => (
                <Tap
                  key={label}
                  onPress={() => {
                    setLinks(!!i);
                    setFilter("");
                  }}
                  style={{
                    flex: 1,
                    padding: 12,
                    alignItems: "center",
                    borderRadius: 15,
                    backgroundColor: links === !!i ? c.ink : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontWeight: "600",
                      color: links === !!i ? c.surface : c.ink,
                    }}
                  >
                    {label}
                  </Text>
                </Tap>
              ))}
            </View>
          )}
          {files && (
            <Item
              icon="list"
              label={"Sort by " + sort}
              onPress={() =>
                setSort(
                  sort === "Upload date"
                    ? "Name"
                    : sort === "Name"
                      ? "File size"
                      : "Upload date",
                )
              }
            />
          )}
          <Field
            placeholder={
              files
                ? links
                  ? "Search links"
                  : "Search PDFs"
                : "Search conversations"
            }
            value={filter}
            onChangeText={setFilter}
            returnKeyType="search"
            onSubmitEditing={() => {
              if (!files && shown.length) select(shown[0]);
            }}
          />
          {files && !links && (
            <Text style={small}>
              One PDF at a time · Up to 4.5 MB · Auto-delete after 7 days
            </Text>
          )}
          {files && (
            <Button
              label={links ? "Add a link" : "Upload PDF"}
              onPress={links ? addLink : attach}
            />
          )}
          {!shown.length && !busy && (
            <Text style={small}>
              {filter
                ? "No matches. Try another search."
                : files
                  ? links
                    ? "Saved links will appear here."
                    : "Uploaded PDFs will appear here."
                  : "Your conversations will appear here."}
            </Text>
          )}
          {shown.map((x) => (
            <Item
              key={x.id}
              action={
                <Options
                  label={x.title}
                  open={() => manage(files ? "source" : "chat", x)}
                />
              }
              icon={
                files
                  ? x.source_type === "url"
                    ? "link"
                    : "file-text"
                  : "message-square"
              }
              label={x.title}
              detail={
                files
                  ? links
                    ? x.source_url
                    : x.status
                  : new Date(x.updated_at).toLocaleDateString()
              }
              onPress={() => (files ? inspect(x.id, 1, x) : select(x))}
            />
          ))}
          <Button light label="Refresh" onPress={reload} />
        </>
      )}
      {busy && <ActivityIndicator color={c.orange} />}
    </ScrollView>
  );
}
