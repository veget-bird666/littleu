export type History = { past: string[]; present: string; future: string[] };
export function record(history: History, next: string): History {
  return next === history.present ? history : { past: [...history.past, history.present].slice(-100), present: next, future: [] };
}
export function travel(history: History, direction: 'undo' | 'redo'): History {
  if (direction === 'undo') {
    if (!history.past.length) return history;
    return { past: history.past.slice(0, -1), present: history.past.at(-1)!, future: [history.present, ...history.future] };
  }
  if (!history.future.length) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) };
}
