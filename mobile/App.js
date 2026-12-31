import { reveal } from "./src/services/reveal";

import {
  KeyboardProvider,
  KeyboardAvoidingView,
} from "react-native-keyboard-controller";
import { Reader, Gallery, Zoom } from "./src/screens/Reader";

import * as Clipboard from "expo-clipboard";
import Storage from "@react-native-async-storage/async-storage";
import { Theme, lightTheme, darkTheme } from "./src/theme";
import { Mark, Field } from "./src/components/Fields";
import { Transfer } from "./src/components/Transfer";
import { Manage, Options } from "./src/components/Manage";
import React, { useState, useRef, useEffect } from "react";
import {
  AccessibilityInfo,
  AppState,
  useColorScheme,
  View,
  Text,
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
import Drawer from "./src/components/Drawer";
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
    nav.current++;
    setLoadingList(false);
    setBefore(null);
    setSession(null);
    setSource(null);
    setItems([]);
    setTab("Chat");
    setRows([]);
  }
  const epoch = useRef(0),
    nav = useRef(0),
    uploading = useRef(false),
    spaceRequest = useRef(null),
    creating = useRef(null);
  const [loadingList, setLoadingList] = useState(false);
  const view = useRef({});
  view.current = { tab, space };
  function invalidate() {
    epoch.current++;
    nav.current++;
    spaceRequest.current = null;
    creating.current = null;
    uploading.current = false;
    setTransfer(null);
    setLoadingList(false);
  }
  function forget() {
    invalidate();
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
  function loadSpaces() {
    if (spaceRequest.current) return spaceRequest.current;
    const id = epoch.current;
    spaceRequest.current = api
      .workspaces()
      .then((list) => {
        if (epoch.current !== id) throw Error("Session changed.");
        setSpaces(list);
        setSpace((old) => old || list[0] || null);
        return list[0];
      })
      .finally(() => {
        if (epoch.current === id) spaceRequest.current = null;
      });
    return spaceRequest.current;
  }
  async function current() {
    const id = epoch.current;
    const existing = space || (await loadSpaces());
    if (existing) return existing;
    if (!creating.current)
      creating.current = api
        .createSpace("My workspace")
        .then((created) => {
          if (id !== epoch.current) throw Error("Session changed.");
          setSpaces((list) => [created, ...list]);
          setSpace(created);
          return created;
        })
        .finally(() => {
          if (id === epoch.current) creating.current = null;
        });
    return creating.current;
  }
  useEffect(() => {
    let live = true;
    const id = epoch.current;
    api
      .bootstrap()
      .then(({ user: account, spaces: list, more }) => {
        if (!live || epoch.current !== id || !account) return;
        setUser(account);
        setSpaces(list);
        setSpace(list[0] || null);
        setSheet((old) => (old === "login" ? "" : old));
        if (more) loadSpaces().catch(() => {});
      })
      .catch(() => {
        if (live && epoch.current === id)
          Alert.alert(
            "Connection unavailable",
            "Your workspace could not be restored. Please sign in again.",
          );
      });
    const show = Keyboard.addListener("keyboardDidShow", () =>
      setKeyboard(true),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboard(false),
    );
    return () => {
      live = false;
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
  useEffect(() => {
    if (user && tab !== "Chat" && tab !== "Profile" && !sheet) go(tab);
  }, [user?.id]);
  function go(next) {
    Keyboard.dismiss();
    close();
    const token = ++nav.current;
    setTab(next);
    setRows([]);
    setLoadingList(false);
    if (user && (next === "Files" || next === "History")) {
      setLoadingList(true);
      Promise.resolve(space || loadSpaces())
        .then((active) =>
          active
            ? (next === "Files" ? api.sources : api.history)(active.id)
            : [],
        )
        .then((data) => {
          if (nav.current === token) setRows(data);
        })
        .catch((e) => {
          if (nav.current === token) Alert.alert("SmartDoc", e.message);
        })
        .finally(() => {
          if (nav.current === token) setLoadingList(false);
        });
    }
  }
  function attach() {
    if (requireAccount(user, "upload", setSheet)) startUpload();
  }
  async function startUpload() {
    if (uploading.current)
      return Alert.alert(
        "Upload in progress",
        "You can keep using SmartDoc while this PDF is processed.",
      );
    const id = epoch.current,
      live = () => epoch.current === id;
    uploading.current = true;
    try {
      const result = await Picker.getDocumentAsync({
        type: "application/pdf",
        copyToCacheDirectory: true,
      });
      if (result.canceled || !live()) return;
      const asset = result.assets[0],
        file = new File(asset.uri);
      if (!file.size || file.size > 4500000)
        throw Error("Choose a non-empty PDF up to 4.5 MB.");
      setTransfer({
        name: asset.name,
        total: file.size,
        loaded: 0,
        start: Date.now(),
      });
      const [active, bytes] = await Promise.all([current(), file.bytes()]);
      if (!live()) return;
      const ticket = await api.upload(
        active.id,
        asset.name,
        bytes,
        (loaded) => {
          if (live()) setTransfer((prev) => prev && { ...prev, loaded });
        },
      );
      if (!live()) return;
      setTransfer((prev) => prev && { ...prev, loaded: prev.total });
      const doc = await api.followUpload(ticket, live);
      if (!doc || !live()) return;
      setTransfer((prev) => prev && { ...prev, doc, workspace: active });
      if (view.current.tab === "Files" && view.current.space?.id === active.id)
        setRows((list) => [doc, ...list.filter((x) => x.id !== doc.id)]);
    } catch (e) {
      if (live()) {
        setTransfer(null);
        Alert.alert("PDF upload", e.message);
      }
    } finally {
      if (live()) uploading.current = false;
    }
  }
  const reduced = useRef(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => (reduced.current = v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (v) => (reduced.current = v),
    );
    return () => sub.remove();
  }, []);
  function send() {
    Keyboard.dismiss();
    if (!requireAccount(user, "question", setSheet)) return;
    const question = draft.trim();
    if (!question) return;
    run("Searching your sources…", async () => {
      const task = new AbortController();
      controller.current = task;
      const feed = reveal(
        task.signal,
        () => reduced.current || AppState.currentState === "background",
      );
      setProgress({
        question,
        feed,
        start: Date.now(),
        reduced: reduced.current,
      });
      setDraft("");
      let result;
      try {
        const active = await current();
        result = await api.ask(
          active.id,
          session,
          question,
          levels[depth],
          source,
          {
            signal: task.signal,
            update: feed.update,
          },
        );
        await feed.complete(result.assistant_message.content);
      } catch (e) {
        setDraft(question);
        if (task.signal.aborted) return;
        throw e;
      } finally {
        feed.close();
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
    reset();
    const resume = sheet;
    invalidate();
    close();
    setUser(account);
    setTab("Chat");
    loadSpaces().catch(() => {});
    if (resume === "upload") {
      const id = epoch.current;
      setTimeout(() => {
        if (epoch.current === id) startUpload();
      }, 300);
    }
  }
  function openSpaces() {
    if (lock.current) return;
    if (!user) return setSheet("login");
    setSheet("spaces");
    if (!spaces.length)
      loadSpaces().catch((e) => Alert.alert("Workspace", e.message));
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
      <KeyboardProvider>
        <SafeAreaProvider>
          <LinearGradient
            style={{ flex: 1 }}
            colors={
              dark
                ? ["#30231E", "#211D1B", c.paper, "#2D211C"]
                : ["#FFF3EA", "#FFFCFA", c.paper, "#FFF0E5"]
            }
            locations={[0, 0.23, 0.76, 1]}
          >
            <StatusBar style={dark ? "light" : "dark"} />
            <SafeAreaView
              edges={["top", "left", "right"]}
              style={{ flex: 1, paddingHorizontal: 16 }}
            >
              <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
                <SafeAreaView
                  edges={keyboard ? [] : ["bottom"]}
                  style={{ flex: 1 }}
                >
                  <View style={{ ...row, gap: 10, paddingVertical: 9 }}>
                    <Tap
                      accessibilityLabel="Menu"
                      onPress={() => {
                        Keyboard.dismiss();
                        setSheet("drawer");
                      }}
                      style={{
                        padding: 12,
                        borderRadius: 24,
                        backgroundColor: dark ? "#FFFFFF16" : "#FFFFFFBC",
                        borderWidth: 1,
                        borderColor: dark ? c.line : "#FFFFFF",
                      }}
                    >
                      <Icon name="menu" />
                    </Tap>
                    <Tap onPress={openSpaces} style={{ flex: 1 }}>
                      <View style={{ ...row, gap: 5 }}>
                        <Mark size={20} />
                        <Text
                          style={{
                            fontWeight: "800",
                            fontSize: 20,
                            letterSpacing: -0.8,
                            color: c.ink,
                          }}
                        >
                          smartdoc
                        </Text>
                        <Icon name="chevron-down" size={14} color={c.muted} />
                      </View>
                      {space && (
                        <Text
                          numberOfLines={1}
                          style={{ ...small, marginLeft: 25, fontSize: 12 }}
                        >
                          {space.name}
                        </Text>
                      )}
                    </Tap>
                    {!user ? (
                      <Tap
                        onPress={() => setSheet("login")}
                        style={{
                          paddingHorizontal: 17,
                          paddingVertical: 12,
                          borderRadius: 24,
                          backgroundColor: c.ink,
                        }}
                      >
                        <Text style={{ fontWeight: "600", color: c.surface }}>
                          Sign in
                        </Text>
                      </Tap>
                    ) : tab !== "Chat" ? (
                      <Tap
                        accessibilityLabel="Return to chat"
                        onPress={() => go("Chat")}
                        style={{ padding: 12 }}
                      >
                        <Icon name="message-circle" />
                      </Tap>
                    ) : (
                      !!(items.length || draft || source) && (
                        <Tap
                          disabled={!!busy}
                          accessibilityLabel="New conversation"
                          onPress={() => {
                            reset();
                            setDraft("");
                          }}
                          style={{
                            padding: 12,
                            borderRadius: 24,
                            backgroundColor: c.surface,
                          }}
                        >
                          <Icon name="edit-3" />
                        </Tap>
                      )
                    )}
                  </View>
                  {transfer && (
                    <Transfer
                      transfer={transfer}
                      close={() => setTransfer(null)}
                      open={() => {
                        if (!busy) {
                          choose(transfer.workspace);
                          setSource(transfer.doc);
                          setTransfer(null);
                        }
                      }}
                    />
                  )}
                  {tab === "Chat" ? (
                    <Chat
                      space={space}
                      choose={setSource}
                      progress={progress}
                      stop={() => controller.current?.abort()}
                      older={before && session ? older : null}
                      {...{
                        items,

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
                      {...{
                        tab,
                        user,
                        rows,
                        select,
                        busy: busy || loadingList,
                        attach,
                      }}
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
                </SafeAreaView>
              </KeyboardAvoidingView>
            </SafeAreaView>
          </LinearGradient>
          {sheet === "drawer" && (
            <Drawer
              tab={tab}
              space={space}
              user={user}
              go={go}
              spaces={openSpaces}
              close={close}
            />
          )}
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
                    <Options
                      label={s.name}
                      open={() => manage("workspace", s)}
                    />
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
                      ? " · Expires " +
                        new Date(x.delete_at).toLocaleDateString()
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
                onPress={() =>
                  inspect(citation.source_id, citation.page_number)
                }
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
      </KeyboardProvider>
    </Theme.Provider>
  );
}
