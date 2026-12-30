import React from "react";
import { View, Text } from "react-native";
import { Tap, Icon } from "./UI";
import { useTheme } from "../theme";
export default function Dock({ tab, go, start }) {
  const { c, small, title, card, field, row } = useTheme();
  return (
    <View style={{ ...row, gap: 10, paddingBottom: 8 }}>
      <View
        style={{
          ...row,
          flex: 1,
          padding: 6,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.line,
          borderRadius: 36,
          justifyContent: "space-between",
        }}
      >
        {[
          ["Chat", "message-circle"],
          ["History", "clock"],
          ["Files", "folder"],
          ["Profile", "user"],
        ].map(([label, icon]) => {
          const active = tab === label;
          return (
            <Tap
              key={label}
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              onPress={() => go(label)}
              style={{
                ...row,
                justifyContent: "center",
                gap: 6,
                flex: active ? 2.1 : 1,
                paddingVertical: 13,
                backgroundColor: active ? c.ink : c.surface,
                borderRadius: 26,
              }}
            >
              <Icon
                size={18}
                name={icon}
                color={active ? c.surface : c.muted}
              />
              {active && (
                <Text
                  style={{ color: c.surface, fontWeight: "600", fontSize: 12 }}
                >
                  {label}
                </Text>
              )}
            </Tap>
          );
        })}
      </View>
      <Tap
        accessibilityLabel="New chat"
        onPress={start}
        style={{ padding: 17, backgroundColor: c.ink, borderRadius: 32 }}
      >
        <Icon name="edit-3" color={c.surface} />
      </Tap>
    </View>
  );
}
