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
import { row, c, small, field } from "./src/theme";

const levels = { Quick: 3, Balanced: 6, Deep: 12 };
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
  const lock = useRef(false);
  function close() {
    setSheet("");
  }
  function reset() {
    setSession(null);
    setSource(null);
    setItems([]);
    setTab("Chat");
    setRows([]);
  }
  function forget() {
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
      const doc = await api.upload(active.id, asset.name, await file.bytes());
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
      const result = await api.ask(
        active.id,
        session,
        question,
        levels[depth],
        source,
      );
      setDraft("");
      setSession(result.session_id);
      setItems((old) => [
        ...old,
        result.user_message,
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
      const created = await api.createSpace(name.trim());
      setName("");
      setSpaces((old) => [created, ...old]);
      choose(created);
    });
  }
  return (
    <SafeAreaProvider>
      <LinearGradient
        style={{ flex: 1 }}
        colors={["#FFE3CF", "#FFF6EF", c.paper, c.paper]}
        locations={[0, 0.16, 0.43, 1]}
      >
        <StatusBar style="dark" />
        <SafeAreaView style={{ flex: 1, paddingHorizontal: 18 }}>
          <View style={{ ...row, gap: 12, paddingVertical: 9 }}>
            <Tap
              accessibilityLabel="Workspaces"
              onPress={openSpaces}
              style={{
                padding: 12,
                backgroundColor: "#FFFFFFCC",
                borderRadius: 24,
              }}
            >
              <Icon name="menu" />
            </Tap>
            <Tap onPress={openSpaces} style={{ flex: 1 }}>
              <Text
                style={{
                  fontWeight: "800",
                  fontSize: 22,
                  letterSpacing: -1,
                  color: c.ink,
                }}
              >
                smartdoc<Text style={{ color: c.orange }}>.</Text>
              </Text>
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
              <Text style={{ fontWeight: "600", color: "white" }}>
                {user ? user.full_name[0].toUpperCase() : "Sign in"}
              </Text>
            </Tap>
          </View>
          {tab === "Chat" ? (
            <Chat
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
      {sheet === "spaces" && (
        <Sheet heading="Workspaces" close={close}>
          {spaces.map((s) => (
            <Item
              key={s.id}
              icon="layers"
              label={s.name}
              selected={s.id === space?.id}
              onPress={() => {
                if (!busy) choose(s);
              }}
            />
          ))}
          <TextInput
            style={field}
            placeholder="New workspace name"
            maxLength={120}
            value={name}
            onChangeText={setName}
          />
          <Button
            disabled={!name.trim() || !!busy}
            label="Create workspace"
            onPress={create}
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
                close();
              }}
            />
          ))}
        </Sheet>
      )}
      {sheet === "citation" && (
        <Sheet heading={citation.title} close={close}>
          <Text style={small}>
            {citation.kind}
            {citation.page_number ? " · Page " + citation.page_number : ""}
          </Text>
          <Text selectable style={{ lineHeight: 24, fontSize: 16 }}>
            {citation.snippet}
          </Text>
          {citation.page_number && !citation.source_url && (
            <Image
              resizeMode="contain"
              style={{ width: "100%", height: 380 }}
              source={{
                uri:
                  api.base +
                  "/sources/" +
                  encodeURIComponent(citation.source_id) +
                  "/pages/" +
                  citation.page_number +
                  "/preview",
              }}
            />
          )}
          {/^https?:\/\//i.test(citation.source_url || "") && (
            <Button
              label="Open original page"
              onPress={() =>
                Linking.openURL(citation.source_url).catch(() =>
                  Alert.alert("Cannot open link"),
                )
              }
            />
          )}
        </Sheet>
      )}
    </SafeAreaProvider>
  );
}
