export type RootStackParamList = {
  AppContainer: undefined;
  Auth: undefined;
  Verify: {
    email?: string;
    phone?: string;
    toastMessage?: string;
    toastType?: "success" | "error" | "info" | "warning";
  };
  Onboarding: undefined;
  AuthMatch: { inviteCode?: string; title?: string } | undefined;
  ScanInvite: undefined;
  TabNavigator: undefined;
  TeacherStudioInvite: undefined;
  TeacherInviteUsers: undefined;
  TeacherMemberDetail: { studentProfileId: string };
  TeacherMemberStatusHistory: { studentProfileId: string };
  TeacherMemberEdit: { studentProfileId: string };
  TeacherRoutineList: undefined;
  TeacherRoutineCreate:
    | { routineId?: string; origin?: "student" | "teacher" }
    | undefined;
  TeacherRoutineDetail: { routineId: string };
  TeacherStudioHome: undefined;
  TeacherStudioList: undefined;
  TeacherStudioForm: { studioId?: string } | undefined;
  YogaTalkThreadList: undefined;
  YogaTalkThread: { threadId: string; peerName?: string; peerRole?: string };
  // asTeacher 는 화면이 뜰 때 잠깐 쓰는 값이다. 실제 자격은 대화방 화면이 서버에 물어 정한다.
  ChatRoom: { roomId: string; title?: string; asTeacher?: boolean };
  ChatRoomEdit: { roomId: string };
  ChatGroupCreate: { studioId: string };
  KbReview: undefined;
  YogaAiAssistant: { initialQuestion?: string } | undefined;
  StudentRoutineList: undefined;
  StudentRoutineDetail: { routineId: string };
  Asanas: undefined;
  // cardAsana: 아사나 상세의 "오늘의 카드로 쓰기"에서 넘어올 때 미리 골라 둔 카드
  NewRecord: { cardAsana?: { id: string; sanskrit_name_kr: string; sanskrit_name_en?: string; image_number?: string | null; category_name_en?: string | null } } | undefined;
  RecordDetail: { record: any };
  EditRecord: { record: any };
  Settings: undefined;
  Notifications: undefined;
  ProfileInfo: undefined;
  EditNickname: undefined;
  AsanaDetail: { id: string };
  PrivacyPolicy: undefined;
  TermsOfService: undefined;
  CreateSupportRequest: undefined;
};
