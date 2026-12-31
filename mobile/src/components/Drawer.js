import React from "react";
import { View, Text, Modal, Pressable, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Tap, Icon } from "./UI";
import { Mark } from "./Fields";
import { useTheme } from "../theme";
export default function Drawer({ tab, go, spaces, space, user, close }) {
  const { c, row, small } = useTheme();
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: "#14100E55" }}>
        <Pressable
          accessibilityLabel="Close menu"
          style={{ position: "absolute", inset: 0 }}
          onPress={close}
        />
        <SafeAreaView
          style={{
            width: "82%",
            maxWidth: 360,
            flex: 1,
            backgroundColor: c.paper,
            borderTopRightRadius: 30,
            borderBottomRightRadius: 30,
            paddingHorizontal: 16,
          }}
        >
          <View
            style={{
              ...row,
              gap: 8,
              paddingVertical: 20,
              paddingHorizontal: 10,
            }}
          >
            <Mark size={27} />
            <Text
              style={{
                flex: 1,
                color: c.ink,
                fontSize: 23,
                fontWeight: "800",
                letterSpacing: -1,
              }}
            >
              smartdoc
            </Text>
            <Tap
              accessibilityLabel="Close"
              onPress={close}
              style={{ padding: 10 }}
            >
              <Icon name="x" />
            </Tap>
          </View>
          <ScrollView contentContainerStyle={{ gap: 6 }}>
            {[
              ["Chat", "message-circle"],
              ["History", "clock"],
              ["Files", "folder"],
              ["Profile", "user"],
            ].map(([label, icon]) => (
              <Tap
                key={label}
                onPress={() => go(label)}
                accessibilityState={{ selected: tab === label }}
                style={{
                  ...row,
                  gap: 14,
                  padding: 16,
                  borderRadius: 19,
                  backgroundColor: label === tab ? c.peach : "transparent",
                }}
              >
                <Icon name={icon} color={label === tab ? c.rust : c.ink} />
                <Text style={{ color: c.ink, fontSize: 16, fontWeight: "600" }}>
                  {label}
                </Text>
              </Tap>
            ))}
            <View
              style={{ height: 1, backgroundColor: c.line, marginVertical: 14 }}
            />
            <Tap onPress={spaces} style={{ ...row, padding: 14, gap: 12 }}>
              <Icon name="layers" />
              <View style={{ flex: 1 }}>
                <Text style={small}>Workspace</Text>
                <Text
                  style={{ color: c.ink, fontWeight: "600" }}
                  numberOfLines={1}
                >
                  {space?.name || "Choose workspace"}
                </Text>
              </View>
              <Icon name="chevron-right" size={17} />
            </Tap>
          </ScrollView>
          <Tap
            onPress={() => go("Profile")}
            style={{
              padding: 16,
              marginVertical: 14,
              backgroundColor: c.surface,
              borderRadius: 20,
            }}
          >
            <Text style={{ fontWeight: "700", color: c.ink }}>
              {user?.full_name || "Guest"}
            </Text>
            <Text style={small} numberOfLines={1}>
              {user?.email || "Sign in or register"}
            </Text>
          </Tap>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
