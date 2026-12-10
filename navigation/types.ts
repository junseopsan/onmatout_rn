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
  YogaAiAssistant: { initialQuestion?: string; threadId?: string } | undefined;
  WorryWrite: { postId?: string } | undefined;
  WorryPost: { postId: string };
  // 수련자 둘러보기, 다른 수련자의 프로필, 수련자끼리의 1:1 대화
  PractitionerList: undefined;
  PractitionerProfile: { userId: string };
  DmThread: { threadId: string; peerId?: string; peerName?: string };
  StudentRoutineList: undefined;
  StudentRoutineDetail: { routineId: string };
  Asanas: undefined;
  // mode: "card" 는 오늘의 카드(하루 한 장, 그 아사나에 대한 생각), "record" 는 오늘의 기록(여러 아사나, 날짜 자유)
  // editRecord: 이미 쓴 카드 글을 고칠 때 (카드 모드에서만). 글과 사진만 고친다.
  NewRecord: { mode?: "card" | "record"; editRecord?: any } | undefined;
  RecordDetail: { record: any };
  EditRecord: { record: any };
  Settings: undefined;
  Notifications: undefined;
  ProfileInfo: undefined;
  EditNickname: undefined;
  // fromCard: 수련 탭의 모은 카드에서 들어옴 (머리줄에 이름, 내가 쓴 글을 위로)
  AsanaDetail: { id: string; fromCard?: boolean };
  PrivacyPolicy: undefined;
  TermsOfService: undefined;
  CreateSupportRequest: undefined;
};
