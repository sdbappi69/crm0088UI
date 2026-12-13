/**
 * Lets the header search hand text to the assistant without a context. The provider sets `ask` while it is
 * mounted (only while AI and the assistant feature are active) and clears it on unmount.
 */
export const assistantBridge: { ask: ((text: string) => void) | null } = { ask: null }
