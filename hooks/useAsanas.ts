import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Asana, asanasAPI } from "../lib/api/asanas";
import { supabase } from "../lib/supabase";

type AsanasPage = {
  data: Asana[];
  nextCursor: number | undefined;
  hasMore: boolean;
  total: number;
};

// 아사나 목록 조회 (무한 스크롤)
export const useAsanas = (pageSize: number = 20) => {
  return useInfiniteQuery({
    queryKey: ["asanas"],
    queryFn: async ({ pageParam }): Promise<AsanasPage> => {
      const result = await asanasAPI.getAllAsanas();
      if (!result.success || !result.data) {
        throw new Error(
          result.message || "아사나 데이터를 불러오는데 실패했습니다.",
        );
      }

      const page = pageParam as number;
      const startIndex = page * pageSize;
      const endIndex = startIndex + pageSize;
      const paginatedData = result.data.slice(startIndex, endIndex);

      return {
        data: paginatedData,
        nextCursor: endIndex < result.data.length ? page + 1 : undefined,
        hasMore: endIndex < result.data.length,
        total: result.data.length,
      };
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage: AsanasPage) => lastPage.nextCursor,
    staleTime: 5 * 60 * 1000, // 5분
    gcTime: 10 * 60 * 1000, // 10분
    retry: 2,
  });
};

// 즐겨찾기 아사나 조회
export const useFavoriteAsanas = () => {
  return useQuery({
    queryKey: ["favoriteAsanas"],
    queryFn: async () => {
      const result = await asanasAPI.getFavoriteAsanas();
      if (!result.success) {
        throw new Error(
          result.message || "즐겨찾기 아사나를 불러오는데 실패했습니다.",
        );
      }
      return result.data || [];
    },
    staleTime: 2 * 60 * 1000, // 2분
    gcTime: 5 * 60 * 1000, // 5분
    retry: 2,
  });
};

// 아사나 상세 조회 (ID 단건 조회로 최적화)
export const useAsanaDetail = (id: string) => {
  return useQuery({
    queryKey: ["asanaDetail", id],
    queryFn: async () => {
      const result = await asanasAPI.getAsanaById(id);
      if (!result.success || !result.data) {
        throw new Error(
          result.message || "아사나 데이터를 불러오는데 실패했습니다.",
        );
      }
      return result.data;
    },
    enabled: !!id,
    staleTime: 10 * 60 * 1000, // 10분
    gcTime: 30 * 60 * 1000, // 30분
    retry: 2,
    refetchOnMount: true, // 컴포넌트 마운트 시 stale한 데이터가 있으면 refetch
    refetchOnWindowFocus: true, // 포커스 복귀 시 stale한 데이터가 있으면 refetch
  });
};

// 모든 아사나 데이터 조회 (피드용 - 페이지네이션 없이 전체 데이터)
export const useAllAsanasForFeed = () => {
  return useQuery({
    queryKey: ["allAsanasForFeed"],
    queryFn: async () => {
      const result = await asanasAPI.getAllAsanas();
      if (!result.success || !result.data) {
        throw new Error(
          result.message || "아사나 데이터를 불러오는데 실패했습니다.",
        );
      }
      return result.data;
    },
    staleTime: 10 * 60 * 1000, // 10분
    gcTime: 30 * 60 * 1000, // 30분
    retry: 2,
  });
};

// 아사나 검색
export const normalizeText = (text: string | undefined | null) =>
  (text ?? "").toString().normalize("NFC").toLowerCase().trim();

export const filterAsanasByQuery = (list: any[], query: string) => {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return list ?? [];

  const searchTerms = normalizedQuery.split(/\s+/).filter(Boolean);
  return (list ?? []).filter((asana) => {
    const krName = normalizeText(asana.sanskrit_name_kr);
    const enName = normalizeText(asana.sanskrit_name_en);
    const aliases: string[] = Array.isArray(asana.search_aliases)
      ? asana.search_aliases
      : [];

    const krMatch = searchTerms.every((term) => krName.includes(term));
    const enMatch = searchTerms.every((term) => enName.includes(term));
    const aliasMatch =
      searchTerms.every((term) =>
        aliases.some((alias) => normalizeText(alias).includes(term)),
      ) && aliases.length > 0;

    return krMatch || enMatch || aliasMatch;
  });
};

export const useAsanaSearch = (query: string) => {
  return useQuery({
    queryKey: ["asanaSearch", query],
    queryFn: async () => {
      const result = await asanasAPI.getAllAsanas();
      if (!result.success || !result.data) {
        throw new Error(
          result.message || "아사나 데이터를 불러오는데 실패했습니다.",
        );
      }

      // 한글 조합형/분해형 혼용을 대비해 NFC로 정규화한 후 비교
      const normalizedQuery = normalizeText(query);
      if (!normalizedQuery) {
        return [];
      }

      const searchTerms = normalizedQuery.split(/\s+/).filter(Boolean);
      return result.data.filter((asana) => {
        const krName = normalizeText(asana.sanskrit_name_kr);
        const enName = normalizeText(asana.sanskrit_name_en);
        const aliases: string[] = Array.isArray(asana.search_aliases)
          ? asana.search_aliases
          : [];

        const krMatch = searchTerms.every((term) => krName.includes(term));
        const enMatch = searchTerms.every((term) => enName.includes(term));
        const aliasMatch =
          searchTerms.every((term) =>
            aliases.some((alias) => normalizeText(alias).includes(term)),
          ) && aliases.length > 0;

        return krMatch || enMatch || aliasMatch;
      });
    },
    enabled: query.trim().length > 0,
    staleTime: 2 * 60 * 1000, // 2분
    gcTime: 5 * 60 * 1000, // 5분
    retry: 2,
  });
};

// 아사나 카드 뒷면 이미지(점, 화살표가 들어간 인스타 게시용). 상세 화면 슬라이드 끝에 붙인다.
// locked: 아직 공개 전인 카드. 흐리게 보이고 공개 예정일(openDate, YYYY-MM-DD)을 알려 준다.
// 못 불러오면 빈 배열(그림 슬라이드만 보인다).
export type AsanaCardSlide = { url: string; locked: boolean; openDate: string | null };

export const useAsanaCardSlides = (asanaId?: string) => {
  return useQuery({
    queryKey: ["asanaCardSlides", asanaId],
    queryFn: async (): Promise<AsanaCardSlide[]> => {
      const { data, error } = await supabase.rpc("asana_card_slides", { p_asana_id: asanaId });
      if (error) return [];
      return ((data ?? []) as { image_url: string; locked: boolean; open_date: string | null }[])
        .filter((r) => !!r.image_url)
        .map((r) => ({ url: r.image_url, locked: !!r.locked, openDate: r.open_date }));
    },
    enabled: !!asanaId,
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });
};
