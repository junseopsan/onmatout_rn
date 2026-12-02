import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import React from "react";
import { Platform, StyleSheet, View } from "react-native";
import { AlertDialog } from "../components/ui/AlertDialog";
import { COLORS } from "../constants/Colors";
import { useAuth } from "../hooks/useAuth";
import { useAllRecords } from "../hooks/useDashboard";
import { useAuthStore } from "../stores/authStore";
import { OnmatoutTabBar } from "../components/navigation/OnmatoutTabBar";
import { setTabBarCollapsed } from "../lib/tabBarCollapse";

// Screens
import AsanasScreen from "../app/(tabs)/asanas";
import ProfileScreen from "../app/(tabs)/profile";
import StudentRoutineListScreen from "../app/student/routine-list";
import YogaTalkThreadListScreen from "../app/yoga-talk/thread-list";
import { YogaTalkTabIcon } from "../components/YogaTalkTabIcon";

const Tab = createBottomTabNavigator();

export default function TabNavigator() {
  const { isAuthenticated } = useAuth();
  const { user } = useAuthStore();
  const navigation = useNavigation();

  // 프로필 탭 진입 전에 전체 기록을 미리 불러와 첫 로딩 체감 속도 향상
  useAllRecords(user?.id);

  // 비수련생 사용자가 로그인이 필요한 탭을 클릭했을 때
  const handleTabPress = (routeName: string) => {
    if (routeName === "Asanas") return true;
    if (!isAuthenticated || !user) {
      AlertDialog.login(
        () => navigation.navigate("Auth" as never),
        () => {},
      );
      return false;
    }
    return true;
  };

  return (
    <Tab.Navigator
        id={undefined}
        initialRouteName="Asanas"
        screenOptions={({ route }: any) => ({
          tabBarIcon: ({ focused, color, size }: any) => {
            let iconName: keyof typeof Ionicons.glyphMap;

            if (route.name === "Asanas") {
              iconName = focused ? "fitness" : "fitness-outline";
            } else if (route.name === "Routines") {
              iconName = focused ? "list" : "list-outline";
            } else if (route.name === "Profile") {
              iconName = focused ? "moon" : "moon-outline";
            } else {
              iconName = "help-outline";
            }

            return <Ionicons name={iconName} size={size} color={color} />;
          },
          tabBarActiveTintColor: COLORS.primary,
          tabBarInactiveTintColor: COLORS.textSecondary,
          // 지연 마운트되는 탭 화면의 기본 배경이 비치지 않게
          sceneStyle: { backgroundColor: COLORS.background },
          headerShown: false,
        })}
        // 탭바 겉모습(떠 있는 유리 상자, 미끄러지는 칩)은 OnmatoutTabBar 가 그린다 (hilly_rn 과 같음)
        tabBar={(props) => <OnmatoutTabBar {...props} />}
        screenListeners={
          {
            tabPress: (e) => {
              const routeName = e.target?.split("-")[0];
              if (routeName && !handleTabPress(routeName)) {
                e.preventDefault();
                return;
              }
              // 접힌 채로 탭을 옮기면 다른 탭에서도 접혀 있다. 탭을 바꾸면 펼친다
              setTabBarCollapsed(false);
            },
          } as any
        }
      >
        <Tab.Screen
          name="Asanas"
          component={AsanasScreen}
          options={{ tabBarLabel: "아사나" }}
        />
        <Tab.Screen
          name="YogaTalk"
          component={YogaTalkThreadListScreen}
          options={{
            tabBarLabel: "요가톡",
            tabBarIcon: ({ focused, color, size }: any) => (
              <YogaTalkTabIcon focused={focused} color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="Routines"
          component={StudentRoutineListScreen}
          options={{ tabBarLabel: "시퀀스" }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileScreen}
          options={{ tabBarLabel: "수련" }}
        />
    </Tab.Navigator>
  );
}

const tabBarIconStyles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "transparent",
    marginTop: 4,
  },
  dotActive: { backgroundColor: COLORS.primary },
});
