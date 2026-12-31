import * as pdfjsLib from "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs";
pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";

const CODE_RE = /^(?:\d{3}-\d{3}|\d{3}-xxx|OF-\d{2}|OF-\d{2,3}|SC\d{3}(?:-\d{2})?|E\d{3,4}(?:-\d{4})?|C-?\d{4})$/i;
const normalizeSpace = s => String(s || "").replace(/\s+/g, " ").trim();

function inferModel(filename, firstPageText = "") {
  const text = (filename + " " + firstPageText).toUpperCase();
  if (/5570|4570/.test(text)) return "AP 5570 / 4570";
  if (/4070|5070/.test(text)) return "AP/DC-V 4070 / 5070";
  if (/5070|DP5105/.test(text)) return "AP/DC-V 5070";
  if (/3065|3060|2060/.test(text)) return "AP/DC-V 3065 / 3060 / 2060";
  return filename.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim() || "Chưa phân loại";
}

function groupByRows(items, tolerance = 3.2) {
  const sorted = [...items].sort((a, b) => Math.abs(a.y - b.y) > tolerance ? b.y - a.y : a.x - b.x);
  const rows = [];
  for (const item of sorted) {
    let row = rows.find(r => Math.abs(r.y - item.y) <= tolerance);
    if (!row) { row = { y: item.y, items: [] }; rows.push(row); }
    row.items.push(item);
  }
  return rows.map(r => r.items.sort((a, b) => a.x - b.x));
}

function rowText(row) {
  return normalizeSpace(row.map(x => x.str).join(" "));
}

function parseRows(rows, model, sourceId, pageNo) {
  const found = [];
  let chain = "";
  let current = null;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const text = rowText(row);
    const chainMatch = text.match(/\bCHAIN\s*(\d{1,3})\b/i);
    if (chainMatch) chain = chainMatch[1].padStart(2, "0");

    const tokens = row.map(t => normalizeSpace(t.str)).filter(Boolean);
    const codeIndex = tokens.findIndex(t => CODE_RE.test(t));
    let code = "", description = "";

    if (codeIndex >= 0) {
      code = tokens[codeIndex].toUpperCase();
      description = normalizeSpace(tokens.slice(codeIndex + 1).join(" "));
    } else {
      const match = text.match(/^(\d{3}-\d{3}|OF-\d{2,3}|SC\d{3}(?:-\d{2})?|E\d{3,4}(?:-\d{4})?|C-?\d{4})\s+(.+)/i);
      if (match) {
        code = match[1].toUpperCase();
        description = normalizeSpace(match[2]);
      }
    }

    if (code && description && !/^FIP$/i.test(description) && !/^CHAIN/i.test(description) && description.length >= 3) {
      if (current) found.push(current);
      current = {
        id: `${sourceId}:${pageNo}:${code}:${found.length}`,
        sourceId,
        model,
        code,
        description,
        cause: "",
        remedy: "",
        chain,
        page: pageNo
      };
    } else if (current && text.length > 2 && !/^\d{1,4}$/.test(text)) {
      if (/^(cause|nguyên nhân|detection)/i.test(text) || (!current.remedy && current.cause.length < 900)) {
        current.cause = normalizeSpace(current.cause + " " + text);
      } else if (/^(remedy|action|procedure|solution|khắc phục)/i.test(text) || current.remedy.length > 0) {
        if (current.remedy.length < 1200) {
          current.remedy = normalizeSpace(current.remedy + " " + text);
        }
      } else if (current.description.length < 500) {
        current.description = normalizeSpace(current.description + " " + text);
      }
    }
  }

  if (current) found.push(current);

  for (const item of found) {
    if (!item.cause) {
      item.cause = item.description;
    }
    if (!item.remedy) {
      item.remedy = "Chưa tách được bước xử lý riêng từ PDF. Kiểm tra chi tiết tại trang PDF nguồn.";
    }
  }

  return found;
}

export async function parsePDF(file, onProgress = () => {}) {
  const data = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const sourceId = `${file.name}:${file.size}:${file.lastModified}`;
  const records = [];
  let firstText = "";
  let totalChars = 0;

  for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
    const page = await pdf.getPage(pageNo);
    const content = await page.getTextContent();
    const items = content.items
      .filter(x => typeof x.str === "string" && x.str.trim())
      .map(x => ({ str: x.str, x: x.transform[4], y: x.transform[5], width: x.width }));

    const pageStr = items.map(x => x.str).join(" ");
    totalChars += pageStr.length;
    if (pageNo === 1) firstText = pageStr;

    const rows = groupByRows(items);
    records.push(...parseRows(rows, inferModel(file.name, firstText), sourceId, pageNo));
    onProgress(pageNo, pdf.numPages);
  }

  if (totalChars < 40) {
    throw new Error(`File "${file.name}" là bản scan dạng hình ảnh (không có dữ liệu text). Vui lòng dùng file PDF đã OCR.`);
  }

  const model = inferModel(file.name, firstText);
  records.forEach(r => { r.model = model; });

  return {
    records,
    source: {
      id: sourceId,
      name: file.name,
      model,
      pages: pdf.numPages,
      importedAt: Date.now(),
      count: records.length
    }
  };
}
