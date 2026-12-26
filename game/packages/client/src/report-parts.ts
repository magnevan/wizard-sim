/** What the report box (report.ts) and the notices of reports on their way (report-outbox.ts) share. */
import { gzip, type ReportFile } from './report-send';

export const css = {
  field: 'width:100%;box-sizing:border-box;resize:vertical;background:#0f0d18;color:#fff;border:1px solid #3c3552;padding:6px;font:inherit;',
  button: 'background:#2b2540;color:#e6e0ff;border:1px solid #4a4266;padding:4px 10px;font:inherit;cursor:pointer;',
  main: 'background:#ffd860;color:#1a1726;border:1px solid #ffd860;padding:4px 14px;font:inherit;font-weight:600;cursor:pointer;',
};

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, style: string, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.style.cssText = style; e.textContent = text;
  return e;
}

/** Downloads the whole report as a file (scripts/read-report.mjs reads it), without the picture. Gives the file's name. */
export async function saveReport(r: ReportFile): Promise<string> {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([await gzip(JSON.stringify(r))] as BlobPart[], { type: 'application/gzip' }));
  a.download = `wizard-sim-${r.id}.json.gz`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return a.download;
}
