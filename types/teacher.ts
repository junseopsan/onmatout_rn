import type { Tables, TablesInsert, TablesUpdate } from "./database.types";

export type Class = Tables<"classes">;
export type ClassInsert = TablesInsert<"classes">;
export type ClassUpdate = TablesUpdate<"classes">;

export type ClassSchedule = Tables<"class_schedules">;
export type ClassScheduleInsert = TablesInsert<"class_schedules">;

export type ClassStudent = Tables<"class_students">;

export type StudentProfile = Tables<"student_profiles">;
export type StudentProfileInsert = TablesInsert<"student_profiles">;
export type StudentProfileUpdate = TablesUpdate<"student_profiles">;

// 발급된 수련권에 원본 수련권 상품 참조/이름 스냅샷 추가 (생성 타입에 아직 없어 확장)
export type Membership = Tables<"memberships"> & {
  plan_id?: string | null;
  plan_name?: string | null;
};
export type MembershipInsert = TablesInsert<"memberships"> & {
  plan_id?: string | null;
  plan_name?: string | null;
};

export type Attendance = Tables<"attendance">;

export type Routine = Tables<"routines">;
export type RoutineInsert = TablesInsert<"routines">;
export type RoutineItem = Tables<"routine_items">;
export type RoutineShare = Tables<"routine_shares">;
