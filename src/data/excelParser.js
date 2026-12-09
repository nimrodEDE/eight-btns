// Minimal, dependency-free reader for .xlsx and .csv files.
// Produces: [{ name: "Sheet1", rows: [["a", "b"], ["1", "2"]] }, ...]

const MAX_ROWS = 2000;
const MAX_COLS = 100;

// ---------- ZIP (xlsx is a zip archive) ----------

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // Find "End of central directory" record
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file");

  const count = view.getUint16(eocd + 10, true);
  let ptr = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const files = {};

  for (let i = 0; i < count; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));

    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(start, start + compSize);

    files[name] = { method, raw };
    ptr += 46 + nameLen + extraLen + commentLen;
  }

  return {
    async text(name) {
      const f = files[name];
      if (!f) return null;
      const data = f.method === 0 ? f.raw : await inflateRaw(f.raw);
      return decoder.decode(data);
    },
  };
}

// ---------- XLSX ----------

function parseXml(text) {
  return new DOMParser().parseFromString(text, "application/xml");
}

function byTag(node, tag) {
  return Array.from(node.getElementsByTagNameNS("*", tag));
}

function colIndex(ref) {
  const letters = ref.replace(/[0-9]/g, "");
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function resolvePath(target) {
  if (target.startsWith("/")) return target.slice(1);
  return "xl/" + target.replace(/^\.\//, "");
}

async function parseXlsx(buffer) {
  const zip = await unzip(buffer);

  const sharedText = await zip.text("xl/sharedStrings.xml");
  const shared = sharedText
    ? byTag(parseXml(sharedText), "si").map((si) =>
        byTag(si, "t").map((t) => t.textContent).join("")
      )
    : [];

  const relsText = await zip.text("xl/_rels/workbook.xml.rels");
  const rels = {};
  if (relsText) {
    for (const r of byTag(parseXml(relsText), "Relationship")) {
      rels[r.getAttribute("Id")] = r.getAttribute("Target");
    }
  }

  const wb = parseXml(await zip.text("xl/workbook.xml"));
  const sheets = [];

  for (const s of byTag(wb, "sheet")) {
    const rid =
      s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ||
      s.getAttribute("r:id");
    const target = rels[rid];
    if (!target) continue;
    const xml = await zip.text(resolvePath(target));
    if (!xml) continue;

    const rows = [];
    for (const row of byTag(parseXml(xml), "row")) {
      const r = parseInt(row.getAttribute("r"), 10) - 1;
      if (r >= MAX_ROWS) break;
      const cells = [];
      for (const c of byTag(row, "c")) {
        const ref = c.getAttribute("r");
        const ci = ref ? colIndex(ref) : cells.length;
        if (ci >= MAX_COLS) continue;
        const type = c.getAttribute("t");
        const v = byTag(c, "v")[0]?.textContent ?? "";
        let value;
        if (type === "s") value = shared[parseInt(v, 10)] ?? "";
        else if (type === "inlineStr") value = byTag(c, "t").map((t) => t.textContent).join("");
        else if (type === "b") value = v === "1" ? "TRUE" : "FALSE";
        else value = v;
        cells[ci] = value;
      }
      rows[isNaN(r) ? rows.length : r] = Array.from(cells, (x) => x ?? "");
    }

    sheets.push({
      name: s.getAttribute("name") || `Sheet${sheets.length + 1}`,
      rows: Array.from(rows, (x) => x ?? []),
    });
  }

  return sheets;
}

// ---------- CSV ----------

function parseCsv(text) {
  text = text.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0];
  const delim = [",", ";", "\t"].reduce((best, d) =>
    firstLine.split(d).length > firstLine.split(best).length ? d : best
  , ",");

  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row.slice(0, MAX_COLS));
      row = [];
      field = "";
      if (rows.length >= MAX_ROWS) break;
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row.slice(0, MAX_COLS));
  }
  return [{ name: "Sheet1", rows }];
}

// ---------- Public ----------

export const SPREADSHEET_ACCEPT = ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

export function isSpreadsheet(file) {
  return /\.(xlsx|csv)$/i.test(file.name);
}

export async function parseSpreadsheet(file) {
  if (/\.csv$/i.test(file.name)) {
    return parseCsv(await file.text());
  }
  return parseXlsx(await file.arrayBuffer());
}
