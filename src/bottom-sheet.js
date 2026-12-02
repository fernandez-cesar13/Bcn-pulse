// Heights of the mobile bottom sheet, from lowest to highest.
export const SHEET_STATES = Object.freeze(["peek", "half", "full"]);

function step(state, offset) {
  const index = SHEET_STATES.indexOf(state);
  const next = Math.min(Math.max(index + offset, 0), SHEET_STATES.length - 1);
  return SHEET_STATES[next];
}

export function raiseSheet(state) {
  return step(state, 1);
}

export function lowerSheet(state) {
  return step(state, -1);
}

// After a drag, the sheet snaps to the state whose height is closest to where it was released.
export function settleSheet(draggedHeight, heights) {
  return SHEET_STATES.reduce((best, state) =>
    Math.abs(heights[state] - draggedHeight) < Math.abs(heights[best] - draggedHeight) ? state : best);
}

// While dragging, the sheet follows the pointer but never goes below peek or above full.
export function dragSheetHeight({ startHeight, startY, currentY }, heights) {
  return Math.min(Math.max(startHeight + startY - currentY, heights.peek), heights.full);
}
