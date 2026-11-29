import { useEffect } from "react";
import { useRoleStore } from "../stores/roleStore";
import { useAuth } from "./useAuth";

export function useRoles() {
  const { user } = useAuth();
  const {
    roles,
    loading,
    loaded,
    error,
    loadRoles,
    addRole,
    removeRole,
    reset,
  } = useRoleStore();

  useEffect(() => {
    if (user?.id) {
      loadRoles(user.id);
    } else {
      reset();
    }
  }, [user?.id]);

  // 모드 전환 없음 — 계정이 가진 역할 기준. 선생님 계정은 "내 요가원" 메뉴가 추가로 보인다.
  const isTeacher = roles.includes("teacher");
  // loaded 가 true 일 때만 의미 있음 — 초기 mount 시 false → AppContainer 가 대기
  const needsRoleSelection = loaded && !!user?.id && roles.length === 0;

  return {
    roles,
    isTeacher,
    needsRoleSelection,
    loading,
    loaded,
    error,
    addRole: (role: "teacher" | "student") =>
      user?.id ? addRole(user.id, role) : Promise.resolve(false),
    removeRole: (role: "teacher" | "student") =>
      user?.id ? removeRole(user.id, role) : Promise.resolve(false),
    reloadRoles: () => (user?.id ? loadRoles(user.id) : Promise.resolve()),
  };
}
