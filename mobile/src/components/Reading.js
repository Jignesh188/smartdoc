import React from "react";
import { Text, View, ScrollView, Linking, Alert } from "react-native";
import { marked } from "marked";
import { useTheme } from "../theme";

export function openWeb(url) {
  if (/^https?:\/\//i.test(url))
    Linking.openURL(url).catch(() => Alert.alert("Cannot open link"));
}
const plain = (text) =>
  text
    ?.replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
function spans(tokens, refs, cite, c) {
  return tokens.map((t, i) => {
    const body = t.tokens
      ? spans(t.tokens, refs, cite, c)
      : plain(t.text || t.raw);
    if (t.type === "link" && /^https?:\/\//i.test(t.href))
      return (
        <Text
          key={i}
          style={{ color: c.rust, textDecorationLine: "underline" }}
          onPress={() => openWeb(t.href)}
        >
          {body}
        </Text>
      );
    if (t.type === "br") return "\n";
    if (typeof body === "string" && t.type === "text" && refs?.length)
      return body.split(/(\[\d+\])/).map((bit, j) => {
        const ref = refs.find((x) => "[" + x.index + "]" === bit);
        return ref ? (
          <Text
            key={j}
            style={{ color: c.rust, fontWeight: "700" }}
            onPress={() => cite(ref)}
          >
            {bit}
          </Text>
        ) : (
          bit
        );
      });
    return (
      <Text
        key={i}
        style={{
          fontWeight: t.type === "strong" ? "700" : "400",
          fontStyle: t.type === "em" ? "italic" : "normal",
          fontFamily: t.type === "codespan" ? "monospace" : undefined,
        }}
      >
        {body}
      </Text>
    );
  });
}
export function Reading({ text = "", refs, cite }) {
  const { c, small, title, card, field, row } = useTheme();
  const blocks = React.useMemo(() => {
    try {
      return marked.lexer(text, { gfm: true });
    } catch {
      return [{ type: "code", text }];
    }
  }, [text]);
  const base = { color: c.ink, lineHeight: 24, fontSize: 16 };
  return (
    <View style={{ gap: 9 }}>
      {blocks.map((t, i) => {
        if (t.type === "space") return null;
        if (t.type === "table")
          return (
            <ScrollView key={i} horizontal>
              <View>
                {[t.header, ...t.rows].map((cells, r) => (
                  <View key={r} style={{ ...row, alignItems: "stretch" }}>
                    {cells.map((cell, j) => (
                      <Text
                        selectable
                        key={j}
                        style={{
                          ...base,
                          width: 148,
                          borderWidth: 0.5,
                          borderColor: c.line,
                          padding: 8,
                          backgroundColor: r ? c.surface : c.peach,
                          fontWeight: r ? "400" : "700",
                        }}
                      >
                        {spans(cell.tokens, refs, cite, c)}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        if (t.type === "list")
          return (
            <View key={i} style={{ gap: 5 }}>
              {t.items.map((v, k) => (
                <Text selectable style={base} key={k}>
                  {t.ordered ? Number(t.start) + k + ". " : "• "}
                  {spans(marked.Lexer.lexInline(v.text), refs, cite, c)}
                </Text>
              ))}
            </View>
          );
        if (t.type === "code")
          return (
            <ScrollView key={i} horizontal>
              <Text
                selectable
                style={{
                  ...base,
                  fontFamily: "monospace",
                  fontSize: 14,
                  padding: 10,
                  backgroundColor: c.paper,
                }}
              >
                {t.text}
              </Text>
            </ScrollView>
          );
        return (
          <Text
            key={i}
            selectable
            style={[
              base,
              t.type === "heading" && {
                fontSize: 20,
                fontWeight: "700",
                marginTop: 8,
              },
            ]}
          >
            {t.tokens ? spans(t.tokens, refs, cite, c) : t.text || t.raw}
          </Text>
        );
      })}
    </View>
  );
}
