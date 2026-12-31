import { parsePDF } from "./pdfParser.js";
import { getAllRecords, getSources, saveImport, getCachedTranslation, saveCachedTranslation, clearAllData } from "./storage.js";
import { searchRecords } from "./searchEngine.js";

const $ = id => document.getElementById(id);
const modelSelect = $("modelSelect");
const searchInput = $("searchInput");
const results = $("results");
let allRecords = [];
let debounce;
const langModeMap = new Map();

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

async function translateTextGTX(text) {
  if (!text || !text.trim()) return "";
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=vi&dt=t&q=${encodeURIComponent(text.slice(0, 1800))}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Translate failed");
  const data = await res.json();
  if (Array.isArray(data) && Array.isArray(data[0])) {
    return data[0].map(seg => seg[0]).join("");
  }
  return text;
}

async function ensureVietnamese(record) {
  const cached = await getCachedTranslation(record.id);
  if (cached && cached.causeVi && cached.remedyVi) return cached;
  if (!navigator.onLine) return null;

  try {
    const rawCause = record.cause && !record.cause.startsWith("Chưa tách") ? record.cause : record.description;
    const [causeVi, remedyVi] = await Promise.all([
      translateTextGTX(rawCause),
      translateTextGTX(record.remedy)
    ]);
    const payload = { causeVi, remedyVi };
    await saveCachedTranslation(record.id, payload);
    return payload;
  } catch {
    return null;
  }
}

async function renderCardContent(cardEl, record) {
  const mode = langModeMap.get(record.id) || "vi";
  const causeEl = cardEl.querySelector(".js-cause");
  const remedyEl = cardEl.querySelector(".js-remedy");
  const btnEl = cardEl.querySelector(".js-lang-btn");

  const rawCause = record.cause && !record.cause.startsWith("Chưa tách") ? record.cause : record.description;

  if (mode === "en") {
    causeEl.textContent = rawCause;
    remedyEl.textContent = record.remedy;
    btnEl.textContent = "Dịch Tiếng Việt";
    btnEl.hidden = false;
    return;
  }

  const viData = await ensureVietnamese(record);
  if (viData) {
    causeEl.textContent = viData.causeVi;
    remedyEl.textContent = viData.remedyVi;
    btnEl.textContent = "Xem bản gốc (EN)";
    btnEl.hidden = false;
  } else {
    causeEl.textContent = rawCause;
    remedyEl.textContent = record.remedy;
    btnEl.hidden = true;
  }
}

function render() {
  const q = searchInput.value.trim();
  const rows = searchRecords(allRecords, q, modelSelect.value);

  if (!allRecords.length) {
    $("resultCount").textContent = "0 mục";
    results.innerHTML = `<div class="empty"><div class="empty-icon">⌕</div><strong>Sẵn sàng tra cứu</strong><p>Chọn PDF tài liệu kỹ thuật để lập chỉ mục trên thiết bị.</p></div>`;
    return;
  }

  if (!rows.length) {
    $("resultCount").textContent = "0 mục";
    results.innerHTML = `<div class="empty"><div class="empty-icon">⌕</div><strong>Không tìm thấy kết quả</strong><p>Thử mã lỗi khác hoặc chọn “Tất cả model”.</p></div>`;
    return;
  }

  // Nếu người dùng nhập từ khóa/mã lỗi cụ thể -> hiển thị 1 kết quả chuẩn xác nhất; nếu để trống -> hiển thị danh sách rút gọn
  const displayRows = q ? rows.slice(0, 1) : rows.slice(0, 50);
  $("resultCount").textContent = `${displayRows.length.toLocaleString("vi-VN")} mục`;

  results.innerHTML = displayRows.map(r => {
    const rawCause = r.cause && !r.cause.startsWith("Chưa tách") ? r.cause : r.description;
    return `<article class="error-card" data-id="${escapeHTML(r.id)}">
      <div class="card-top"><span class="code">${escapeHTML(r.code)}</span><span class="model">${escapeHTML(r.model)}</span></div>
      <div class="field"><b>Mô tả / Nguyên nhân</b><p class="js-cause">${escapeHTML(rawCause)}</p></div>
      <div class="field"><b>Cách khắc phục</b><p class="js-remedy">${escapeHTML(r.remedy)}</p></div>
      <div class="card-footer">
        <span class="source">CHAIN ${escapeHTML(r.chain || "—")} · Trang PDF ${r.page}</span>
        <button type="button" class="lang-btn js-lang-btn" hidden>Xem bản gốc (EN)</button>
      </div>
    </article>`;
  }).join("");

  displayRows.forEach(r => {
    const cardEl = results.querySelector(`[data-id="${CSS.escape(r.id)}"]`);
    if (!cardEl) return;
    renderCardContent(cardEl, r);
    const btn = cardEl.querySelector(".js-lang-btn");
    btn.addEventListener("click", () => {
      const nextMode = (langModeMap.get(r.id) || "vi") === "vi" ? "en" : "vi";
      langModeMap.set(r.id, nextMode);
      renderCardContent(cardEl, r);
    });
  });

  if (!q && rows.length > 50) {
    results.insertAdjacentHTML("beforeend", `<p class="status" style="grid-column:1/-1">Đang hiển thị 50/${rows.length} mã lỗi đầu tiên. Nhập mã lỗi để tra cứu chính xác.</p>`);
  }
}

async function refresh() {
  allRecords = await getAllRecords();
  const sources = await getSources();
  const current = modelSelect.value;
  modelSelect.innerHTML = '<option value="all">Tất cả model</option>' +
    [...new Set(allRecords.map(r => r.model))].sort().map(m => `<option value="${escapeHTML(m)}">${escapeHTML(m)}</option>`).join("");
  modelSelect.value = [...modelSelect.options].some(o => o.value === current) ? current : "all";

  if (sources.length) {
    $("statusText").textContent = `${allRecords.length.toLocaleString("vi-VN")} mã lỗi từ ${sources.length} tài liệu đã lưu trên thiết bị.`;
    $("clearAllBtn").hidden = false;
  } else {
    $("statusText").textContent = "Chưa có dữ liệu. Thêm file PDF để bắt đầu.";
    $("clearAllBtn").hidden = true;
  }
  render();
}

$("importBtn").addEventListener("click", () => $("pdfInput").click());
$("pdfInput").addEventListener("change", async e => {
  const files = [...e.target.files];
  if (!files.length) return;
  $("importBtn").disabled = true;
  try {
    for (const file of files) {
      $("statusText").textContent = `Đang đọc ${file.name}…`;
      const parsed = await parsePDF(file, (p, total) => {
        $("statusText").textContent = `${file.name}: đang phân tích trang ${p}/${total}…`;
      });
      if (!parsed.records.length) {
        throw new Error(`Không trích xuất được mã lỗi từ ${file.name}. PDF có thể là bản scan hoặc bố cục không được hỗ trợ.`);
      }
      await saveImport(parsed.records, parsed.source);
    }
    await refresh();
    $("statusText").textContent = "Đã nhập PDF thành công. Dữ liệu được lưu ngoại tuyến trên thiết bị.";
  } catch (err) {
    $("statusText").textContent = `Lỗi: ${err.message}`;
  } finally {
    $("importBtn").disabled = false;
    e.target.value = "";
  }
});

$("clearAllBtn").addEventListener("click", async () => {
  if (!confirm("Xóa toàn bộ tài liệu PDF và dữ liệu mã lỗi đã lưu?")) return;
  await clearAllData();
  await refresh();
});

$("searchBtn").addEventListener("click", render);
$("clearBtn").addEventListener("click", () => { searchInput.value = ""; render(); searchInput.focus(); });
searchInput.addEventListener("input", () => { clearTimeout(debounce); debounce = setTimeout(render, 180); });
modelSelect.addEventListener("change", render);

const updateNetwork = () => {
  const online = navigator.onLine;
  $("networkState").textContent = online ? "● Online" : "● Offline";
  $("networkState").classList.toggle("offline", !online);
};
window.addEventListener("online", updateNetwork);
window.addEventListener("offline", updateNetwork);
updateNetwork();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

refresh().catch(err => {
  $("statusText").textContent = `Không mở được cơ sở dữ liệu: ${err.message}`;
});
