import { UpdateUserProfileRequest, UserProfile } from "../../types/user";
import { ensureAuthenticated, supabase } from "../supabase";
import { logger } from "../utils/logger";

export const userAPI = {
  // 닉네임 중복 확인
  checkNicknameDuplicate: async (
    nickname: string,
    excludeUserId?: string
  ): Promise<{
    success: boolean;
    isDuplicate: boolean;
    message?: string;
  }> => {
    try {
      logger.log("닉네임 중복 확인 시작:", { nickname, excludeUserId });

      if (!nickname || !nickname.trim()) {
        return {
          success: false,
          isDuplicate: false,
          message: "닉네임을 입력해주세요.",
        };
      }

      // 서버 함수가 대소문자, 앞뒤 공백을 무시하고 비교한다.
      // (예전에는 전체 회원 목록을 내려받아 기기에서 비교했다)
      const { data, error } = await supabase.rpc("is_nickname_taken", {
        p_name: nickname,
        p_exclude_user_id: excludeUserId ?? null,
      });

      if (error) {
        logger.error("닉네임 중복 확인 실패:", error);
        return {
          success: false,
          isDuplicate: false,
          message: error.message,
        };
      }

      const isDuplicate = data === true;
      return {
        success: true,
        isDuplicate,
      };
    } catch (error) {
      logger.error("닉네임 중복 확인 중 오류:", error);
      return {
        success: false,
        isDuplicate: false,
        message: "닉네임 중복 확인 중 오류가 발생했습니다.",
      };
    }
  },

  // 사용자 프로필 조회
  getUserProfile: async (
    userId: string
  ): Promise<{
    success: boolean;
    data?: UserProfile;
    message?: string;
  }> => {
    try {
      logger.log("사용자 프로필 조회 시작:", userId);

      const { data, error } = await supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(); // single() 대신 maybeSingle() 사용 (0개 또는 1개 행 허용)

      if (error) {
        logger.error("사용자 프로필 조회 실패:", error);
        return {
          success: false,
          message: error.message,
        };
      }

      if (!data) {
        logger.log("사용자 프로필이 없습니다.");
        return {
          success: false,
          message: "사용자 프로필을 찾을 수 없습니다.",
        };
      }

      logger.log("사용자 프로필 조회 성공:", data);
      return {
        success: true,
        data,
      };
    } catch (error) {
      logger.error("사용자 프로필 조회 오류:", error);
      return {
        success: false,
        message: "사용자 프로필 조회 중 오류가 발생했습니다.",
      };
    }
  },

  // 사용자 프로필 생성 또는 업데이트
  upsertUserProfile: async (
    userId: string,
    profile: UpdateUserProfileRequest
  ): Promise<{
    success: boolean;
    data?: UserProfile;
    message?: string;
  }> => {
    try {
      logger.log("=== 사용자 프로필 저장 시작 ===");
      logger.log("입력 파라미터:", { userId, profile });

      // 세션 확인 (RPC를 사용하더라도 세션이 있어야 함)
      const auth = await ensureAuthenticated();
      if (!auth) {
        return {
          success: false,
          message: "사용자 인증이 필요합니다. 다시 로그인해주세요.",
        };
      }

      // userId가 세션의 사용자 ID와 일치하는지 확인
      if (userId !== auth.userId) {
        return {
          success: false,
          message: "권한이 없습니다.",
        };
      }

      // 세션 명시적으로 확인 (RLS 정책이 auth.uid()를 사용하므로 필수)
      const {
        data: { user: currentUser },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !currentUser) {
        logger.error("세션 확인 실패:", userError);
        return {
          success: false,
          message: "세션이 만료되었습니다. 다시 로그인해주세요.",
        };
      }

      if (currentUser.id !== userId) {
        logger.error("세션 사용자 ID와 요청 사용자 ID가 일치하지 않습니다.");
        return {
          success: false,
          message: "권한이 없습니다.",
        };
      }

      // 기존 프로필 조회 (name 필드가 필수이므로)
      const existingProfile = await supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(); // single() 대신 maybeSingle() 사용

      // 업데이트할 데이터 준비
      const updateData: any = {
        updated_at: new Date().toISOString(),
      };

      // name이 제공되지 않았고 기존 프로필이 있으면 기존 name 유지
      if (profile.name !== undefined) {
        updateData.name = profile.name;
      } else if (existingProfile.data?.name) {
        updateData.name = existingProfile.data.name;
      }

      if (profile.email !== undefined) updateData.email = profile.email;
      if (profile.avatar_url !== undefined)
        updateData.avatar_url = profile.avatar_url;
      if (profile.push_notifications !== undefined)
        updateData.push_notifications = profile.push_notifications;
      if (profile.email_notifications !== undefined)
        updateData.email_notifications = profile.email_notifications;
      if (profile.practice_reminders !== undefined)
        updateData.practice_reminders = profile.practice_reminders;
      if (profile.theme !== undefined) updateData.theme = profile.theme;
      if (profile.language !== undefined)
        updateData.language = profile.language;

      let result;

      // 기존 프로필이 있으면 update, 없으면 insert
      if (existingProfile.data) {
        logger.log("기존 프로필 업데이트 시작...");
        result = await supabase
          .from("user_profiles")
          .update(updateData)
          .eq("user_id", userId)
          .select()
          .single();
      } else {
        logger.log("새 프로필 생성 시작...");
        // 새 프로필 생성 시 필수 필드 포함
        const insertData = {
          user_id: userId,
          name: profile.name || "사용자", // name이 필수이므로 기본값 제공
          ...updateData,
        };
        result = await supabase
          .from("user_profiles")
          .insert(insertData)
          .select()
          .single();
      }

      if (result.error) {
        logger.error("프로필 저장 실패:", result.error);

        // UNIQUE 제약조건 위반 에러 체크
        if (
          result.error.code === "23505" || // PostgreSQL unique violation
          result.error.message?.toLowerCase().includes("unique") ||
          result.error.message?.toLowerCase().includes("duplicate")
        ) {
          return {
            success: false,
            message: "이미 사용 중인 닉네임입니다. 다른 닉네임을 입력해주세요.",
          };
        }

        return {
          success: false,
          message: `프로필 저장 실패: ${result.error.message}`,
        };
      }

      logger.log("프로필 저장 성공:", result.data);
      return {
        success: true,
        data: result.data,
      };
    } catch (error) {
      logger.error("사용자 프로필 저장 중 오류:", error);
      return {
        success: false,
        message: "사용자 프로필 저장 중 오류가 발생했습니다.",
      };
    }
  },

  // 사용자 프로필 업데이트 (기존 프로필이 있는 경우)
  updateUserProfile: async (
    userId: string,
    profile: UpdateUserProfileRequest
  ): Promise<{
    success: boolean;
    data?: UserProfile;
    message?: string;
  }> => {
    try {
      logger.log("사용자 프로필 업데이트 시작:", { userId, profile });

      // 업데이트할 데이터 준비
      const updateData: any = {};
      if (profile.name !== undefined) updateData.name = profile.name;
      if (profile.email !== undefined) updateData.email = profile.email;
      if (profile.avatar_url !== undefined)
        updateData.avatar_url = profile.avatar_url;
      if ((profile as any).bio !== undefined)
        updateData.bio = (profile as any).bio;
      if (profile.push_notifications !== undefined)
        updateData.push_notifications = profile.push_notifications;
      if (profile.email_notifications !== undefined)
        updateData.email_notifications = profile.email_notifications;
      if (profile.practice_reminders !== undefined)
        updateData.practice_reminders = profile.practice_reminders;
      if (profile.theme !== undefined) updateData.theme = profile.theme;
      if (profile.language !== undefined)
        updateData.language = profile.language;

      const { data, error } = await supabase
        .from("user_profiles")
        .update(updateData)
        .eq("user_id", userId)
        .select()
        .single();

      if (error) {
        return {
          success: false,
          message: error.message,
        };
      }

      logger.log("사용자 프로필 업데이트 성공:", data);
      return {
        success: true,
        data: data,
      };
    } catch (error) {
      logger.error("사용자 프로필 업데이트 중 오류:", error);
      return {
        success: false,
        message: "사용자 프로필 업데이트 중 오류가 발생했습니다.",
      };
    }
  },

  // 계정 삭제
  deleteAccount: async (): Promise<{
    success: boolean;
    message?: string;
    code?: string;
  }> => {
    try {
      // 서버에서 본인 데이터 + auth 계정을 트랜잭션으로 완전 삭제
      const { error } = await supabase.rpc("delete_my_account");
      if (error) {
        if (error.message?.includes("STUDIO_EXISTS")) {
          return {
            success: false,
            code: "STUDIO_EXISTS",
            message:
              "운영 중인 요가원을 먼저 삭제하거나 다른 원장에게 넘긴 뒤 탈퇴할 수 있어요.",
          };
        }
        logger.error("계정 삭제 실패:", error);
        return {
          success: false,
          message: "계정을 삭제하는 중 오류가 발생했습니다.",
        };
      }

      // 계정이 삭제됐으므로 로컬 세션 정리
      await supabase.auth.signOut().catch(() => undefined);
      return { success: true };
    } catch (error) {
      logger.error("계정 삭제 중 오류:", error);
      return {
        success: false,
        message: "계정 삭제 중 오류가 발생했습니다.",
      };
    }
  },
};
