import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Reanimated from "react-native-reanimated";
import { TAB_BAR_HEIGHT } from "../../components/navigation/OnmatoutTabBar";
import { CollapsingTop } from "../../components/ui/CollapsingTop";
import { useCollapsingTop } from "../../hooks/useCollapsingTop";
import { Avatar } from "../../components/ui/Avatar";
import { EmptyState } from "../../components/ui/EmptyState";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FilterChip } from "../../components/ui/FilterChip";
import { RenameDialog } from "../../components/ui/RenameDialog";
import { SearchBar } from "../../components/ui/SearchBar";
import { Sheet } from "../../components/ui/Sheet";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { FONT, TEXT } from "../../constants/Typography";
import { useAuth } from "../../hooks/useAuth";
import { usePivotStudios } from "../../hooks/usePivotStudios";
import { useRoles } from "../../hooks/useRoles";
import { useStudentStudios } from "../../hooks/useStudentStudios";
import { chatApi, type ChatRoom } from "../../lib/api/chat";
import {
  chatFoldersApi,
  itemKey,
  type ChatFolder,
  type FolderItem,
  type FolderItemType,
} from "../../lib/api/chatFolders";
import { yogaTalkApi, type ThreadSummary } from "../../lib/api/yogaTalk";
import { supabase } from "../../lib/supabase";
import { RootStackParamList } from "../../navigation/types";
import { timeAgo } from "../../lib/utils/date";
import { LoadingDots } from "../../components/ui/LoadingDots";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { WorryBoard } from "../../components/worry/WorryBoard";
import { yogaAIApi } from "../../lib/api/yogaAI";
import { OmIcon } from "../../components/ui/OmIcon";
import { setTabBarCollapsed } from "../../lib/tabBarCollapse";

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Filter =
  | { kind: "all" }
  | { kind: "unread" }
  | { kind: "folder"; id: string };
type AddTarget = { type: FolderItemType; id: string; name: string };

// 1:1 대화의 읽음 상태 — 필터/뱃지 공통 사용
function threadIsUnread(t: ThreadSummary, _isTeacher: boolean): boolean {
  // 페어(기본+토픽) 롤업 결과를 그대로 사용
  return !!t.unread;
}

export default function YogaTalkThreadListScreen() {
  const collapsing = useCollapsingTop(true);
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const { isTeacher, loaded: rolesLoaded } = useRoles();
  const { activeStudio, studios: myStudios, loaded: pivotLoaded } = usePivotStudios();
  const { memberships, loaded: studiosLoaded } = useStudentStudios();
  // 역할과 요가원 정보가 다 정해진 뒤에만 목록을 읽는다.
  // 그 전에 읽으면 "수련생 기준 목록 → 선생님 기준 목록"으로 한 번 바뀌면서 화면이 깜빡인다.
  const contextReady = rolesLoaded && studiosLoaded && (!isTeacher || pivotLoaded);
  // 고민 상담소 탭: 함께 나누기(익명 게시판) / AI 상담 / 요가톡(선생님과 수련생의 대화).
  // 고르기 전에는 선생님이면 요가톡, 아니면 함께 나누기를 먼저 연다.
  const [picked, setPicked] = useState<"share" | "talk" | null>(null);
  // 칸마다 윗부분 높이가 다르다(대화 칸만 필터 줄이 있음). 칸을 바꿀 때 내용이 한 박자 늦게 밀리지 않게 따로 재 둔다.
  const insets = useSafeAreaInsets();
  const [segH, setSegH] = useState(56);
  const [filterH, setFilterH] = useState(48);
  const baseTopH = insets.top + segH;
  const talkTopH = baseTopH + filterH;
  // 한 번 연 칸은 그대로 두고 가리기만 한다 (다시 열 때 깜빡임, 로딩 표시 없음)
  const [opened, setOpened] = useState<Set<string>>(new Set());
  // 대화 목록 맨 위에 고정되는 AI 상담 줄: 마지막으로 나눈 질문
  const [aiLast, setAiLast] = useState<{ question: string; created_at: string } | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      yogaAIApi.lastQuestion(user.id).then(setAiLast).catch(() => {});
    }, [user?.id]),
  );
  const section = picked ?? (isTeacher ? "talk" : "share");

  const headerActions = (
    <View style={styles.headerActions}>
      {isTeacher && activeStudio ? (
        <TouchableOpacity
          onPress={() =>
            navigation.navigate("ChatGroupCreate", {
              studioId: activeStudio.id,
            })
          }
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.newBtn}
          accessibilityLabel="그룹 채팅 만들기"
        >
          <Ionicons name="chatbubbles-outline" size={22} color={COLORS.text} />
        </TouchableOpacity>
      ) : null}
      <NewMessageBtn onPress={() => setNewOpen(true)} />
    </View>
  );

  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [roomCounts, setRoomCounts] = useState<Map<string, number>>(new Map());
  const [roomUnread, setRoomUnread] = useState<Set<string>>(new Set());
  const [roomDigest, setRoomDigest] = useState<
    Map<
      string,
      { body: string; created_at: string; sender_id: string; unread: boolean }
    >
  >(new Map());
  const [studioNames, setStudioNames] = useState<Map<string, string>>(
    new Map(),
  );
  const [loading, setLoading] = useState(true);
  // 첫 진입 시 threads+rooms 가 모두 로드되기 전까진 목록을 그리지 않아,
  // "threads 먼저 → rooms 와서 재정렬" 깜빡임을 막는다.
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [newOpen, setNewOpen] = useState(false);

  // 폴더 / 필터
  const [folders, setFolders] = useState<ChatFolder[]>([]);
  const [folderItems, setFolderItems] = useState<FolderItem[]>([]);
  const [filter, setFilter] = useState<Filter>({ kind: "all" });
  const [addTarget, setAddTarget] = useState<AddTarget | null>(null);
  // 폴더 관리 시트: manageOpen=열림, manageFolderId=상세(편집) 중인 폴더
  const [manageOpen, setManageOpen] = useState(false);
  const [manageFolderId, setManageFolderId] = useState<string | null>(null);
  const [folderDialog, setFolderDialog] = useState<{
    mode: "create" | "rename";
    id?: string;
    initial?: string;
  } | null>(null);

  const loadFolders = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [f, items] = await Promise.all([
        chatFoldersApi.listFolders(),
        chatFoldersApi.listItems(),
      ]);
      setFolders(f);
      setFolderItems(items);
    } catch (e) {
      console.warn("[YogaTalkList] folders failed", e);
    }
  }, [user?.id]);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      // 모드 전환 없음 — 선생님 계정은 "내가 선생님인 대화"와 "내가 수련생인 대화"를 함께 본다.
      if (!contextReady) return;
      const profileIds = memberships.map((m) => m.studentProfileId);
      const [asTeacher, asStudent] = await Promise.all([
        isTeacher ? yogaTalkApi.listAsTeacher(user.id) : Promise.resolve([]),
        profileIds.length > 0
          ? yogaTalkApi.listAsStudent(profileIds)
          : Promise.resolve([]),
      ]);
      const merged = Array.from(
        new Map([...asTeacher, ...asStudent].map((t) => [t.id, t])).values(),
      );
      merged.sort((a, b) =>
        (b.last_activity_at ?? "").localeCompare(a.last_activity_at ?? ""),
      );
      setThreads(merged);
    } catch (e) {
      console.warn("[YogaTalkList] failed", e);
    } finally {
      setLoading(false);
    }
  }, [user?.id, isTeacher, memberships, contextReady]);

  const activeStudioId = activeStudio?.id ?? null;
  const activeStudioName = activeStudio?.name ?? null;
  const activeStudioQna = activeStudio?.qna_enabled ?? false;

  const loadRooms = useCallback(async () => {
    if (!user?.id || !contextReady) return;
    // 선생님 계정: 활성 요가원 + 가입한 요가원들, 수련생: 가입한 요가원들
    const studioList: { id: string; name: string }[] = [
      ...(isTeacher && activeStudioId
        ? [{ id: activeStudioId, name: activeStudioName ?? "요가원" }]
        : []),
      ...memberships.map((m) => ({ id: m.studio.id, name: m.studio.name })),
    ];
    const uniq = Array.from(
      new Map(studioList.map((s) => [s.id, s] as const)).values(),
    );
    if (uniq.length === 0) {
      setRooms([]);
      return;
    }
    // 선생님 + Q&A 사용 시 요가원 전체방을 미리 생성
    if (isTeacher && activeStudioId && activeStudioQna) {
      await chatApi
        .getOrCreateStudioRoom(activeStudioId)
        .catch(() => undefined);
    }
    try {
      const results = await Promise.all(
        uniq.map((s) => chatApi.listRooms(s.id).catch(() => [] as ChatRoom[])),
      );
      const all = Array.from(
        new Map(results.flat().map((r) => [r.id, r])).values(),
      );
      // studio 방 먼저, 그다음 그룹방 — 최근 활동순
      all.sort((a, b) => {
        if (a.scope !== b.scope) return a.scope === "studio" ? -1 : 1;
        return (b.last_activity_at ?? "").localeCompare(
          a.last_activity_at ?? "",
        );
      });
      // 미리보기와 안읽음도 함께 받은 뒤 한 번에 반영한다.
      // 방의 정렬 시각이 미리보기(마지막 메시지 시각)에서 나오므로, 따로 늦게 반영하면 줄 순서가 한 번 바뀐다.
      let counts: Map<string, number> | null = null;
      let digest: Awaited<ReturnType<typeof chatApi.roomDigest>> | null = null;
      try {
        [counts, digest] = await Promise.all([
          chatApi.memberCounts(all.filter((r) => r.scope === "group").map((r) => r.id)),
          chatApi.roomDigest(
            all.map((r) => r.id),
            user.id,
          ),
        ]);
      } catch {
        // 부가 정보: 실패해도 목록은 보여 준다
      }
      setRooms(all);
      setStudioNames(new Map(uniq.map((s) => [s.id, s.name])));
      if (counts) setRoomCounts(counts);
      if (digest) {
        setRoomDigest(digest);
        setRoomUnread(
          new Set(
            Array.from(digest.entries())
              .filter(([, v]) => v.unread)
              .map(([k]) => k),
          ),
        );
      }
    } catch (e) {
      console.warn("[YogaTalkList] rooms failed", e);
    }
  }, [
    user?.id,
    isTeacher,
    activeStudioId,
    activeStudioName,
    activeStudioQna,
    memberships,
    contextReady,
  ]);

  // 활성 요가원이 바뀌면 이전 요가원의 방 목록(studio 스코프)을 즉시 비운다.
  // 요가톡 재진입 시 이전 요가원 목록이 잠깐 보이는 깜빡임 방지.
  // (요가원이 그대로면 실행 안 됨 → 정상 재포커스는 캐시 유지)
  const prevStudioId = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevStudioId.current;
    prevStudioId.current = activeStudioId;
    // 다른 요가원으로 실제로 바꿨을 때만 비운다
    if (!isTeacher || !prev || !activeStudioId || prev === activeStudioId) return;
    setRooms([]);
    setRoomCounts(new Map());
    setRoomUnread(new Set());
    setRoomDigest(new Map());
    setStudioNames(new Map());
  }, [activeStudioId, isTeacher]);

  // ---- 목록 캐시: 콜드 진입 시 마지막 목록을 즉시 보여주고 백그라운드로 갱신 ----
  const cacheKey =
    user?.id != null && contextReady
      ? `@onmatout/ytlist/${user.id}/${isTeacher ? "t" : "s"}/${
          activeStudioId ?? "none"
        }`
      : null;

  // 마운트/요가원 전환 시 캐시 하이드레이트 → 있으면 즉시 표시(로딩바 없이)
  useEffect(() => {
    if (!cacheKey) return;
    let active = true;
    AsyncStorage.getItem(cacheKey)
      .then((raw) => {
        if (!active || !raw) return;
        try {
          const c = JSON.parse(raw);
          if (Array.isArray(c.threads)) setThreads(c.threads);
          if (Array.isArray(c.rooms)) setRooms(c.rooms);
          if (Array.isArray(c.studioNames)) {
            setStudioNames(new Map(c.studioNames));
          }
          if (Array.isArray(c.roomDigest)) {
            const d = new Map(c.roomDigest as [string, { body: string; created_at: string; sender_id: string; unread: boolean }][]);
            setRoomDigest(d);
            setRoomUnread(new Set(Array.from(d.entries()).filter(([, v]) => v.unread).map(([k]) => k)));
          }
          setInitialLoaded(true);
        } catch {
          // 무시 — 신선 로드가 채움
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [cacheKey]);

  // 목록 변경 시 캐시 저장 (디바운스 — 전환 transient 덮어쓰기 방지)
  useEffect(() => {
    if (!cacheKey || !initialLoaded) return;
    const t = setTimeout(() => {
      AsyncStorage.setItem(
        cacheKey,
        JSON.stringify({
          threads,
          rooms,
          studioNames: Array.from(studioNames.entries()),
          roomDigest: Array.from(roomDigest.entries()),
        }),
      ).catch(() => undefined);
    }, 600);
    return () => clearTimeout(t);
  }, [cacheKey, initialLoaded, threads, rooms, studioNames, roomDigest]);

  useFocusEffect(
    useCallback(() => {
      // 재포커스 시 캐시된 목록 유지, 백그라운드로만 새로고침.
      // 첫 로드는 목록(대화+방)이 그려지는 즉시 노출 — 미리보기/안읽음/폴더는 백그라운드.
      let cancelled = false;
      Promise.all([load(), loadRooms()]).finally(() => {
        // 준비 전의 호출은 아무것도 읽지 않으므로 "다 읽음"으로 치지 않는다
        if (!cancelled && contextReady) setInitialLoaded(true);
      });
      loadFolders();
      return () => {
        cancelled = true;
      };
    }, [load, loadRooms, loadFolders, contextReady]),
  );

  // 실시간: 목록 화면에 있는 동안 새 메시지가 오면 즉시 목록 갱신
  // (load/loadRooms 는 매 렌더 새로 생성되므로 ref 로 최신 참조를 호출)
  const loadRef = useRef(load);
  loadRef.current = load;
  const loadRoomsRef = useRef(loadRooms);
  loadRoomsRef.current = loadRooms;
  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`yoga_talk_list:${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "yoga_talk_messages" },
        () => loadRef.current(),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        () => loadRoomsRef.current(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const openRoom = (r: ChatRoom) => {
    // 들어가는 즉시 읽음 처리 — 돌아왔을 때 안읽음에서 깜빡이지 않도록
    setRoomUnread((prev) => {
      if (!prev.has(r.id)) return prev;
      const next = new Set(prev);
      next.delete(r.id);
      return next;
    });
    const studioName = studioNames.get(r.studio_id) ?? "요가원";
    navigation.navigate("ChatRoom", {
      roomId: r.id,
      title: r.scope === "studio" ? studioName : r.title || "그룹 대화",
      // 내가 선생님으로 속한 요가원의 방이면 선생님 시점
      asTeacher: myStudios.some((st) => st.id === r.studio_id),
    });
  };

  const openThread = (t: ThreadSummary) => {
    // 읽음을 낙관적으로 갱신 → 돌아왔을 때 안읽음에서 깜빡임 방지.
    // 안읽음 점은 페어 롤업(unread) 기준이므로 함께 끈다.
    setThreads((prev) =>
      prev.map((x) =>
        x.id === t.id
          ? { ...x, my_read_at: new Date().toISOString(), unread: false }
          : x,
      ),
    );
    navigation.navigate("YogaTalkThread", {
      threadId: t.id,
      peerName: t.counterpart_name ?? undefined,
      // 이 대화에서 내가 수련생이면 상대는 선생님 → 칩 즉시 표시(깜빡임 방지).
      peerRole: t.teacher_id === user?.id ? undefined : "선생님",
    });
  };

  // 활성 폴더에 담긴 아이템 키 집합
  const folderKeySet = useMemo(() => {
    if (filter.kind !== "folder") return null;
    return new Set(
      folderItems
        .filter((i) => i.folder_id === filter.id)
        .map((i) => itemKey(i.item_type, i.item_id)),
    );
  }, [filter, folderItems]);

  const visibleRooms = useMemo(
    () =>
      rooms.filter((r) => {
        if (filter.kind === "unread") return roomUnread.has(r.id);
        if (filter.kind === "folder")
          return folderKeySet?.has(itemKey("room", r.id)) ?? false;
        return true;
      }),
    [rooms, filter, roomUnread, folderKeySet],
  );

  const visibleThreads = useMemo(
    () =>
      threads.filter((t) => {
        if (filter.kind === "unread") return threadIsUnread(t, isTeacher);
        if (filter.kind === "folder")
          return folderKeySet?.has(itemKey("thread", t.id)) ?? false;
        return true;
      }),
    [threads, filter, isTeacher, folderKeySet],
  );

  const totalUnread = useMemo(
    () =>
      threads.filter((t) => threadIsUnread(t, isTeacher)).length +
      roomUnread.size,
    [threads, isTeacher, roomUnread],
  );

  // 폴더별 안읽음 개수 (폴더 칩 뱃지용)
  const folderUnreadCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of folders) {
      const keys = new Set(
        folderItems
          .filter((i) => i.folder_id === f.id)
          .map((i) => itemKey(i.item_type, i.item_id)),
      );
      let n = 0;
      for (const r of rooms)
        if (roomUnread.has(r.id) && keys.has(itemKey("room", r.id))) n++;
      for (const t of threads)
        if (threadIsUnread(t, isTeacher) && keys.has(itemKey("thread", t.id)))
          n++;
      m.set(f.id, n);
    }
    return m;
  }, [folders, folderItems, rooms, threads, roomUnread, isTeacher]);

  // addTarget 이 담긴 폴더 id 집합
  const targetFolderIds = useMemo(() => {
    if (!addTarget) return new Set<string>();
    return new Set(
      folderItems
        .filter(
          (i) => i.item_type === addTarget.type && i.item_id === addTarget.id,
        )
        .map((i) => i.folder_id),
    );
  }, [addTarget, folderItems]);

  const setItemFolder = async (
    folderId: string,
    type: FolderItemType,
    id: string,
    on: boolean,
  ) => {
    try {
      if (on) await chatFoldersApi.addItem(folderId, type, id);
      else await chatFoldersApi.removeItem(folderId, type, id);
      await loadFolders();
    } catch (e: any) {
      Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
    }
  };

  const toggleItemInFolder = async (folderId: string, on: boolean) => {
    if (!addTarget) return;
    await setItemFolder(folderId, addTarget.type, addTarget.id, on);
  };

  // 폴더 편집 시트용: 전체 채팅 목록 + 현재 폴더에 담긴 키
  const allChats = useMemo(
    () => [
      ...rooms.map((r) => ({
        type: "room" as FolderItemType,
        id: r.id,
        name:
          r.scope === "studio"
            ? `${studioNames.get(r.studio_id) ?? "요가원"} 전체`
            : r.title || "그룹 대화",
        isRoom: true,
      })),
      ...threads.map((t) => ({
        type: "thread" as FolderItemType,
        id: t.id,
        name: t.counterpart_name ?? t.class_title ?? t.title ?? "대화",
        isRoom: false,
      })),
    ],
    [rooms, threads, studioNames],
  );

  const editFolderKeySet = useMemo(() => {
    if (!manageFolderId) return new Set<string>();
    return new Set(
      folderItems
        .filter((i) => i.folder_id === manageFolderId)
        .map((i) => itemKey(i.item_type, i.item_id)),
    );
  }, [manageFolderId, folderItems]);

  // 폴더별 담긴 채팅 수
  const folderCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of folderItems)
      m.set(i.folder_id, (m.get(i.folder_id) ?? 0) + 1);
    return m;
  }, [folderItems]);

  const manageFolder = folders.find((f) => f.id === manageFolderId) ?? null;

  const submitFolderDialog = async (value: string) => {
    const name = value.trim();
    if (!name) return;
    const dialog = folderDialog;
    setFolderDialog(null);
    try {
      if (dialog?.mode === "rename" && dialog.id) {
        await chatFoldersApi.renameFolder(dialog.id, name);
      } else {
        const created = await chatFoldersApi.createFolder(name);
        // 폴더 추가 시트에서 새 폴더를 만든 경우 바로 담기
        if (addTarget) {
          await chatFoldersApi.addItem(
            created.id,
            addTarget.type,
            addTarget.id,
          );
        }
      }
      await loadFolders();
    } catch (e: any) {
      Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
    }
  };

  const confirmDeleteFolder = (f: ChatFolder) => {
    Alert.alert("폴더 삭제", `'${f.name}' 폴더를 삭제할까요?`, [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          try {
            await chatFoldersApi.deleteFolder(f.id);
            if (filter.kind === "folder" && filter.id === f.id)
              setFilter({ kind: "all" });
            setManageFolderId(null);
            await loadFolders();
          } catch (e: any) {
            Alert.alert("실패", e?.message ?? "잠시 후 다시 시도해 주세요.");
          }
        },
      },
    ]);
  };

  const closeManage = () => {
    setManageOpen(false);
    setManageFolderId(null);
  };

  const filterBar = (
    <View
      style={styles.filterBar}
      onLayout={(e) => {
        const h = Math.round(e.nativeEvent.layout.height);
        if (h > 0) setFilterH((p) => (p === h ? p : h));
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterBarContent}
        style={styles.filterScroll}
      >
        <FilterChip
          label="전체"
          active={filter.kind === "all"}
          onPress={() => setFilter({ kind: "all" })}
        />
        <FilterChip
          label="안읽음"
          badge={totalUnread > 0 ? totalUnread : undefined}
          active={filter.kind === "unread"}
          onPress={() => setFilter({ kind: "unread" })}
        />
        <TouchableOpacity
          style={styles.folderBtn}
          onPress={() => setManageOpen(true)}
          accessibilityLabel="대화방 관리"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons
            name="folder-outline"
            size={20}
            color={COLORS.textSecondary}
          />
        </TouchableOpacity>
        {folders.map((f) => (
          <FilterChip
            key={f.id}
            label={f.name}
            badge={folderUnreadCounts.get(f.id) || undefined}
            active={filter.kind === "folder" && filter.id === f.id}
            onPress={() => setFilter({ kind: "folder", id: f.id })}
          />
        ))}
      </ScrollView>
      {headerActions}
    </View>
  );

  // 윗부분: 세 칸 고르기, 대화 칸에서는 그 아래 한 줄(필터 칩 + 오른쪽 아이콘). 로딩 화면도 같은 것을 쓴다.
  const topBar = (
    <>
      <View
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 0) setSegH((p) => (p === h ? p : h));
        }}
      >
        <SegmentedControl
          options={[
            { value: "share" as const, label: "함께 나누기" },
            { value: "talk" as const, label: "대화", badge: totalUnread },
          ]}
          value={section}
          onChange={(v) => {
            setOpened((prev) => (prev.has(section) ? prev : new Set(prev).add(section)));
            setPicked(v);
            setTabBarCollapsed(false);
          }}
          style={{ marginHorizontal: SPACING.lg, marginTop: SPACING.sm, marginBottom: SPACING.sm }}
        />
      </View>
      {section === "talk" ? filterBar : null}
    </>
  );

  // 그룹방 / 1:1 통합 — 최신 활동순 한 목록
  const visibleItems = useMemo(() => {
    const roomItems = visibleRooms.map((r) => ({
      kind: "room" as const,
      id: r.id,
      ts:
        roomDigest.get(r.id)?.created_at ??
        r.last_activity_at ??
        r.created_at ??
        "",
      room: r,
    }));
    const threadItems = visibleThreads.map((t) => ({
      kind: "thread" as const,
      id: t.id,
      ts: t.last_activity_at ?? t.created_at ?? "",
      thread: t,
    }));
    return [...roomItems, ...threadItems].sort((a, b) =>
      (b.ts ?? "").localeCompare(a.ts ?? ""),
    );
  }, [visibleRooms, visibleThreads, roomDigest]);

  const renderRoomRow = (r: ChatRoom) => {
    const unread = roomUnread.has(r.id);
    const studioName = studioNames.get(r.studio_id) ?? "요가원";
    const title =
      r.scope === "studio" ? studioName : r.title || "그룹 대화";
    const digest = roomDigest.get(r.id);
    // 그룹방도 1:1처럼 최신 메시지를 미리보기로 — 내가 보낸 건 "나:" prefix
    let sub: string;
    if (digest) {
      const mine = digest.sender_id === user?.id;
      sub = mine ? `나: ${digest.body}` : digest.body;
    } else if (r.scope === "studio") {
      sub = "요가원 전체 채널";
    } else {
      sub = `멤버 ${roomCounts.get(r.id) ?? 0}명`;
    }
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => openRoom(r)}
        onLongPress={() =>
          setAddTarget({
            type: "room",
            id: r.id,
            name:
              r.scope === "studio"
                ? `${studioName} 전체`
                : r.title || "그룹 대화",
          })
        }
        activeOpacity={0.7}
      >
        <View>
          {r.image_url ? (
            <Image source={{ uri: r.image_url }} style={styles.roomAvatar} />
          ) : (
            <View style={styles.roomAvatar}>
              <Ionicons name="chatbubbles" size={22} color={COLORS.accent} />
            </View>
          )}
        </View>
        <View style={styles.rowMain}>
          <Text
            style={[styles.rowName, unread && styles.rowNameUnread]}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text
            style={[styles.rowSub, unread && styles.rowSubUnread]}
            numberOfLines={1}
          >
            {sub}
          </Text>
        </View>
        <View style={styles.rowRight}>
          <Text style={styles.rowTime}>
            {timeAgo(digest?.created_at ?? r.last_activity_at ?? r.created_at)}
          </Text>
          {unread ? <View style={styles.unreadDot} /> : null}
        </View>
      </TouchableOpacity>
    );
  };

  const renderThreadRow = (t: ThreadSummary) => {
    const name = t.counterpart_name ?? t.class_title ?? t.title ?? "대화";
    const lastMsg = t.last_message;
    // 보낸 사람 판정은 이 대화에서의 내 역할 기준
    const iAmTeacherHere = t.teacher_id === user?.id;
    const fromMe = lastMsg
      ? iAmTeacherHere
        ? lastMsg.sender_type === "teacher"
        : lastMsg.sender_type === "student"
      : false;
    const lastTs = lastMsg?.created_at ?? null;
    const myRead = t.my_read_at;
    const cpRead = t.counterpart_read_at;

    let status: "none" | "sent" | "read" | "unread" = "none";
    if (lastMsg) {
      if (fromMe) {
        if (cpRead && lastTs && cpRead >= lastTs) status = "read";
        else status = "sent";
      } else {
        if (myRead && lastTs && myRead >= lastTs) status = "read";
        else status = "unread";
      }
    }
    // 안읽음 표시는 페어 롤업(t.unread) 기준 — 토픽 대화의 안읽음도 기본 행에 표시
    const isUnread = !!t.unread;

    // 인스타 스타일 미리보기: 실제 마지막 메시지 + 내가 보낸 건 "나:" prefix
    let preview: string;
    if (!lastMsg) preview = "메시지 시작하기";
    else if (fromMe) preview = `나: ${lastMsg.body}`;
    else preview = lastMsg.body;

    const receipt =
      fromMe && status === "read"
        ? "읽음"
        : fromMe && status === "sent"
          ? "전송됨"
          : null;

    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => openThread(t)}
        onLongPress={() => setAddTarget({ type: "thread", id: t.id, name })}
        activeOpacity={0.7}
      >
        <View>
          <Avatar name={name} colorKey={name} size={48} />
        </View>
        <View style={styles.rowMain}>
          <Text
            style={[styles.rowName, isUnread && styles.rowNameUnread]}
            numberOfLines={1}
          >
            {name}
          </Text>
          <Text
            style={[styles.rowSub, isUnread && styles.rowSubUnread]}
            numberOfLines={1}
          >
            {t.class_title ? `${t.class_title}, ` : ""}
            {preview}
          </Text>
        </View>
        <View style={styles.rowRight}>
          <Text style={styles.rowTime}>
            {timeAgo(t.last_activity_at ?? t.created_at)}
          </Text>
          {isUnread ? (
            <View style={styles.unreadDot} />
          ) : receipt ? (
            <Text
              style={[styles.receipt, status === "read" && styles.receiptRead]}
            >
              {receipt}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  // 대화 목록을 아직 못 읽었어도 함께 나누기, AI 상담 칸은 바로 보인다
  if (!initialLoaded && section === "talk") {
    return (
      <View style={styles.safe}>
        <CollapsingTop collapsing={collapsing}>
          {topBar}
        </CollapsingTop>
        <LoadingDots style={{ marginTop: talkTopH + 80 }} />
      </View>
    );
  }

  const nothingVisible = visibleItems.length === 0;

  return (
    <View style={styles.safe}>
      {/* 헤더와 필터 — 스크롤하면 상태바 영역까지 위로 사라진다 (hilly_rn 과 같음) */}
      <CollapsingTop collapsing={collapsing}>
        {topBar}
      </CollapsingTop>

      {section === "share" || opened.has("share") ? (
        <View style={section === "share" ? styles.pane : styles.paneHidden}>
          <WorryBoard topInset={baseTopH} bottomInset={TAB_BAR_HEIGHT} onScroll={collapsing.onScroll} />
        </View>
      ) : null}

      {section === "talk" ? (
      <Reanimated.FlatList
        onScroll={collapsing.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.list,
          nothingVisible && styles.listEmpty,
          { paddingTop: talkTopH + SPACING.sm, paddingBottom: TAB_BAR_HEIGHT + SPACING.xl },
        ]}
        data={visibleItems}
        keyExtractor={(it) => `${it.kind}:${it.id}`}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
        ListHeaderComponent={
          filter.kind === "all" ? (
            <TouchableOpacity
              style={styles.row}
              activeOpacity={0.7}
              onPress={() => navigation.navigate("YogaAiAssistant")}
            >
              <View style={styles.aiAvatar}>
                <OmIcon size={26} color={COLORS.white} />
              </View>
              <View style={styles.rowMain}>
                <View style={styles.aiNameRow}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    AI 상담
                  </Text>
                  <Ionicons name="pin" size={11} color={COLORS.textMuted} />
                </View>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {aiLast ? `나: ${aiLast.question}` : "요가 고민을 편하게 털어놓으세요"}
                </Text>
              </View>
              {aiLast ? (
                <View style={styles.rowRight}>
                  <Text style={styles.rowTime}>{timeAgo(aiLast.created_at)}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          ) : null
        }
        ListEmptyComponent={
          filter.kind === "unread" ? (
            <EmptyState
              icon="✅"
              title="안 읽은 대화가 없어요"
              description={"모든 대화를 확인했어요."}
            />
          ) : filter.kind === "folder" ? (
            <EmptyState
              icon="📁"
              title="이 폴더에 담긴 대화가 없어요"
              description={"위쪽 폴더 아이콘의 대화방 관리에서\n대화방을 담아보세요."}
            />
          ) : (
            <EmptyState
              icon="💬"
              title="아직 대화가 없어요"
              description={
                isTeacher
                  ? "오른쪽 위 연필 버튼으로\n수련생과 대화를 시작할 수 있어요."
                  : "오른쪽 위 연필 버튼으로\n선생님에게 메시지를 남겨보세요."
              }
            />
          )
        }
        renderItem={({ item }) =>
          item.kind === "room"
            ? renderRoomRow(item.room)
            : renderThreadRow(item.thread)
        }
      />
      ) : null}

      <NewMessageSheet
        visible={newOpen}
        onClose={() => setNewOpen(false)}
        currentUserId={user?.id ?? null}
        isTeacher={isTeacher}
        onPicked={(threadId) => {
          setNewOpen(false);
          navigation.navigate("YogaTalkThread", { threadId });
        }}
      />

      {/* 채팅을 폴더에 담기 */}
      <Sheet
        visible={!!addTarget}
        onClose={() => setAddTarget(null)}
        title="폴더에 추가"
      >
        {addTarget ? (
          <Text style={styles.addTargetName} numberOfLines={1}>
            {addTarget.name}
          </Text>
        ) : null}
        {folders.length === 0 ? (
          <Text style={styles.addEmptyText}>
            아직 폴더가 없어요. 새 폴더를 만들어 담아보세요.
          </Text>
        ) : (
          folders.map((f) => {
            const on = targetFolderIds.has(f.id);
            return (
              <TouchableOpacity
                key={f.id}
                style={styles.addFolderRow}
                onPress={() => toggleItemInFolder(f.id, !on)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={on ? "folder" : "folder-outline"}
                  size={18}
                  color={on ? COLORS.accent : COLORS.textSecondary}
                />
                <Text style={styles.addFolderName} numberOfLines={1}>
                  {f.name}
                </Text>
                <View style={[styles.check, on && styles.checkOn]}>
                  {on ? (
                    <Ionicons name="checkmark" size={14} color={COLORS.white} />
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })
        )}
        <TouchableOpacity
          style={styles.newFolderRow}
          onPress={() => setFolderDialog({ mode: "create" })}
          activeOpacity={0.7}
        >
          <Ionicons
            name="add-circle-outline"
            size={18}
            color={COLORS.accent}
          />
          <Text style={styles.newFolderText}>새 폴더 만들기</Text>
        </TouchableOpacity>
      </Sheet>

      {/* 대화방 관리: 폴더 목록과 폴더 상세(편집, 대화방 추가) */}
      <Sheet
        visible={manageOpen}
        onClose={closeManage}
        title={manageFolder ? manageFolder.name : "대화방 관리"}
      >
        {manageFolder ? (
          // 상세: 이름변경 / 삭제 + 채팅방 담기
          <View>
            <TouchableOpacity
              style={styles.manageBackRow}
              onPress={() => setManageFolderId(null)}
              activeOpacity={0.7}
            >
              <Ionicons
                name="chevron-back"
                size={16}
                color={COLORS.textSecondary}
              />
              <Text style={styles.manageBackText}>폴더 목록</Text>
            </TouchableOpacity>

            <View style={styles.detailActions}>
              <TouchableOpacity
                style={styles.detailActionBtn}
                onPress={() =>
                  setFolderDialog({
                    mode: "rename",
                    id: manageFolder.id,
                    initial: manageFolder.name,
                  })
                }
              >
                <Ionicons name="create-outline" size={16} color={COLORS.text} />
                <Text style={styles.detailActionText}>이름 변경</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.detailActionBtn}
                onPress={() => confirmDeleteFolder(manageFolder)}
              >
                <Ionicons name="trash-outline" size={16} color={COLORS.error} />
                <Text
                  style={[styles.detailActionText, { color: COLORS.error }]}
                >
                  삭제
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.detailLabel}>대화방</Text>
            {allChats.length === 0 ? (
              <Text style={styles.addEmptyText}>
                담을 수 있는 대화가 없어요.
              </Text>
            ) : (
              <ScrollView style={styles.pickerScroll}>
                {allChats.map((c) => {
                  const on = editFolderKeySet.has(itemKey(c.type, c.id));
                  return (
                    <TouchableOpacity
                      key={itemKey(c.type, c.id)}
                      style={styles.addFolderRow}
                      onPress={() =>
                        setItemFolder(manageFolder.id, c.type, c.id, !on)
                      }
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={
                          c.isRoom ? "chatbubbles-outline" : "person-outline"
                        }
                        size={18}
                        color={COLORS.textSecondary}
                      />
                      <Text style={styles.addFolderName} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <View style={[styles.check, on && styles.checkOn]}>
                        {on ? (
                          <Ionicons
                            name="checkmark"
                            size={14}
                            color={COLORS.white}
                          />
                        ) : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        ) : (
          // 목록: 폴더 선택 + 새 폴더 만들기
          <View>
            {folders.length === 0 ? (
              <Text style={styles.addEmptyText}>
                아직 폴더가 없어요. 새 폴더를 만들어보세요.
              </Text>
            ) : (
              folders.map((f) => (
                <TouchableOpacity
                  key={f.id}
                  style={styles.addFolderRow}
                  onPress={() => setManageFolderId(f.id)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name="folder-outline"
                    size={18}
                    color={COLORS.accent}
                  />
                  <Text style={styles.addFolderName} numberOfLines={1}>
                    {f.name}
                  </Text>
                  <Text style={styles.folderCount}>
                    {folderCounts.get(f.id) ?? 0}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={COLORS.textMuted}
                  />
                </TouchableOpacity>
              ))
            )}
            <TouchableOpacity
              style={styles.newFolderRow}
              onPress={() => setFolderDialog({ mode: "create" })}
              activeOpacity={0.7}
            >
              <Ionicons
                name="add-circle-outline"
                size={18}
                color={COLORS.accent}
              />
              <Text style={styles.newFolderText}>새 폴더 만들기</Text>
            </TouchableOpacity>
          </View>
        )}
      </Sheet>

      <RenameDialog
        visible={!!folderDialog}
        title={folderDialog?.mode === "rename" ? "폴더 이름 변경" : "새 폴더"}
        placeholder="폴더 이름"
        initialValue={folderDialog?.initial ?? ""}
        saveLabel={folderDialog?.mode === "rename" ? "변경" : "만들기"}
        maxLength={20}
        onCancel={() => setFolderDialog(null)}
        onSubmit={submitFolderDialog}
      />
    </View>
  );
}

function NewMessageBtn({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={styles.newBtn}
    >
      <Ionicons name="create-outline" size={22} color={COLORS.text} />
    </TouchableOpacity>
  );
}

function NewMessageSheet({
  visible,
  onClose,
  currentUserId,
  isTeacher,
  onPicked,
}: {
  visible: boolean;
  onClose: () => void;
  currentUserId: string | null;
  isTeacher: boolean;
  onPicked: (threadId: string) => void;
}) {
  const [contacts, setContacts] = useState<
    { id: string; name: string; subtitle?: string }[]
  >([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!visible) setQuery("");
  }, [visible]);

  const q = query.trim().toLowerCase();
  const filteredContacts = q
    ? contacts.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.subtitle ?? "").toLowerCase().includes(q),
      )
    : contacts;

  useEffect(() => {
    if (!visible || !currentUserId) return;
    setLoading(true);
    (async () => {
      try {
        if (isTeacher) {
          // 선생님: 내 학생 목록 — 1:1 채팅도 실시간이라 앱 가입자(user_id 있음)만
          const teacherMod = await import("../../lib/api/teacher");
          const list =
            await teacherMod.teacherApi.listMyStudents(currentUserId);
          setContacts(
            (list ?? [])
              .filter((s: any) => !!s.user_id)
              .map((s: any) => ({
                id: s.id,
                name: s.name,
                subtitle: s.phone ?? undefined,
              })),
          );
        } else {
          // 수련생: 담당 선생님 목록 (보통 1명)
          const { data: profiles } = await supabase
            .from("student_profiles")
            .select("id, teacher_id, studio_id")
            .eq("user_id", currentUserId);
          const teacherIds = Array.from(
            new Set((profiles ?? []).map((p: any) => p.teacher_id)),
          );
          if (teacherIds.length === 0) {
            setContacts([]);
            return;
          }
          const { data: teachers } = await supabase
            .from("public_profiles")
            .select("user_id, name")
            .in("user_id", teacherIds);
          // student_profile_id 를 contact.id 로 사용 (선생님 1명당 1 profile 가정)
          const tNameById = new Map<string, string>(
            (teachers ?? []).map((t: any) => [t.user_id, t.name ?? "선생님"]),
          );
          setContacts(
            (profiles ?? []).map((p: any) => ({
              id: p.id, // student_profile_id
              name: tNameById.get(p.teacher_id) ?? "선생님",
              subtitle: undefined,
            })),
          );
        }
      } catch (e) {
        console.warn("[NewMessageSheet] load failed", e);
      } finally {
        setLoading(false);
      }
    })();
  }, [visible, currentUserId, isTeacher]);

  const startThread = async (contact: { id: string; name: string }) => {
    if (!currentUserId) return;
    setBusyId(contact.id);
    try {
      if (isTeacher) {
        // contact.id = student_profile_id
        const thread = await yogaTalkApi.getOrCreateThread({
          teacherUserId: currentUserId,
          studentProfileId: contact.id,
          classId: null,
          title: `${contact.name} 님과의 대화`,
          category: "general",
        });
        onPicked(thread.id);
      } else {
        // contact.id = student_profile_id (my own)
        // teacher_id 가져오기
        const { data: sp } = await supabase
          .from("student_profiles")
          .select("teacher_id")
          .eq("id", contact.id)
          .maybeSingle();
        if (!sp?.teacher_id) return;
        const thread = await yogaTalkApi.getOrCreateThread({
          teacherUserId: sp.teacher_id,
          studentProfileId: contact.id,
          classId: null,
          title: `${contact.name} 선생님과의 대화`,
          category: "general",
        });
        onPicked(thread.id);
      }
    } catch (e: any) {
      console.warn("[NewMessageSheet] start failed", e);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.sheetBackdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>새 메시지</Text>
          {!loading && contacts.length > 0 ? (
            <View style={styles.sheetSearch}>
              <SearchBar
                value={query}
                onChangeText={setQuery}
                placeholder="이름 또는 전화번호로 검색"
              />
            </View>
          ) : null}
          {/* 콘텐츠 영역 고정 높이 — 검색 결과 수에 따라 시트 높이가 변하지 않게 */}
          <View style={styles.sheetContent}>
            {loading ? (
              <ActivityIndicator
                color={COLORS.accent}
                style={{ marginVertical: 24 }}
              />
            ) : contacts.length === 0 ? (
              <Text style={styles.sheetEmpty}>대화할 상대가 없어요.</Text>
            ) : filteredContacts.length === 0 ? (
              <Text style={styles.sheetEmpty}>검색 결과가 없어요.</Text>
            ) : (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {filteredContacts.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.contactRow}
                    onPress={() => startThread(c)}
                    disabled={busyId === c.id}
                    activeOpacity={0.7}
                  >
                    <Avatar name={c.name} colorKey={c.name} size={44} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactName}>{c.name}</Text>
                      {c.subtitle ? (
                        <Text style={styles.contactSub}>{c.subtitle}</Text>
                      ) : null}
                    </View>
                    {busyId === c.id ? (
                      <ActivityIndicator size="small" color={COLORS.accent} />
                    ) : (
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={COLORS.textMuted}
                      />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  aiAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  aiNameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  pane: { flex: 1 },
  paneHidden: { display: "none" },
  safe: { flex: 1, backgroundColor: COLORS.background },
  list: {
    paddingHorizontal: SPACING.gutter,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
  },
  listEmpty: { flexGrow: 1, paddingTop: 0, paddingBottom: 0 },
  divider: { height: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    gap: 12,
  },
  rowMain: { flex: 1, gap: 2 },
  rowName: {
    ...TEXT.bodyMed,
    color: COLORS.text,
    fontSize: 15,
    fontFamily: FONT.sansSemiBold,
  },
  rowNameUnread: { color: COLORS.text, fontFamily: FONT.sansBold },
  rowSub: { color: COLORS.textMuted, fontSize: 12, fontFamily: FONT.sansRegular },
  rowSubUnread: { color: COLORS.text, fontFamily: FONT.sansBold },
  receipt: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONT.sansBold },
  receiptRead: { color: COLORS.accent },
  rowRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  rowTime: { color: COLORS.textMuted, fontSize: 11, fontFamily: FONT.sansRegular },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F87171",
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  filterBar: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surface,
    paddingBottom: SPACING.sm,
    paddingRight: SPACING.sm,
  },
  filterScroll: { flex: 1 },
  folderBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBarContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: SPACING.gutter,
  },
  unreadText: { fontFamily: FONT.sansBold},
  pickerScroll: { maxHeight: 320 },
  folderCount: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansBold,
    marginRight: 2,
  },
  manageBackRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: SPACING.sm,
  },
  manageBackText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansSemiBold,
  },
  detailActions: {
    flexDirection: "row",
    gap: SPACING.sm,
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  detailActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  detailActionText: { color: COLORS.text, fontSize: 13, fontFamily: FONT.sansBold },
  detailLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontFamily: FONT.sansBold,
    marginBottom: 4,
    paddingHorizontal: 2,
  },
  addTargetName: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    marginBottom: SPACING.sm,
  },
  addEmptyText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    paddingVertical: SPACING.md,
  },
  addFolderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    paddingVertical: SPACING.md,
  },
  addFolderName: {
    flex: 1,
    color: COLORS.text,
    fontSize: 15,
    fontFamily: FONT.sansSemiBold,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.textMuted,
    backgroundColor: COLORS.surfaceDark,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  newFolderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.md,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  newFolderText: { color: COLORS.accent, fontSize: 14, fontFamily: FONT.sansBold },
  roomAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  newBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: SPACING.lg,
    paddingTop: 8,
    paddingBottom: SPACING.xxl,
    maxHeight: "70%",
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: "center",
    marginBottom: 12,
  },
  sheetTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontFamily: FONT.sansBold,
    marginBottom: 12,
  },
  sheetEmpty: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontFamily: FONT.sansRegular,
    textAlign: "center",
    paddingVertical: 24,
  },
  sheetSearch: { marginBottom: 8 },
  sheetContent: { height: 380 },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  contactName: {
    color: COLORS.text,
    fontSize: 14,
    fontFamily: FONT.sansBold,
  },
  contactSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontFamily: FONT.sansRegular,
    marginTop: 2,
  },
});
