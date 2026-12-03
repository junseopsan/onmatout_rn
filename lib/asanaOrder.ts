// 아사나 목록 순서.
// 기본은 카드 번호 순서(좌법 01 부터 휴식 03 까지, 분류 안에서는 쉬운 것부터: DB asanas.card_order).
// 이름으로 검색했을 때만 가나다순.

type Orderable = {
  card_order?: number | null;
  sanskrit_name_kr?: string | null;
  sanskrit_name_en?: string | null;
};

const byName = (a: Orderable, b: Orderable) => {
  const primary = (a?.sanskrit_name_kr || "")
    .trim()
    .localeCompare((b?.sanskrit_name_kr || "").trim(), "ko", { sensitivity: "base" });
  if (primary !== 0) return primary;
  return (a?.sanskrit_name_en || "")
    .trim()
    .localeCompare((b?.sanskrit_name_en || "").trim(), "en", { sensitivity: "base" });
};

export const sortAsanasByName = <T extends Orderable>(list: T[]): T[] =>
  [...(list || [])].sort(byName);

export const sortAsanasByCardOrder = <T extends Orderable>(list: T[]): T[] =>
  [...(list || [])].sort((a, b) => {
    const ao = a?.card_order ?? Number.MAX_SAFE_INTEGER;
    const bo = b?.card_order ?? Number.MAX_SAFE_INTEGER;
    return ao !== bo ? ao - bo : byName(a, b);
  });
