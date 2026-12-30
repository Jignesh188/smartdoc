export const c = {
  paper: "#FAFAF8",
  ink: "#211F1D",
  muted: "#696560",
  line: "#E7E5DF",
  orange: "#F43E01",
  rust: "#BB3407",
  peach: "#FFF0E6",
};
export const row = { flexDirection: "row", alignItems: "center" };
export const title = {
  fontSize: 28,
  letterSpacing: -1.1,
  fontWeight: "700",
  color: c.ink,
};
export const small = { fontSize: 13, lineHeight: 19, color: c.muted };
export const card = {
  backgroundColor: "white",
  borderWidth: 1,
  borderColor: c.line,
  borderRadius: 22,
  padding: 16,
};
export const field = {
  ...card,
  borderRadius: 15,
  fontSize: 16,
  color: c.ink,
  paddingVertical: 13,
};
