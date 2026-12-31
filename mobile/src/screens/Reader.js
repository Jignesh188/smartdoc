import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { Sheet, Button, Tap, Item, Icon } from "../components/UI";
import { Field } from "../components/Fields";
import { Reading, openWeb } from "../components/Reading";
import { useTheme } from "../theme";
import * as api from "../services/api";
export function Tabs({ labels, selected, choose }) {
  const { c } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 6 }}
    >
      {labels.map((label) => (
        <Tap
          key={label}
          accessibilityState={{ selected: label === selected }}
          onPress={() => choose(label)}
          style={{
            padding: 12,
            borderRadius: 22,
            backgroundColor: label === selected ? c.ink : c.surface,
          }}
        >
          <Text
            style={{
              fontWeight: "600",
              color: label === selected ? c.surface : c.ink,
            }}
          >
            {label}
          </Text>
        </Tap>
      ))}
    </ScrollView>
  );
}
function Copy({ text }) {
  const { small, row } = useTheme();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) {
      const timer = setTimeout(() => setDone(false), 1600);
      return () => clearTimeout(timer);
    }
  }, [done]);
  return (
    <Tap
      style={{ ...row, gap: 8, paddingVertical: 10 }}
      onPress={async () => {
        await Clipboard.setStringAsync(text);
        setDone(true);
      }}
    >
      <Icon name={done ? "check" : "copy"} size={16} />
      <Text style={small}>{done ? "Copied" : "Copy text"}</Text>
    </Tap>
  );
}
export function Zoom({ url }) {
  const [scale, setScale] = useState(1),
    [error, setError] = useState(false);
  const width = Math.max(200, useWindowDimensions().width - 54);
  if (!url?.startsWith("/api/v1/sources/")) return null;
  return (
    <View style={{ gap: 8 }}>
      <Tabs
        labels={["100%", "150%", "200%", "300%"]}
        selected={scale * 100 + "%"}
        choose={(label) => setScale(parseInt(label, 10) / 100)}
      />
      {error ? (
        <Button light label="Retry image" onPress={() => setError(false)} />
      ) : (
        <ScrollView horizontal>
          <Image
            source={{ uri: api.base + url.slice(7) }}
            resizeMode="contain"
            onError={() => setError(true)}
            style={{
              width: width * scale,
              height: width * scale * (url.endsWith("/preview") ? 1.4 : 0.82),
            }}
          />
        </ScrollView>
      )}
    </View>
  );
}
export function Reader({ source, initial, close, ask, manage }) {
  const { c, small, card, row } = useTheme();
  const link = source.source_type === "url";
  const [page, setPage] = useState(initial || 1),
    [mode, setMode] = useState(link ? "Reader" : "Preview"),
    [data, setData] = useState(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError("");
    const work = link ? api.markdown(source.id) : api.evidence(source.id, page);
    work
      .then((x) => {
        if (alive) setData(x);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [page, retry, source.id, link]);
  const filtered = link
    ? []
    : (data || []).filter(
        (x) => mode === "All" || x.kind === mode.toLowerCase(),
      );
  return (
    <Sheet heading={source.title} close={close}>
      <Text selectable style={small}>
        {link
          ? source.source_url
          : [
              source.page_count + " pages",
              (source.file_size_bytes / 1e6).toFixed(2) + " MB",
              source.detected_language,
              source.text_chunk_count + " text sections",
              source.table_chunk_count + " tables",
              source.image_chunk_count + " images",
            ]
              .filter(Boolean)
              .join(" · ")}
      </Text>
      {link && (
        <Item
          icon="external-link"
          label="Open original webpage"
          onPress={() => openWeb(source.source_url)}
        />
      )}
      <Button label="Ask about this source" onPress={() => ask(source)} />
      {!link && (
        <View style={{ ...row, justifyContent: "space-between" }}>
          <Tap
            style={{ padding: 12 }}
            accessibilityLabel="Previous page"
            disabled={page <= 1}
            onPress={() => setPage(page - 1)}
          >
            <Icon name="chevron-left" />
          </Tap>
          <Text style={{ color: c.ink }}>
            Page {page} of {source.page_count}
          </Text>
          <Tap
            style={{ padding: 12 }}
            accessibilityLabel="Next page"
            disabled={page >= source.page_count}
            onPress={() => setPage(page + 1)}
          >
            <Icon name="chevron-right" />
          </Tap>
        </View>
      )}
      <Tabs
        labels={
          link
            ? ["Reader", "Raw", "Links"]
            : ["Preview", "All", "Text", "Table", "Image"]
        }
        selected={mode}
        choose={setMode}
      />
      {mode === "Preview" && (
        <Zoom
          key={page}
          url={
            "/api/v1/sources/" +
            encodeURIComponent(source.id) +
            "/pages/" +
            page +
            "/preview"
          }
        />
      )}
      {error ? (
        <>
          <Text style={small}>{error}</Text>
          <Button light label="Retry" onPress={() => setRetry(retry + 1)} />
        </>
      ) : !data ? (
        <ActivityIndicator color={c.orange} />
      ) : link ? (
        <>
          <Copy text={data.markdown || ""} />
          {mode === "Reader" ? (
            <Reading text={data.markdown || ""} />
          ) : mode === "Raw" ? (
            <Text selectable style={{ color: c.ink, fontFamily: "monospace" }}>
              {data.markdown}
            </Text>
          ) : data.extracted_links?.length ? (
            data.extracted_links.map((url, i) => (
              <Item
                key={i}
                icon="external-link"
                label={url}
                onPress={() => openWeb(url)}
              />
            ))
          ) : (
            <Text style={small}>No extracted links.</Text>
          )}
        </>
      ) : (
        mode !== "Preview" &&
        (filtered.length ? (
          filtered.map((part) => (
            <View key={part.parent_id} style={{ ...card, padding: 12, gap: 8 }}>
              <Text style={small}>{part.kind}</Text>
              {part.image_url && <Zoom url={part.image_url} />}
              <Reading text={part.raw_content || ""} />
              <Copy text={part.raw_content || ""} />
              <Button
                light
                label="Ask about this passage"
                onPress={() =>
                  ask(
                    source,
                    "Explain page " +
                      page +
                      ": " +
                      (part.raw_content || "").slice(0, 700),
                  )
                }
              />
            </View>
          ))
        ) : (
          <Text style={small}>No matching evidence on this page.</Text>
        ))
      )}
      <Button
        light
        label="Manage source"
        onPress={() => manage("source", source)}
      />
    </Sheet>
  );
}
export function Gallery({ groups, close, inspect, refresh }) {
  const { c, small, row } = useTheme();
  const [limit, setLimit] = useState(12);
  const [filter, setFilter] = useState(""),
    [selected, setSelected] = useState(null);
  if (selected)
    return (
      <Sheet heading={selected.source_title} close={() => setSelected(null)}>
        <Zoom url={selected.image_url} />
        <Text selectable style={{ color: c.ink }}>
          {selected.caption}
        </Text>
        <Button
          label={"View page " + (selected.page_number || 1)}
          onPress={() => inspect(selected.source_id, selected.page_number)}
        />
      </Sheet>
    );
  return (
    <Sheet heading="Extracted images" close={close}>
      <Field
        placeholder="Filter by document"
        value={filter}
        onChangeText={(x) => {
          setFilter(x);
          setLimit(12);
        }}
      />
      <Button light label="Refresh images" onPress={refresh} />
      {!groups.length && (
        <Text style={small}>No images in this workspace.</Text>
      )}
      <View
        style={{
          ...row,
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "flex-start",
          rowGap: 14,
        }}
      >
        {groups
          .filter((group) =>
            group.source_title.toLowerCase().includes(filter.toLowerCase()),
          )
          .flatMap((group) => group.images)
          .slice(0, limit)
          .map((pic) => (
            <Tap
              key={pic.parent_id}
              onPress={() => setSelected(pic)}
              style={{
                width: "48%",
                padding: 7,
                backgroundColor: c.surface,
                borderRadius: 17,
                gap: 5,
                borderWidth: 1,
                borderColor: c.line,
              }}
            >
              {pic.image_url?.startsWith("/api/v1/sources/") && (
                <Image
                  resizeMode="contain"
                  style={{
                    width: "100%",
                    aspectRatio: 1.25,
                    backgroundColor: "white",
                    borderRadius: 11,
                  }}
                  source={{ uri: api.base + pic.image_url.slice(7) }}
                />
              )}
              <Text
                style={{ color: c.ink, fontWeight: "600", fontSize: 13 }}
                numberOfLines={1}
              >
                {pic.source_title}
              </Text>
              <Text numberOfLines={2} style={small}>
                p. {pic.page_number} · {pic.caption}
              </Text>
            </Tap>
          ))}
      </View>
      {groups
        .filter((g) =>
          g.source_title.toLowerCase().includes(filter.toLowerCase()),
        )
        .reduce((sum, g) => sum + g.images.length, 0) > limit && (
        <Button
          light
          label="More images"
          onPress={() => setLimit(limit + 12)}
        />
      )}
    </Sheet>
  );
}
