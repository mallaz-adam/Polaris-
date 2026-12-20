const paths = {
  appearance: <>
    <path d="M12 4.6a7.4 7.4 0 0 1 0 14.8Z" fill="currentColor" fillOpacity=".24" stroke="none" />
    <circle cx="12" cy="12" r="7.4" />
    <path d="M12 4.6v14.8" />
  </>,
  archive: <><path d="M5.5 9.4v8.1a1.3 1.3 0 0 0 1.3 1.3h10.4a1.3 1.3 0 0 0 1.3-1.3V9.4" /><rect x="4.5" y="5.2" width="15" height="4.2" rx="1" /><path d="M10 13.2h4" /></>,
  save: <><path d="M5 6.4A1.4 1.4 0 0 1 6.4 5h9.9l2.7 2.7v9.9a1.4 1.4 0 0 1-1.4 1.4H6.4A1.4 1.4 0 0 1 5 17.6Z" /><path d="M8.9 5v4.5h6.2V5m.85 14v-5.3h-7.9V19" /></>,
  notes: <><path d="M6.4 5h11.2A1.4 1.4 0 0 1 19 6.4v7.8L14.2 19H6.4A1.4 1.4 0 0 1 5 17.6V6.4A1.4 1.4 0 0 1 6.4 5Z" /><path d="M19 14.2h-3.4a1.4 1.4 0 0 0-1.4 1.4V19M8.6 9h6.8m-6.8 3.4h4" /></>,
};

export function ToolIcon({ tool }: { tool: keyof typeof paths }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[tool]}</svg>;
}
