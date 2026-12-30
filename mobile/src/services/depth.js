export const levels = Object.freeze({ Quick: 3, Balanced: 6, Deep: 8 });
export const depthKey = "depth.v2";

// Never replay a Deep preference saved by the old OpenGL renderer.
// Explicit selections made with the new renderer still persist.
export function restoreDepth(current, legacy) {
  if (
    typeof current === "string" &&
    Object.prototype.hasOwnProperty.call(levels, current)
  )
    return current;
  return legacy === "Quick" ? "Quick" : "Balanced";
}
