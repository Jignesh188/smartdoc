import React, { useEffect, useState } from "react";
import { Text, View, Modal, ActivityIndicator } from "react-native";
import { Mark } from "./Fields";
import { useTheme } from "../theme";
export function Transfer({ transfer }) {
  const { c, small, title, card, field, row } = useTheme();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(
      () => setSeconds(Math.floor((Date.now() - transfer.start) / 1000)),
      500,
    );
    return () => clearInterval(id);
  }, [transfer.start]);
  const { loaded, total, name } = transfer;
  const percent = Math.floor((100 * loaded) / total);
  return (
    <Modal transparent animationType="fade" onRequestClose={() => {}}>
      <View
        style={{
          flex: 1,
          backgroundColor: "#211F1D66",
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            ...card,
            borderRadius: 30,
            padding: 24,
            paddingBottom: 44,
            gap: 16,
          }}
        >
          <View style={{ ...row, gap: 10 }}>
            <Mark size={34} />
            <Text style={{ ...title, fontSize: 21, flex: 1 }}>
              {percent === 100 ? "Indexing PDF" : "Uploading PDF"}
            </Text>
            <ActivityIndicator color={c.orange} />
          </View>
          <Text numberOfLines={2} style={{ color: c.ink, fontSize: 16 }}>
            {name}
          </Text>
          <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: percent }}
            style={{
              height: 8,
              borderRadius: 8,
              overflow: "hidden",
              backgroundColor: c.line,
            }}
          >
            <View
              style={{
                width: percent + "%",
                height: 8,
                backgroundColor: c.orange,
              }}
            />
          </View>
          <View style={{ ...row, justifyContent: "space-between" }}>
            <Text style={{ ...small, color: c.rust }}>
              {percent}% · {(loaded / 1e6).toFixed(2)} /{" "}
              {(total / 1e6).toFixed(2)} MB
            </Text>
            <Text style={small}>
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}{" "}
              elapsed
            </Text>
          </View>
          <Text style={small}>
            {percent === 100
              ? "Upload complete. Preparing the document for questions…"
              : "Keep SmartDoc open until the upload finishes."}
          </Text>
        </View>
      </View>
    </Modal>
  );
}
