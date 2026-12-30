import { Reader, Gallery, Zoom } from "./src/screens/Reader";
import { useColorScheme } from "react-native";
import * as Clipboard from "expo-clipboard";
import Storage from "@react-native-async-storage/async-storage";
import { Theme, lightTheme, darkTheme } from "./src/theme";
import { Mark, Field } from "./src/components/Fields";
import { Transfer } from "./src/components/Transfer";
import { Manage, Options } from "./src/components/Manage";
import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Image,
  Keyboard,
  BackHandler,
  Alert,
  Linking,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import * as Picker from "expo-document-picker";
import { File } from "expo-file-system";
import * as api from "./src/services/api";
import { requireAccount } from "./src/services/access";
import Chat from "./src/screens/Chat";
import Auth from "./src/screens/Auth";
import Library from "./src/screens/Library";
import Dock from "./src/components/Dock";
import { Icon, Tap, Sheet, Item, Button } from "./src/components/UI";

import { levels, depthKey, restoreDepth } from "./src/services/depth";
export default function App() {
  const [user, setUser] = useState(null),
    [spaces, setSpaces] = useState([]),
    [space, setSpace] = useState(null),
    [name, setName] = useState("");
  const [session, setSession] = useState(null),
    [items, setItems] = useState([]),
    [source, setSource] = useState(null),
    [draft, setDraft] = useState(""),
    [depth, setDepth] = useState("Balanced");
  const [tab, setTab] = useState("Chat"),
    [rows, setRows] = useState([]),
    [sheet, setSheet] = useState(""),
    [citation, setCitation] = useState(null),
    [busy, setBusy] = useState(""),
    [keyboard, setKeyboard] = useState(false);
  const [transfer, setTransfer] = useState(null),
    [entry, setEntry] = useState(null),
    [value, setValue] = useState("");
  const [reader, setReader] = useState(null),
    [appearance, setAppearance] = useState("Light"),
    [progress, setProgress] = useState(null),
    [before, setBefore] = useState(null),
    [description, setDescription] = useState("");
  const controller = useRef(null);
  const scheme = useColorScheme();
  const dark =
    appearance === "Dark" || (appearance === "System" && scheme === "dark");
  const theme = dark ? darkTheme : lightTheme;
  const { row, c, small } = theme;
  useEffect(() => {
    Storage.multiGet(["appearance", depthKey, "depth"])
      .then(([[, theme], [, level], [, legacy]]) => {
        if (["Light", "Dark", "System"].includes(theme)) setAppearance(theme);
        setDepth(restoreDepth(level, legacy));
      })
      .catch(() => {});
    return () => controller.current?.abort();
  }, []);
  function persist(key, next) {
    Storage.setItem(key, next).catch(() =>
      Alert.alert("Unable to save preference"),
    );
  }
  function inspect(id, page = 1, target) {
    run("Opening source…", async () => {
      const doc =
        target || (await api.sources(space.id)).find((x) => x.id === id);
      if (!doc) throw Error("Source no longer available.");
      setReader({ source: doc, initial: page || 1 });
      setSheet("reader");
    });
  }
  function older() {
    run("Loading earlier messages…", async () => {
      const page = await api.messages(session, before);
      setBefore(page.length === 40 ? page[0].id : null);
      setItems((old) => [...page, ...old]);
    });
  }
  function erase() {
    Alert.alert(
      "Permanently delete account?",
      "All your workspaces, sources and chats will be deleted. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete permanently",
          style: "destructive",
          onPress: () =>
            run("Deleting account…", async () => {
              await api.request("/auth/me", undefined, true, {
                method: "DELETE",
              });
              forget();
            }),
        },
      ],
    );
  }
  function manage(kind, target) {
    if (lock.current) return;
    setEntry({ kind, target });
    setSheet("manage");
  }
  function removeEntry() {
    run("Deleting…", async () => {
      const { kind, target } = entry;
      await api.remove(kind, target.id);
      close();
      setEntry(null);
      if (kind === "workspace") {
        const remaining = spaces.filter((s) => s.id !== target.id);
        setSpaces(remaining);
        if (space?.id === target.id) choose(remaining[0] || null);
      } else {
        setRows((old) => old.filter((x) => x.id !== target.id));
        if (kind === "source") {
          if (source?.id === target.id) setSource(null);
          setItems((old) =>
            old.map((m) => ({
              ...m,
              citations: m.citations?.filter((x) => x.source_id !== target.id),
              retrieved_chunks: m.retrieved_chunks?.filter(
                (x) => x.source_id !== target.id,
              ),
            })),
          );
        }
        if (kind === "chat" && session === target.id) {
          setItems([]);
          setBefore(null);
          setSession(null);
        }
      }
    });
  }
  function renameEntry(title) {
    run("Saving…", async () => {
      const updated = await api.rename(entry.target.id, title);
      setRows((old) => old.map((x) => (x.id === updated.id ? updated : x)));
      close();
    });
  }
  function accountPassword() {
    run("Updating account…", async () => {
      if (user.has_password) {
        await api.request("/auth/forgot-password", { email: user.email });
        Alert.alert("Check your email", "Look for a password reset link.");
      } else {
        await api.request("/auth/create-password", {
          password: value,
          user_id: user.id,
        });
        setUser({ ...user, has_password: true });
        Alert.alert("Password created");
      }
      close();
    });
  }
  const [details, setDetails] = useState([]);
  function settings(next) {
    if (next === "copy") {
      Clipboard.setStringAsync(space.id).then(() =>
        Alert.alert("Workspace ID copied"),
      );
      return;
    }
    if (lock.current) return;
    if (!["storage", "gallery"].includes(next)) {
      setSheet(next);
      return;
    }
    run("Loading…", async () => {
      const active = space || (await loadSpaces());
      const data = !active
        ? []
        : next === "storage"
          ? await api.sources(active.id)
          : await api.gallery(active.id);
      setDetails(data);
      setSheet(next);
    });
  }
  const lock = useRef(false);
  function close() {
    setValue("");
    setSheet("");
  }
  function reset() {
    setBefore(null);
    setSession(null);
    setSource(null);
    setItems([]);
    setTab("Chat");
    setRows([]);
  }
  function forget() {
    setReader(null);
    setDetails([]);
    setEntry(null);
    setCitation(null);
    setName("");
    setDescription("");
    reset();
    setDraft("");
    setUser(null);
    setSpaces([]);
    setSpace(null);
    close();
  }
  async function run(label, fn) {
    if (lock.current) return;
    lock.current = true;
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      if (e.expired) {
        forget();
        setSheet("login");
      } else
        Alert.alert(
          "SmartDoc",
          e.name === "AbortError"
            ? "Request timed out. Check your connection and try again."
            : e.message,
        );
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  async function loadSpaces() {
    const list = await api.workspaces();
    setSpaces(list);
    setSpace(list[0] || null);
    return list[0];
  }
  async function current() {
    const existing = space || (await loadSpaces());
    if (existing) return existing;
    const created = await api.createSpace("My workspace");
    setSpaces([created]);
    setSpace(created);
    return created;
  }
  useEffect(() => {
    run("Opening workspace…", async () => {
      const account = await api.restore();
      if (account) {
        setUser(account);
        await loadSpaces();
      }
    });
    const show = Keyboard.addListener("keyboardDidShow", () =>
      setKeyboard(true),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboard(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (tab === "Chat") return false;
      setTab("Chat");
      return true;
    });
    return () => back.remove();
  }, [tab]);
  function go(next) {
    if (lock.current) return;
    Keyboard.dismiss();
    setTab(next);
    setRows([]);
    if (user && (next === "Files" || next === "History"))
      run("Loading…", async () => {
        const active = space || (await loadSpaces());
        if (active)
          setRows(
            await (next === "Files" ? api.sources : api.history)(active.id),
          );
      });
  }
  function attach() {
    if (!requireAccount(user, "upload", setSheet)) return;
    run("Preparing PDF…", async () => {
      const result = await Picker.getDocumentAsync({
        type: "application/pdf",
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0],
        file = new File(asset.uri);
      if (file.size > 4500000) throw Error("Please choose a PDF up to 4.5 MB.");
      const active = await current();
      setBusy("Indexing " + asset.name + "…");
      const bytes = await file.bytes();
      if (!bytes.length) throw Error("This PDF is empty.");
      setTransfer({
        name: asset.name,
        total: bytes.length,
        loaded: 0,
        start: Date.now(),
      });
      let doc;
      try {
        doc = await api.upload(active.id, asset.name, bytes, (loaded) =>
          setTransfer((prev) => prev && { ...prev, loaded }),
        );
      } finally {
        setTransfer(null);
      }
      if (doc.status !== "indexed") {
        Alert.alert(
          "Document processing",
          doc.warnings?.join("\n") || "Check Files for progress.",
        );
        return;
      }
      reset();
      setSource(doc);
    });
  }
  function send() {
    Keyboard.dismiss();
    if (!requireAccount(user, "question", setSheet)) return;
    const question = draft.trim();
    if (!question) return;
    run("Searching your sources…", async () => {
      const active = await current();
      const task = new AbortController();
      controller.current = task;
      setProgress({ question, text: "" });
      setDraft("");
      let result;
      try {
        result = await api.ask(
          active.id,
          session,
          question,
          levels[depth],
          source,
          {
            signal: task.signal,
            update: (text) => setProgress({ question, text }),
          },
        );
      } catch (e) {
        setDraft(question);
        if (task.signal.aborted) return;
        throw e;
      } finally {
        controller.current = null;
        setProgress(null);
      }

      setSession(result.session_id);
      setItems((old) => [
        ...old,
        result.user_message ?? {
          id: result.assistant_message.id + "-question",
          role: "user",
          content: question,
        },
        result.assistant_message,
      ]);
    });
  }
  function select(entry) {
    if (lock.current) return;
    if (tab === "Files") {
      if (entry.status !== "indexed")
        return Alert.alert("Source status", entry.status);
      reset();
      setSource(entry);
    } else
      run("Opening chat…", async () => {
        const entries = await api.messages(entry.id);
        reset();
        setSession(entry.id);
        setItems(entries);
        setBefore(entries.length === 40 ? entries[0].id : null);
        setDraft("");
      });
  }
  function signedIn(account) {
    const resume = sheet;
    close();
    setUser(account);
    setTab("Chat");
    if (resume === "upload") attach();
    else run("Opening workspace…", loadSpaces);
  }
  function openSpaces() {
    if (lock.current) return;
    if (!user) return setSheet("login");
    setSheet("spaces");
    if (!spaces.length) run("Loading…", loadSpaces);
  }
  function choose(s) {
    reset();
    setSpace(s);
    close();
  }
  function create() {
    if (!name.trim()) return;
    run("Creating workspace…", async () => {
      const created = await api.createSpace(name.trim(), description.trim());
      setDescription("");
      setName("");
      setSpaces((old) => [created, ...old]);
      choose(created);
    });
  }
  return (
    <Theme.Provider value={theme}>
      <SafeAreaProvider>
        <LinearGradient
          style={{ flex: 1 }}
          colors={
            dark
              ? ["#462919", "#2A211D", c.paper, c.paper]
              : ["#FFE3CF", "#FFF6EF", c.paper, c.paper]
          }
          locations={[0, 0.16, 0.43, 1]}
        >
          <StatusBar style={dark ? "light" : "dark"} />
          <SafeAreaView style={{ flex: 1, paddingHorizontal: 18 }}>
            <View style={{ ...row, gap: 12, paddingVertical: 9 }}>
              <Tap
                accessibilityLabel="Workspaces"
                onPress={openSpaces}
                style={{
                  padding: 12,
                  backgroundColor: c.surface,
                  borderRadius: 24,
                }}
              >
                <Icon name="menu" />
              </Tap>
              <Tap onPress={openSpaces} style={{ flex: 1 }}>
                {" "}
                <View style={{ ...row, gap: 5 }}>
                  <Mark size={23} />
                  <Text
                    style={{
                      fontWeight: "800",
                      fontSize: 22,
                      letterSpacing: -1,
                      color: c.ink,
                    }}
                  >
                    smartdoc
                  </Text>
                </View>
                {space && (
                  <Text numberOfLines={1} style={small}>
                    {space.name} ⌄
                  </Text>
                )}
              </Tap>
              <Tap
                disabled={!!busy}
                onPress={() => (user ? go("Profile") : setSheet("login"))}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  backgroundColor: c.ink,
                  borderRadius: 26,
                }}
              >
                <Text style={{ fontWeight: "600", color: c.surface }}>
                  {user ? user.full_name[0].toUpperCase() : "Sign in"}
                </Text>
              </Tap>
            </View>
            {tab === "Chat" ? (
              <Chat
                space={space}
                choose={setSource}
                progress={progress}
                stop={() => controller.current?.abort()}
                older={before && session ? older : null}
                {...{
                  items,
                  user,
                  draft,
                  setDraft,
                  attach,
                  send,
                  depth,
                  busy,
                  source,
                }}
                clear={() => {
                  if (!busy) setSource(null);
                }}
                changeDepth={() => setSheet("depth")}
                cite={(ref) => {
                  setCitation(ref);
                  setSheet("citation");
                }}
              />
            ) : (
              <Library
                inspect={inspect}
                appearance={appearance}
                workspace={space}
                manage={manage}
                depth={depth}
                settings={settings}
                addLink={() => {
                  setValue("");
                  setSheet("link");
                }}
                key={tab}
                {...{ tab, user, rows, select, busy, attach }}
                login={() => setSheet("login")}
                spaces={openSpaces}
                reload={() => go(tab)}
                logout={() =>
                  run("Signing out…", async () => {
                    try {
                      await api.request("/auth/logout", {});
                    } catch (e) {
                      if (!e.expired) throw e;
                    }
                    forget();
                  })
                }
              />
            )}
            {!keyboard && (
              <Dock
                tab={tab}
                go={go}
                start={() => {
                  if (!busy) {
                    reset();
                    setDraft("");
                  }
                }}
              />
            )}
          </SafeAreaView>
        </LinearGradient>
        {["login", "question", "upload"].includes(sheet) && (
          <Auth
            close={close}
            success={signedIn}
            reason={
              sheet === "upload"
                ? "Sign in to choose a PDF from your phone."
                : sheet === "question"
                  ? "Your draft is saved here. Sign in, then tap send."
                  : "Access your documents and conversations."
            }
          />
        )}
        {transfer && <Transfer transfer={transfer} />}
        {sheet === "manage" && entry && (
          <Manage
            inspect={inspect}
            entry={entry}
            close={close}
            busy={!!busy}
            remove={removeEntry}
            rename={renameEntry}
          />
        )}
        {sheet === "password" && (
          <Sheet
            heading={user.has_password ? "Reset password" : "Create password"}
            close={close}
          >
            <Text style={small}>
              {user.has_password
                ? "Send a reset link to " + user.email
                : "Use at least 8 characters, including uppercase, lowercase and a number."}
            </Text>
            {!user.has_password && (
              <Field
                placeholder="New password"
                icon="lock"
                secureTextEntry
                value={value}
                onChangeText={setValue}
              />
            )}
            <Button
              disabled={!!busy || (!user.has_password && !value)}
              label={user.has_password ? "Send reset link" : "Save password"}
              onPress={accountPassword}
            />
          </Sheet>
        )}
        {sheet === "link" && (
          <Sheet heading="Add a link" close={close}>
            <Field
              icon="link"
              placeholder="Public webpage URL"
              autoCapitalize="none"
              keyboardType="url"
              value={value}
              onChangeText={setValue}
            />
            <Text style={small}>
              Review the link in chat, add an optional question, then tap send
              to index the page.
            </Text>
            <Button
              label="Continue in chat"
              disabled={!/^https?:\/\/[^\s]+$/i.test(value.trim())}
              onPress={() => {
                reset();
                setDraft((value.trim() + " " + draft).trim());
                close();
              }}
            />
          </Sheet>
        )}
        {sheet === "spaces" && (
          <Sheet heading="Workspaces" close={close}>
            {spaces.map((s) => (
              <Item
                key={s.id}
                action={
                  <Options label={s.name} open={() => manage("workspace", s)} />
                }
                icon="layers"
                label={s.name}
                selected={s.id === space?.id}
                onPress={() => {
                  if (!busy) choose(s);
                }}
              />
            ))}
            <Field
              placeholder="New workspace name"
              maxLength={120}
              value={name}
              onChangeText={setName}
            />
            <Field
              placeholder="Description (optional)"
              icon="align-left"
              value={description}
              maxLength={500}
              onChangeText={setDescription}
            />
            <Button
              disabled={!name.trim() || !!busy}
              label="Create workspace"
              onPress={create}
            />
          </Sheet>
        )}
        {sheet === "storage" && (
          <Sheet heading="Document storage" close={close}>
            <Text style={small}>
              {details.length} sources ·{" "}
              {(
                details.reduce((sum, x) => sum + x.file_size_bytes, 0) / 1e6
              ).toFixed(2)}{" "}
              MB in {space?.name || "this workspace"}
            </Text>
            {details.map((x) => (
              <Item
                key={x.id}
                icon={x.source_type === "url" ? "link" : "file-text"}
                label={x.title}
                detail={
                  (x.file_size_bytes / 1e6).toFixed(2) +
                  " MB" +
                  (x.delete_at
                    ? " · Expires " + new Date(x.delete_at).toLocaleDateString()
                    : "")
                }
                onPress={() => manage("source", x)}
              />
            ))}
          </Sheet>
        )}
        {sheet === "gallery" && (
          <Gallery
            groups={details}
            close={close}
            inspect={inspect}
            refresh={() => settings("gallery")}
          />
        )}
        {sheet === "reader" && reader && (
          <Reader
            {...reader}
            close={close}
            manage={manage}
            ask={(doc, prompt) => {
              if (doc.status !== "indexed")
                return Alert.alert("Source status", doc.status);
              reset();
              setSource(doc);
              if (prompt) setDraft(prompt);
              close();
            }}
          />
        )}
        {sheet === "appearance" && (
          <Sheet heading="Appearance" close={close}>
            {["Light", "Dark", "System"].map((x) => (
              <Item
                key={x}
                icon={
                  x === "System" ? "monitor" : x === "Dark" ? "moon" : "sun"
                }
                selected={appearance === x}
                label={x}
                onPress={() => {
                  setAppearance(x);
                  persist("appearance", x);
                  close();
                }}
              />
            ))}
          </Sheet>
        )}
        {sheet === "delete" && (
          <Sheet heading="Delete account" close={close}>
            <Text style={small}>
              Deleting your account permanently removes your chats, files and
              workspaces. Type {user.email} to confirm.
            </Text>
            <Field
              placeholder="Confirm email"
              icon="mail"
              value={value}
              autoCapitalize="none"
              onChangeText={setValue}
            />
            <Button
              disabled={!!busy || value.trim() !== user.email}
              label="Review account deletion"
              onPress={erase}
            />
          </Sheet>
        )}
        {sheet === "depth" && (
          <Sheet heading="Search depth" close={close}>
            {Object.keys(levels).map((l) => (
              <Item
                key={l}
                selected={depth === l}
                label={l}
                detail={"Retrieve up to " + levels[l] + " passages"}
                icon="sliders"
                onPress={() => {
                  setDepth(l);
                  persist(depthKey, l);
                  close();
                }}
              />
            ))}
          </Sheet>
        )}
        {sheet === "citation" && (
          <Sheet heading={citation.title} close={close}>
            <Text style={small}>
              {citation.kind}{" "}
              {citation.page_number ? " · Page " + citation.page_number : ""}
            </Text>
            <Text
              selectable
              style={{ color: c.ink, lineHeight: 24, fontSize: 16 }}
            >
              {citation.snippet}
            </Text>
            {citation.image_url && <Zoom url={citation.image_url} />}
            {citation.page_number && !citation.source_url && (
              <Zoom
                url={
                  "/api/v1/sources/" +
                  encodeURIComponent(citation.source_id) +
                  "/pages/" +
                  citation.page_number +
                  "/preview"
                }
              />
            )}
            <Button
              label="View source and evidence"
              onPress={() => inspect(citation.source_id, citation.page_number)}
            />
            <Button
              light
              label="Copy passage"
              onPress={() => Clipboard.setStringAsync(citation.snippet || "")}
            />
            {[
              ...new Set([
                citation.source_url,
                ...(citation.extracted_links || []),
              ]),
            ]
              .filter((url) => /^https?:\/\//i.test(url))
              .map((url) => (
                <Item
                  key={url}
                  label={url}
                  icon="external-link"
                  onPress={() =>
                    Linking.openURL(url).catch(() =>
                      Alert.alert("Cannot open link"),
                    )
                  }
                />
              ))}
          </Sheet>
        )}
      </SafeAreaProvider>
    </Theme.Provider>
  );
}
