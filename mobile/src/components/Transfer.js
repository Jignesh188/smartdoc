import React, { useState, useEffect } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { Tap, Icon } from "./UI";
import { Mark } from "./Fields";
import { useTheme } from "../theme";
export function Transfer({ transfer, close, open }) {
  const { c, row, small } = useTheme();
  const [elapsed, time] = useState(0);
  const { name, loaded, total, start, doc, error } = transfer;
  const finished = doc || error;
  useEffect(() => {
    if (finished) return;
    const t = setInterval(
      () => time(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(t);
  }, [start, finished]);
  const percent = Math.floor((loaded / total) * 100);
  return (
    <View
      style={{
        ...row,
        gap: 10,
        borderColor: c.line,
        borderWidth: 1,
        borderRadius: 18,
        padding: 12,
        marginVertical: 5,
        backgroundColor: c.surface,
      }}
    >
      <Mark size={22} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: c.ink, fontWeight: "600" }} numberOfLines={1}>
          {name}
        </Text>
        <Text style={small} numberOfLines={2}>
          {error ||
            (doc
              ? doc.status === "indexed"
                ? "Ready to ask"
                : "Saved · Check Files"
              : (percent === 100
                  ? "Processing"
                  : "Uploading " + percent + "%") +
                " · " +
                elapsed +
                "s")}
        </Text>
        {!finished && (
          <View style={{ height: 3, backgroundColor: c.line, borderRadius: 4 }}>
            <View
              style={{
                height: 3,
                width: percent + "%",
                backgroundColor: c.orange,
              }}
            />
          </View>
        )}
      </View>
      {doc?.status === "indexed" && (
        <Tap onPress={open} style={{ padding: 8 }}>
          <Text style={{ color: c.rust, fontWeight: "600" }}>Ask</Text>
        </Tap>
      )}
      {finished ? (
        <Tap
          onPress={close}
          style={{ padding: 8 }}
          accessibilityLabel="Dismiss"
        >
          <Icon name="x" size={17} />
        </Tap>
      ) : (
        <ActivityIndicator color={c.orange} />
      )}
    </View>
  );
}
