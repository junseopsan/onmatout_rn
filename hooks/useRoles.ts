import { useEffect } from "react";
import { useRoleStore } from "../stores/roleStore";
import { useAuth } from "./useAuth";

export function useRoles() {
  const { user } = useAuth();
  const {
    roles,
    loading,
    loaded,
    loadedFor,
    error,
    loadRoles,
    addRole,
    removeRole,
    reset,
  } = useRoleStore();

  // 여러 화면이 이 훅을 써도 조회는 한 번만 나간다 (스토어가 중복을 막는다).
  // 이전 조회가 실패했으면 다음에 이 훅을 쓰는 화면이 뜰 때 다시 시도한다.
  useEffect(() => {
    if (user?.id) {
      loadRoles(user.id);
    } else if (loadedFor) {
      reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // 다른 계정의 역할이 남아 있는 순간에는 아직 불러오지 않은 것으로 본다
  const ready = loaded && loadedFor === user?.id;
  // 모드 전환 없음 — 계정이 가진 역할 기준. 선생님 계정은 "내 요가원" 메뉴가 추가로 보인다.
  const isTeacher = ready && roles.includes("teacher");
  // 조회에 성공했는데 역할이 하나도 없을 때만 true (조회 실패는 해당하지 않는다)
  const needsRoleSelection = ready && !error && roles.length === 0;

  return {
    roles: ready ? roles : [],
    isTeacher,
    needsRoleSelection,
    loading,
    loaded: ready,
    error,
    addRole: (role: "teacher" | "student") =>
      user?.id ? addRole(user.id, role) : Promise.resolve(false),
    removeRole: (role: "teacher" | "student") =>
      user?.id ? removeRole(user.id, role) : Promise.resolve(false),
    reloadRoles: () => (user?.id ? loadRoles(user.id, true) : Promise.resolve()),
  };
}
