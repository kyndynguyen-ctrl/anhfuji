import {parsePDF} from "./pdfParser.js";
import {getAllRecords,getSources,saveImport} from "./storage.js";
import {searchRecords} from "./searchEngine.js";

const $=id=>document.getElementById(id);
const modelSelect=$("modelSelect"), searchInput=$("searchInput"), results=$("results");
let allRecords=[];
let debounce;
function escapeHTML(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function render(){
  const rows=searchRecords(allRecords,searchInput.value,modelSelect.value);
  $("resultCount").textContent=`${rows.length.toLocaleString("vi-VN")} mục`;
  if(!rows.length){results.innerHTML='<div class="empty"><div class="empty-icon">⌕</div><strong>Không tìm thấy kết quả</strong><p>Thử mã lỗi khác hoặc chọn “Tất cả model”.</p></div>';return;}
  results.innerHTML=rows.slice(0,250).map(r=>`<article class="error-card compact-card">
    <div class="card-top"><span class="code">${escapeHTML(r.code)}</span><span class="model">${escapeHTML(r.model)}</span></div>
    <p class="summary">${escapeHTML(r.description)}</p>
    <div class="source">CHAIN ${escapeHTML(r.chain||"—")} · Trang PDF ${r.page}</div>
  </article>`).join("");
  if(rows.length>250) results.insertAdjacentHTML("beforeend",`<p class="status">Đang hiển thị 250/${rows.length} kết quả. Nhập thêm từ khóa để thu hẹp.</p>`);
}
async function refresh(){
  allRecords=await getAllRecords();
  const sources=await getSources();
  const current=modelSelect.value;
  modelSelect.innerHTML='<option value="all">Tất cả model</option>'+[...new Set(allRecords.map(r=>r.model))].sort().map(m=>`<option value="${escapeHTML(m)}">${escapeHTML(m)}</option>`).join("");
  modelSelect.value=[...modelSelect.options].some(o=>o.value===current)?current:"all";
  $("statusText").textContent=sources.length?`${allRecords.length.toLocaleString("vi-VN")} mã lỗi từ ${sources.length} tài liệu đã lưu trên thiết bị.`:"Chưa có dữ liệu. Thêm file PDF để bắt đầu.";
  render();
}
$("importBtn").addEventListener("click",()=>$("pdfInput").click());
$("pdfInput").addEventListener("change",async e=>{
  const files=[...e.target.files]; if(!files.length)return;
  $("importBtn").disabled=true;
  try{
    for(const file of files){
      $("statusText").textContent=`Đang đọc ${file.name}…`;
      const parsed=await parsePDF(file,(p,total)=>{$("statusText").textContent=`${file.name}: đang phân tích trang ${p}/${total}…`;});
      if(!parsed.records.length) throw new Error(`Không trích xuất được mã lỗi từ ${file.name}. PDF có thể là bản scan hoặc bố cục không được hỗ trợ.`);
      await saveImport(parsed.records,parsed.source);
    }
    await refresh();
    $("statusText").textContent="Đã nhập PDF thành công. Dữ liệu được lưu ngoại tuyến trên thiết bị.";
  }catch(err){$("statusText").textContent=`Lỗi: ${err.message}`;}
  finally{$("importBtn").disabled=false;e.target.value="";}
});
$("searchBtn").addEventListener("click",render);
$("clearBtn").addEventListener("click",()=>{searchInput.value="";render();searchInput.focus();});
searchInput.addEventListener("input",()=>{clearTimeout(debounce);debounce=setTimeout(render,120);});
modelSelect.addEventListener("change",render);
const updateNetwork = () => {
  $("networkState").textContent = navigator.onLine ? "● Online" : "● Offline";
};
window.addEventListener("online", updateNetwork);
window.addEventListener("offline", updateNetwork);
updateNetwork();
if("serviceWorker" in navigator && location.protocol!=="file:") navigator.serviceWorker.register("./sw.js").catch(()=>{});
refresh().catch(err=>$("statusText").textContent=`Không mở được cơ sở dữ liệu: ${err.message}`);
