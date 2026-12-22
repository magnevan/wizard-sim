/**
 * What the browser itself reports about a load, for its timing (load-timing.ts): the tasks that kept the page from
 * answering (Chrome's long tasks; other browsers report none, so no freeze is listed there), the files as they arrive,
 * and how long the tab was hidden. Each arrives after the fact, the earlier ones too (`buffered`).
 */
import { loadTiming } from './load-timing';

let watching = false;

export function watchLoads(): void {
  if (watching) return;
  watching = true;
  const observe = (type: string, each: (e: PerformanceEntry) => void) => {
    if (!PerformanceObserver.supportedEntryTypes?.includes(type)) return;
    new PerformanceObserver((l) => l.getEntries().forEach(each)).observe({ type, buffered: true });
  };
  observe('longtask', (e) => loadTiming.freeze(e.startTime, e.duration));
  observe('resource', (e) => loadTiming.file(e.startTime, (e as PerformanceResourceTiming).transferSize));
  let since = document.visibilityState === 'hidden' ? performance.now() : -1;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') since = performance.now();
    else if (since >= 0) { loadTiming.hidden(since); since = -1; }
  });
}
