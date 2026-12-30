import { createContext, useContext } from "react";
function makeTheme(dark) {
  const c = dark
    ? {
        dark: true,
        surface: "#292623",
        ink: "#F9F6F2",
        line: "#49423C",
        paper: "#191715",
        muted: "#C2BAB2",
        rust: "#FF996E",
        peach: "#482B20",
        orange: "#F43E01",
      }
    : {
        dark: false,
        surface: "#FFFFFF",
        paper: "#FAFAF8",
        ink: "#211F1D",
        muted: "#696560",
        line: "#E7E5DF",
        orange: "#F43E01",
        rust: "#BB3407",
        peach: "#FFF0E6",
      };
  const row = { flexDirection: "row", alignItems: "center" };
  const title = {
    fontSize: 28,
    letterSpacing: -1.1,
    fontWeight: "700",
    color: c.ink,
  };
  const small = { fontSize: 13, lineHeight: 19, color: c.muted };
  const card = {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: 22,
    padding: 16,
  };
  const field = {
    ...card,
    borderRadius: 15,
    fontSize: 16,
    color: c.ink,
    paddingVertical: 13,
  };

  return { c, card, field, row, title, small };
}
export const lightTheme = makeTheme(false),
  darkTheme = makeTheme(true);
export const Theme = createContext(lightTheme);
export const useTheme = () => useContext(Theme);
