import { normalizeBodyCheck, parseBodyCheck } from "../../constants/bodyCheck";
import { Record, RecordFormData } from "../../types/record";
import { ensureAuthenticated, supabase } from "../supabase";
import { logger } from "../utils/logger";
import { cardErrorMessage } from "../cards";
import { kstToday } from "../utils/date";

export const recordsAPI = {
  // 예전 기록에 카드를 붙인다 (그 기록에 담긴 아사나 중 하나). 규칙은 서버가 확인한다.
  setRecordCard: async (
    recordId: string,
    asanaId: string,
  ): Promise<{ success: boolean; message?: string }> => {
    const { error } = await supabase
      .from("practice_records")
      .update({ card_asana_id: asanaId, updated_at: new Date().toISOString() })
      .eq("id", recordId);
    if (error) {
      return {
        success: false,
        message: cardErrorMessage(error.message) ?? "카드를 붙이지 못했어요. 잠시 후 다시 시도해 주세요.",
      };
    }
    return { success: true };
  },


  // 기록 생성 (하루에 여러 기록 허용)
  createRecord: async (
    recordData: RecordFormData,
    userId?: string
  ): Promise<{
    success: boolean;
    data?: Record;
    message?: string;
  }> => {
    try {
      const practiceDate =
        recordData.date || kstToday();

      // 사용자 ID 확인 (파라미터로 받거나 auth에서 가져오기)
      let user_id = userId;
      if (!user_id) {
        const auth = await ensureAuthenticated();
        if (!auth) {
          return {
            success: false,
            message: "사용자 인증이 필요합니다. 다시 로그인해주세요.",
          };
        }
        user_id = auth.userId;
      }

      // 기록 페이로드. 권한은 RLS(auth.uid())가 보장하고,
      // 세션은 supabase 클라이언트가 요청에 자동 첨부하므로 별도 검증 불필요.
      const recordPayload = {
        user_id,
        practice_date: practiceDate,
        practice_time: new Date().toISOString(),
        title: recordData.title,
        asanas: recordData.asanas,
        memo: recordData.memo,
        states: recordData.states,
        photos: recordData.photos || [],
        body_check: normalizeBodyCheck(recordData.body_check),
        card_asana_id: recordData.card_asana_id ?? null,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from("practice_records")
        .insert(recordPayload)
        .select()
        .single();

      if (error) {
        logger.error("기록 저장 실패:", {
          error: error.message,
          code: error.code,
          userId: user_id,
        });
        if (
          error.code === "42501" ||
          error.message.includes("row-level security")
        ) {
          return {
            success: false,
            message: "인증이 필요합니다. 다시 로그인해주세요.",
          };
        }
        return {
          success: false,
          message: cardErrorMessage(error.message) ?? (error.message || "기록을 저장하는데 실패했습니다."),
        };
      }

      // 변환된 데이터 반환
      if (data) {
        // JSON 문자열을 파싱하여 배열로 변환
        let asanas: string[] = [];
        let states: string[] = [];
        let photos: string[] = [];

        try {
          if (typeof data.asanas === "string") {
            asanas = JSON.parse(data.asanas);
          } else if (Array.isArray(data.asanas)) {
            asanas = data.asanas;
          }

          if (typeof data.states === "string") {
            states = JSON.parse(data.states);
          } else if (Array.isArray(data.states)) {
            states = data.states;
          }

          if (typeof data.photos === "string") {
            photos = JSON.parse(data.photos);
          } else if (Array.isArray(data.photos)) {
            photos = data.photos;
          }
        } catch (error) {
          // 파싱 실패 시 빈 배열로 설정
          asanas = [];
          states = [];
          photos = [];
        }

        const convertedData: Record = {
          id: data.id,
          user_id: data.user_id,
          date: data.practice_date,
          title: data.title || `수련 기록 - ${data.practice_date}`,
          asanas: asanas,
          memo: data.memo || "",
          states: states,
          photos: photos,
          body_check: parseBodyCheck(data.body_check),
          ai_comment: data.ai_comment ?? null,
          card_asana_id: data.card_asana_id ?? null,
          created_at: data.created_at,
          updated_at: data.updated_at,
        };
        return {
          success: true,
          data: convertedData,
        };
      }

      return {
        success: true,
        data: undefined,
      };
    } catch (error) {
      return {
        success: false,
        message: "기록을 저장하는 중 오류가 발생했습니다.",
      };
    }
  },

  // 기록 삭제
  deleteRecord: async (
    id: string
  ): Promise<{
    success: boolean;
    message?: string;
  }> => {
    try {
      const { error } = await supabase
        .from("practice_records")
        .delete()
        .eq("id", id);

      if (error) {
        return {
          success: false,
          message: error.message || "기록을 삭제하는데 실패했습니다.",
        };
      }

      return {
        success: true,
      };
    } catch (error) {
      return {
        success: false,
        message: "기록을 삭제하는 중 오류가 발생했습니다.",
      };
    }
  },

  // 기록 수정
  updateRecord: async (
    recordId: string,
    formData: RecordFormData,
    userId?: string
  ): Promise<{
    success: boolean;
    data?: Record;
    message?: string;
  }> => {
    try {
      // 사용자 ID 확인 (파라미터로 받거나 auth에서 가져오기)
      let user_id = userId;
      if (!user_id) {
        const auth = await ensureAuthenticated();
        if (!auth) {
          return {
            success: false,
            message: "사용자 인증이 필요합니다. 다시 로그인해주세요.",
          };
        }
        user_id = auth.userId;
      }

      const { data, error } = await supabase
        .from("practice_records")
        .update({
          title: formData.title, // 기록 제목
          asanas: formData.asanas,
          states: formData.states,
          memo: formData.memo,
          photos: formData.photos || [],
          ...(formData.body_check !== undefined
            ? { body_check: normalizeBodyCheck(formData.body_check) }
            : {}),
          ...(formData.card_asana_id !== undefined ? { card_asana_id: formData.card_asana_id } : {}),
          practice_date: formData.date, // 수련 날짜 업데이트
          updated_at: new Date().toISOString(),
        })
        .eq("id", recordId)
        .eq("user_id", user_id)
        .select()
        .single();

      if (error) {
        return {
          success: false,
          message: cardErrorMessage(error.message) ?? "기록 수정에 실패했습니다.",
        };
      }

      if (!data) {
        return {
          success: false,
          message: "기록을 찾을 수 없습니다.",
        };
      }

      // JSON 문자열을 파싱하여 배열로 변환
      let asanas: string[] = [];
      let states: string[] = [];
      let photos: string[] = [];

      try {
        if (typeof data.asanas === "string") {
          asanas = JSON.parse(data.asanas);
        } else if (Array.isArray(data.asanas)) {
          asanas = data.asanas;
        }

        if (typeof data.states === "string") {
          states = JSON.parse(data.states);
        } else if (Array.isArray(data.states)) {
          states = data.states;
        }

        if (typeof data.photos === "string") {
          photos = JSON.parse(data.photos);
        } else if (Array.isArray(data.photos)) {
          photos = data.photos;
        }
      } catch (error) {
        asanas = [];
        states = [];
        photos = [];
      }

      // 수정된 기록 반환
      const updatedRecord: Record = {
        id: data.id,
        user_id: data.user_id,
        date: data.practice_date,
        practice_date: data.practice_date,
        practice_time: data.practice_time,
        title: data.title || `수련 기록 - ${data.practice_date}`,
        asanas: asanas,
        states: states,
        memo: data.memo || "",
        photos: photos,
        body_check: parseBodyCheck(data.body_check),
          ai_comment: data.ai_comment ?? null,
          card_asana_id: data.card_asana_id ?? null,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };

      return {
        success: true,
        data: updatedRecord,
      };
    } catch (error) {
      return {
        success: false,
        message: "기록 수정 중 오류가 발생했습니다.",
      };
    }
  },

  // 모든 수련 기록 가져오기 (프로필 통계용)
  getAllRecords: async (
    userId?: string
  ): Promise<{
    success: boolean;
    data?: Record[];
    message?: string;
  }> => {
    try {
      // 사용자 ID가 없으면 오류 반환
      if (!userId) {
        return {
          success: false,
          message: "사용자 ID가 필요합니다.",
        };
      }

      const { data, error } = await supabase
        .from("practice_records")
        .select("*")
        .eq("user_id", userId)
        .order("practice_date", { ascending: false });

      if (error) {
        return {
          success: false,
          message: error.message || "기록을 가져오는데 실패했습니다.",
        };
      }

      // 아사나 상세 정보 조회 (카드 썸네일 + 상세 화면 이름, 카테고리용)
      const allAsanas = await supabase.from("asanas").select("*");
      const asanasMap = new Map<
        string,
        {
          id: string;
          image_number?: string;
          category_name_en?: string;
          sanskrit_name_kr?: string;
          sanskrit_name_en?: string;
          [key: string]: unknown;
        }
      >();
      if (allAsanas.data) {
        allAsanas.data.forEach((a) => {
          asanasMap.set(a.id, { ...a });
        });
      }

      // 데이터 변환
      if (data && data.length > 0) {
        const convertedData: Record[] = data.map((item) => {
          let asanas: string[] = [];
          let states: string[] = [];
          let photos: string[] = [];

          try {
            if (typeof item.asanas === "string") {
              asanas = JSON.parse(item.asanas);
            } else if (Array.isArray(item.asanas)) {
              asanas = item.asanas;
            }

            if (typeof item.states === "string") {
              states = JSON.parse(item.states);
            } else if (Array.isArray(item.states)) {
              states = item.states;
            }

            if (typeof item.photos === "string") {
              photos = JSON.parse(item.photos);
            } else if (Array.isArray(item.photos)) {
              photos = item.photos;
            }
          } catch (error) {
            asanas = [];
            states = [];
            photos = [];
          }

          const asanaDetails = asanas
            .map((asanaId) => asanasMap.get(asanaId))
            .filter(Boolean) as {
            id: string;
            image_number?: string;
            category_name_en?: string;
            sanskrit_name_kr?: string;
            sanskrit_name_en?: string;
            [key: string]: unknown;
          }[];

          return {
            id: item.id,
            user_id: item.user_id,
            date: item.practice_date,
            title: item.title || `수련 기록 - ${item.practice_date}`,
            asanas: asanaDetails.length > 0 ? asanaDetails : asanas,
            memo: item.memo || "",
            states: states,
            photos: photos,
            body_check: parseBodyCheck(item.body_check),
            ai_comment: item.ai_comment ?? null,
            card_asana_id: item.card_asana_id ?? null,
            card_asana: item.card_asana_id ? (asanasMap.get(item.card_asana_id) ?? null) : null,
            created_at: item.created_at,
            updated_at: item.updated_at,
            attendance_id: item.attendance_id ?? null,
          };
        });

        return {
          success: true,
          data: convertedData,
        };
      }

      return {
        success: true,
        data: [],
      };
    } catch (error) {
      return {
        success: false,
        message: "기록을 가져오는 중 오류가 발생했습니다.",
      };
    }
  },
};
