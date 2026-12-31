const normalize = value =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[‐‑‒–—]/g, "-")
    .trim();

const compact = value => normalize(value).replace(/[^a-z0-9]/g, "");

export function searchRecords(records, query = "", model = "all") {
  const q = normalize(query);
  const qCompact = compact(query);

  const filtered = records.filter(row => {
    if (model !== "all" && row.model !== model) return false;
    if (!q) return true;
    return [row.code, row.cause, row.remedy, row.description, row.model, row.chain]
      .some(v => normalize(v).includes(q) || (qCompact.length >= 3 && compact(v).includes(qCompact)));
  });

  if (!q) {
    return filtered.sort((a, b) => String(a.code).localeCompare(String(b.code), undefined, { numeric: true }));
  }

  return filtered
    .map(row => {
      let score = 0;
      const cNorm = normalize(row.code);
      const cComp = compact(row.code);
      const descNorm = normalize(row.description);
      const causeNorm = normalize(row.cause);
      const remNorm = normalize(row.remedy);

      if (cNorm === q || (qCompact && cComp === qCompact)) score += 10000;
      else if (cNorm.startsWith(q) || (qCompact && cComp.startsWith(qCompact))) score += 5000;
      else if (qCompact.length >= 3 && cComp.includes(qCompact)) score += 2500;

      if (descNorm.includes(q)) score += 800;
      if (causeNorm.includes(q)) score += 500;
      if (remNorm.includes(q)) score += 300;

      return { row, score };
    })
    .sort((a, b) => b.score - a.score || String(a.row.code).localeCompare(String(b.row.code), undefined, { numeric: true }))
    .map(x => x.row);
}
