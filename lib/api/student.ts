import { supabase } from "../supabase";
import type {
  Membership,
  StudentProfile,
} from "../../types/teacher";

export type StudentTeacherLink = {
  studentProfile: StudentProfile;
  teacherName: string | null;
  activeMembership: Membership | null;
};

export type StudioJoinResult = {
  studioId: string;
  studioName: string;
  studentProfileId: string;
  matched: boolean; // 미가입 명단과 전화 매칭으로 연결됨
  already: boolean; // 이미 이 요가원 멤버였음
  created: boolean; // 신규 수련생으로 생성됨
};

// 요가원 단위 초대코드(OMS-) 형식 확인. 초대는 QR/링크로만 들어오며 코드는 항상 OMS- 다.
export function isStudioInviteCode(code: string): boolean {
  return /^OMS-/i.test(code.trim());
}

export const studentApi = {

  // 요가원 단위 초대코드(OMS-)로 가입: 서버에서 내보낸 회원 복원 또는 신규 수련생 생성
  async joinStudioByCode(
    code: string,
    userId: string,
    phone: string | null,
  ): Promise<StudioJoinResult> {
    const variants = phone ? phonePatterns(phone) : [];
    const { data, error } = await supabase.rpc("join_studio_by_code", {
      p_code: code.trim(),
      p_user_id: userId,
      p_phone_variants: variants,
    });
    if (error) throw error;
    const r = data as Record<string, unknown>;
    return {
      studioId: String(r.studio_id),
      studioName: String(r.studio_name ?? ""),
      studentProfileId: String(r.student_profile_id),
      matched: !!r.matched,
      already: !!r.already,
      created: !!r.created,
    };
  },
};

function formatHyphen(digits: string): string {
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return digits;
}

// 다양한 phone 표기 변형 생성 — 010 / 8210 / 하이픈 / + prefix
function phonePatterns(input: string): string[] {
  const raw = input.replace(/[^0-9]/g, "");
  if (!raw) return [];

  // 핵심 형태 (Korean): 010xxxxxxxx (11자리) 또는 82와 시작 (821xxxxxxxx 또는 82010xxxxxxxx)
  let local: string; // 010xxxxxxxx
  if (raw.startsWith("82")) {
    const rest = raw.slice(2);
    local = rest.startsWith("0") ? rest : "0" + rest;
  } else if (raw.startsWith("0")) {
    local = raw;
  } else {
    local = "0" + raw;
  }

  const country = "82" + local.slice(1); // 821xxxxxxxx
  const countryNoZero = "82" + local.slice(1); // 동일

  const variants = new Set<string>([
    local,
    raw,
    country,
    countryNoZero,
    "+" + country,
    formatHyphen(local),
  ]);

  // 흔한 변형: 공백
  variants.add(local.replace(/^(\d{3})(\d{4})(\d{4})$/, "$1 $2 $3"));

  return Array.from(variants).filter((v) => v.length >= 9);
}
