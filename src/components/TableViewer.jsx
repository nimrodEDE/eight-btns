import { useState } from "react";

function toCsv(rows) {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const v = String(cell ?? "");
          return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
        })
        .join(",")
    )
    .join("\r\n");
}

export default function TableViewer({ table, accent }) {
  const [sheetIndex, setSheetIndex] = useState(0);
  const sheets = table.sheets || [];
  const sheet = sheets[sheetIndex];
  if (!sheet) return null;

  // Drop trailing empty rows and pad rows to equal width
  const rows = sheet.rows.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const [header, ...body] = rows;

  function handleDownload() {
    const blob = new Blob(["﻿" + toCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${table.name.replace(/\.[^.]+$/, "")}${sheets.length > 1 ? `-${sheet.name}` : ""}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white/5 px-4 py-2">
        <span className="text-sm text-slate-300">{table.name}</span>
        <button
          onClick={handleDownload}
          className="rounded-lg border border-white/10 px-3 py-1 text-xs text-slate-300 transition-colors hover:border-white/25 hover:text-white"
        >
          הורדה &#8595;
        </button>
      </div>

      {sheets.length > 1 && (
        <div className="flex gap-1 overflow-x-auto border-b border-white/10 bg-white/[0.02] px-2 pt-2">
          {sheets.map((s, i) => (
            <button
              key={i}
              onClick={() => setSheetIndex(i)}
              className={`whitespace-nowrap rounded-t-lg px-3 py-1.5 text-xs transition-colors ${
                i === sheetIndex ? "bg-white/10 text-white" : "text-slate-400 hover:text-white"
              }`}
              style={i === sheetIndex ? { borderBottom: `2px solid ${accent}` } : undefined}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-slate-500">הגיליון ריק</p>
      ) : (
        <div className="max-h-[500px] overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10">
              <tr>
                {Array.from({ length: width }, (_, i) => (
                  <th
                    key={i}
                    className="whitespace-nowrap border-b border-white/10 bg-surface-light px-4 py-2.5 text-start font-semibold text-white"
                  >
                    {header[i] ?? ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, r) => (
                <tr key={r} className="odd:bg-white/[0.02] hover:bg-white/[0.05]">
                  {Array.from({ length: width }, (_, i) => (
                    <td key={i} className="whitespace-nowrap border-b border-white/5 px-4 py-2 text-slate-300">
                      {row[i] ?? ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
