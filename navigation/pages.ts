import React from "react";
import { COLORS } from "../constants/Colors";
import { RootStackParamList } from "./types";

// Screens
import AsanasScreen from "../app/(tabs)/asanas";
import AsanaDetailScreen from "../app/asanas/[id]";
import AuthScreen from "../app/auth/index";
import AuthMatchScreen from "../app/auth/match";
import ScanInviteScreen from "../app/auth/scan-invite";
import StudentRoutineDetailScreen from "../app/student/routine-detail";
import StudentRoutineListScreen from "../app/student/routine-list";
import TeacherMemberEditScreen from "../app/teacher/member-edit";
import TeacherRoutineCreateScreen from "../app/teacher/routine-create";
import TeacherRoutineDetailScreen from "../app/teacher/routine-detail";
import TeacherRoutineListScreen from "../app/teacher/routine-list";
import TeacherStudioFormScreen from "../app/teacher/studio-form";
import TeacherStudioHomeScreen from "../app/teacher/studio-home";
import TeacherStudioListScreen from "../app/teacher/studio-list";
import YogaAiAssistantScreen from "../app/yoga-talk/ai-assistant";
import DmThreadScreen from "../app/dm/thread";
import PractitionerListScreen from "../app/practitioner/list";
import PractitionerProfileScreen from "../app/practitioner/profile";
import WorryPostScreen from "../app/worry/post";
import WorryWriteScreen from "../app/worry/write";
import YogaTalkThreadListScreen from "../app/yoga-talk/thread-list";
import YogaTalkThreadScreen from "../app/yoga-talk/thread";
import ChatRoomScreen from "../app/yoga-talk/chat-room";
import ChatGroupCreateScreen from "../app/yoga-talk/chat-group-create";
import ChatRoomEditScreen from "../app/yoga-talk/chat-room-edit";
import KbReviewScreen from "../app/admin/kb-review";
import VerifyScreen from "../app/auth/verify";
import EditNicknameScreen from "../app/profile/edit-nickname";
import PrivacyPolicyScreen from "../app/profile/privacy-policy";
import ProfileInfoScreen from "../app/profile/profile-info";
import TermsOfServiceScreen from "../app/profile/terms-of-service";
import RecordDetailScreen from "../app/record/detail";
import EditRecordScreen from "../app/record/edit";
import NewRecordScreen from "../app/record/new";
import OnboardingScreen from "../app/onboarding";
import TeacherMemberStatusHistoryScreen from "../app/teacher/member-status-history";
import TeacherStudioInviteScreen from "../app/teacher/studio-invite";
import TeacherInviteUsersScreen from "../app/teacher/invite-users";
import TeacherMemberDetailScreen from "../app/teacher/member-detail";
import AppContainer from "../app/screens/AppContainer";
import SettingsScreen from "../app/settings";
import NotificationsScreen from "../app/notifications";
import CreateSupportRequestScreen from "../app/support/create-request";

export interface PageConfig {
  name: keyof RootStackParamList;
  component: React.ComponentType<any>;
  options?: {
    headerShown?: boolean;
    headerBackTitle?: string;
    headerTitleAlign?: "left" | "center";
    gestureEnabled?: boolean;
    headerBackButtonDisplayMode?: "default" | "minimal" | "generic";
    title?: string;
    headerStyle?: object;
    headerTintColor?: string;
    headerTitleStyle?: object;
  };
}

export const pageList: PageConfig[] = [
  {
    name: "AppContainer",
    component: AppContainer,
    options: {
      headerShown: false,
    },
  },
  {
    name: "Auth",
    component: AuthScreen,
    options: {
      headerShown: false,
    },
  },
  {
    name: "Verify",
    component: VerifyScreen,
    options: {
      headerShown: false,
    },
  },
  {
    name: "Asanas",
    component: AsanasScreen,
    options: {
      headerShown: false,
    },
  },
  {
    name: "NewRecord",
    component: NewRecordScreen,
    options: {
      headerShown: false,
    },
  },
  {
    name: "RecordDetail",
    component: RecordDetailScreen,
    options: {
      headerShown: false, // 커스텀 헤더 사용
    },
  },
  {
    name: "EditRecord",
    component: EditRecordScreen,
    options: {
      headerShown: false, // 커스텀 헤더 사용
    },
  },
  {
    name: "AsanaDetail",
    component: AsanaDetailScreen,
    options: {
      headerShown: false,
      gestureEnabled: true,
    },
  },
  {
    name: "PrivacyPolicy",
    component: PrivacyPolicyScreen,
    options: {
      headerShown: true,
      headerBackTitle: "",
      headerTitleAlign: "center",
      gestureEnabled: true,
      headerBackButtonDisplayMode: "minimal",
      title: "개인정보 처리방침",
      headerStyle: {
        backgroundColor: COLORS.background,
      },
      headerTintColor: COLORS.text,
      headerTitleStyle: {
        color: COLORS.text,
        fontSize: 18,
        fontWeight: "600",
      },
    },
  },
  {
    name: "TermsOfService",
    component: TermsOfServiceScreen,
    options: {
      headerShown: true,
      headerBackTitle: "",
      headerTitleAlign: "center",
      gestureEnabled: true,
      headerBackButtonDisplayMode: "minimal",
      title: "이용약관",
      headerStyle: {
        backgroundColor: COLORS.background,
      },
      headerTintColor: COLORS.text,
      headerTitleStyle: {
        color: COLORS.text,
        fontSize: 18,
        fontWeight: "600",
      },
    },
  },
  {
    name: "Settings",
    component: SettingsScreen,
    options: {
      headerShown: false, // 커스텀 헤더 사용
    },
  },
  {
    name: "Notifications",
    component: NotificationsScreen,
    options: {
      headerShown: false,
    },
  },
  {
    name: "EditNickname",
    component: EditNicknameScreen,
    options: {
      headerShown: false, // 커스텀 헤더 사용
    },
  },
  {
    name: "ProfileInfo",
    component: ProfileInfoScreen,
    options: {
      headerShown: false, // 커스텀 헤더 사용
    },
  },
  {
    name: "CreateSupportRequest",
    component: CreateSupportRequestScreen,
    options: {
      headerShown: false, // 커스텀 헤더 사용
    },
  },
  {
    name: "Onboarding",
    component: OnboardingScreen,
    options: { headerShown: false, gestureEnabled: false },
  },
  {
    name: "TeacherStudioInvite",
    component: TeacherStudioInviteScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherInviteUsers",
    component: TeacherInviteUsersScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherMemberDetail",
    component: TeacherMemberDetailScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherMemberStatusHistory",
    component: TeacherMemberStatusHistoryScreen,
    options: { headerShown: false },
  },
  {
    name: "AuthMatch",
    component: AuthMatchScreen,
    options: { headerShown: false },
  },
  {
    name: "ScanInvite",
    component: ScanInviteScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherRoutineList",
    component: TeacherRoutineListScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherRoutineCreate",
    component: TeacherRoutineCreateScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherRoutineDetail",
    component: TeacherRoutineDetailScreen,
    options: { headerShown: false },
  },
  {
    name: "StudentRoutineList",
    component: StudentRoutineListScreen,
    options: { headerShown: false },
  },
  {
    name: "StudentRoutineDetail",
    component: StudentRoutineDetailScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherStudioHome",
    component: TeacherStudioHomeScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherStudioList",
    component: TeacherStudioListScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherStudioForm",
    component: TeacherStudioFormScreen,
    options: { headerShown: false },
  },
  {
    name: "YogaTalkThreadList",
    component: YogaTalkThreadListScreen,
    options: { headerShown: false },
  },
  {
    name: "ChatRoom",
    component: ChatRoomScreen,
    options: { headerShown: false },
  },
  {
    name: "ChatGroupCreate",
    component: ChatGroupCreateScreen,
    options: { headerShown: false },
  },
  {
    name: "ChatRoomEdit",
    component: ChatRoomEditScreen,
    options: { headerShown: false },
  },
  {
    name: "KbReview",
    component: KbReviewScreen,
    options: { headerShown: false },
  },
  {
    name: "YogaTalkThread",
    component: YogaTalkThreadScreen,
    options: { headerShown: false },
  },
  {
    name: "YogaAiAssistant",
    component: YogaAiAssistantScreen,
    options: { headerShown: false },
  },
  {
    name: "WorryPost",
    component: WorryPostScreen,
    options: { headerShown: false },
  },
  {
    name: "PractitionerList",
    component: PractitionerListScreen,
    options: { headerShown: false },
  },
  {
    name: "PractitionerProfile",
    component: PractitionerProfileScreen,
    options: { headerShown: false },
  },
  {
    name: "DmThread",
    component: DmThreadScreen,
    options: { headerShown: false },
  },
  {
    name: "WorryWrite",
    component: WorryWriteScreen,
    options: { headerShown: false },
  },
  {
    name: "TeacherMemberEdit",
    component: TeacherMemberEditScreen,
    options: { headerShown: false },
  },
];
