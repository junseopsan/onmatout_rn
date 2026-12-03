import { supabase } from "../supabase";
import { logger } from "../utils/logger";

export interface Asana {
  id: string;
  sanskrit_name_kr: string;
  sanskrit_name_en: string;
  level: string;
  effect: string;
  created_at: string;
  updated_at: string;
  category_key: string;
  /** 카드 번호 순서 (1 부터). 목록의 기본 순서 */
  card_order?: number | null;
  image_number: string;
  asana_meaning: string;
  image_count?: number | null;
  /** 검색용 별칭 (예: 나무, 나무자세 → 브륵샤아사나) */
  search_aliases?: string[] | null;
}

export const asanasAPI = {
  // ID로 아사나 조회
  getAsanaById: async (
    asanaId: string
  ): Promise<{
    success: boolean;
    data?: Asana;
    message?: string;
  }> => {
    try {
      const { data, error } = await supabase
        .from("asanas")
        .select("*")
        .eq("id", asanaId)
        .single();

      if (error) {
        return {
          success: false,
          message: error.message || "아사나를 찾을 수 없습니다.",
        };
      }

      return {
        success: true,
        data,
      };
    } catch (error) {
      return {
        success: false,
        message: "아사나 조회 중 오류가 발생했습니다.",
      };
    }
  },

  // 즐겨찾기 추가/제거
  toggleFavorite: async (
    asanaId: string,
    userId?: string
  ): Promise<{
    success: boolean;
    message?: string;
  }> => {
    try {
      // 사용자 ID 확인 (파라미터로 받거나 auth에서 가져오기)
      let user_id = userId;
      if (!user_id) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          return {
            success: false,
            message: "사용자 인증이 필요합니다.",
          };
        }
        user_id = user.id;
      }

      logger.log("사용자 ID:", user_id);
      logger.log("auth.uid():", (await supabase.auth.getUser()).data.user?.id);

      // RLS 정책을 우회하기 위해 서비스 키를 사용하거나, 
      // 현재 사용자 ID가 auth.uid()와 일치하는지 확인
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (currentUser && currentUser.id !== user_id) {
        logger.log("사용자 ID 불일치 - auth.uid()와 전달받은 user_id가 다름");
        // auth.uid()가 undefined인 경우 전달받은 user_id 사용
        if (!currentUser.id) {
          logger.log("auth.uid()가 undefined이므로 전달받은 user_id 사용");
        } else {
          return {
            success: false,
            message: "사용자 인증이 일치하지 않습니다.",
          };
        }
      }

      // 기존 즐겨찾기 확인
      const { data: existingFavorite } = await supabase
        .from("user_favorite_asanas")
        .select("id")
        .eq("user_id", user_id)
        .eq("asana_id", asanaId)
        .single();

      if (existingFavorite) {
        // 즐겨찾기 제거
        const { error } = await supabase
          .from("user_favorite_asanas")
          .delete()
          .eq("user_id", user_id)
          .eq("asana_id", asanaId);

        if (error) {
          logger.error("즐겨찾기 제거 에러:", error);
          return {
            success: false,
            message: `즐겨찾기 제거에 실패했습니다: ${error.message}`,
          };
        }

        return {
          success: true,
          message: "즐겨찾기가 제거되었습니다.",
        };
      } else {
        // 즐겨찾기 추가
        const { error } = await supabase.from("user_favorite_asanas").insert({
          user_id: user_id,
          asana_id: asanaId,
        });

        if (error) {
          logger.error("즐겨찾기 추가 에러:", error);
          return {
            success: false,
            message: `즐겨찾기 추가에 실패했습니다: ${error.message}`,
          };
        }

        return {
          success: true,
          message: "즐겨찾기가 추가되었습니다.",
        };
      }
    } catch (error) {
      return {
        success: false,
        message: "즐겨찾기 처리 중 오류가 발생했습니다.",
      };
    }
  },

  // 사용자의 즐겨찾기 아사나 목록 가져오기
  getFavoriteAsanas: async (): Promise<{
    success: boolean;
    data?: string[]; // 아사나 ID 배열
    message?: string;
  }> => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return {
          success: false,
          message: "사용자 인증이 필요합니다.",
        };
      }

      const { data, error } = await supabase
        .from("user_favorite_asanas")
        .select("asana_id")
        .eq("user_id", user.id);

      if (error) {
        return {
          success: false,
          message: "즐겨찾기 목록을 가져오는데 실패했습니다.",
        };
      }

      const favoriteIds = data?.map((item) => item.asana_id) || [];
      return {
        success: true,
        data: favoriteIds,
      };
    } catch (error) {
      return {
        success: false,
        message: "즐겨찾기 목록을 가져오는 중 오류가 발생했습니다.",
      };
    }
  },

  // 모든 아사나 가져오기 (페이지네이션으로 모든 데이터 조회)
  getAllAsanas: async (): Promise<{
    success: boolean;
    data?: Asana[];
    message?: string;
  }> => {
    try {
      const allAsanas: Asana[] = [];
      let page = 0;
      const pageSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase
          .from("asanas")
          .select("*")
          .order("card_order", { ascending: true, nullsFirst: false })
          .order("sanskrit_name_kr", { ascending: true })
          .range(page * pageSize, (page + 1) * pageSize - 1);

        if (error) {
          return {
            success: false,
            message: error.message || "아사나 데이터를 가져오는데 실패했습니다.",
          };
        }

        if (data && data.length > 0) {
          allAsanas.push(...data);
          hasMore = data.length === pageSize;
          page++;
        } else {
          hasMore = false;
        }
      }

      return {
        success: true,
        data: allAsanas,
      };
    } catch (error) {
      return {
        success: false,
        message: "아사나 데이터를 가져오는 중 오류가 발생했습니다.",
      };
    }
  },
};
