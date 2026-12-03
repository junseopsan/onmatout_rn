import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQueryClient } from "@tanstack/react-query";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Reanimated from "react-native-reanimated";
import { AsanaCard } from "../../components/AsanaCard";
import { TAB_BAR_HEIGHT } from "../../components/navigation/OnmatoutTabBar";
import { CollapsingTop } from "../../components/ui/CollapsingTop";
import { useCollapsingTop } from "../../hooks/useCollapsingTop";
import { SearchBar } from "../../components/ui/SearchBar";
import { AsanaCardSkeleton } from "../../components/ui/SkeletonLoader";
import { COLORS } from "../../constants/Colors";
import { SPACING } from "../../constants/Design";
import { CATEGORIES, CATEGORY_ORDER } from "../../constants/categories";
import {
  useAllAsanasForFeed,
  useAsanas,
  useAsanaSearch,
  useFavoriteAsanas,
} from "../../hooks/useAsanas";
import { useAuth } from "../../hooks/useAuth";
import { useFavoriteAsanasDetail } from "../../hooks/useDashboard";
import { RootStackParamList } from "../../navigation/types";
import { AsanaCategory } from "../../types/asana";
import { FONT } from "../../constants/Typography";
import { useAllRecords } from "../../hooks/useDashboard";
import { collectCards } from "../../lib/cards";

const { width: screenWidth } = Dimensions.get("window");
const CARD_GAP = 12;
const cardWidth = (screenWidth - SPACING.gutter * 2 - CARD_GAP) / 2;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function AsanasScreen() {
  const { isAuthenticated, loading, user } = useAuth();
  const navigation = useNavigation<NavigationProp>();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<AsanaCategory[]>(
    []
  );
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  // 상세 화면에서 돌아온 경우를 추적하기 위한 ref
  const isReturningFromDetail = useRef(false);
  const previousFocusedState = useRef(false);

  // 무한 스크롤 디바운싱을 위한 ref
  const loadingMoreRef = useRef(false);

  // 스크롤 애니메이션을 위한 ref
  // 스크롤하면 위 영역(상태바 영역 포함)이 사라지고 탭바가 작아진다 (hilly_rn 과 같음)
  const collapsing = useCollapsingTop(true);

  // React Query hooks
  const {
    data: asanasData,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
  } = useAsanas(20);

  const { data: favoriteAsanas = [], refetch: refetchFavorites } =
    useFavoriteAsanasDetail();
  const { data: favoriteAsanaIds = [] } = useFavoriteAsanas();

  const sortAsanasByName = useCallback((list: any[]) => {
    return [...(list || [])].sort((a, b) => {
      const aName = (a?.sanskrit_name_kr || "").trim();
      const bName = (b?.sanskrit_name_kr || "").trim();
      const primary = aName.localeCompare(bName, "ko", { sensitivity: "base" });
      if (primary !== 0) return primary;
      const aEn = (a?.sanskrit_name_en || "").trim();
      const bEn = (b?.sanskrit_name_en || "").trim();
      return aEn.localeCompare(bEn, "en", { sensitivity: "base" });
    });
  }, []);

  const { data: searchResults = [], isLoading: isSearching } =
    useAsanaSearch(searchQuery);
  const sortedSearchResults = useMemo(
    () => sortAsanasByName(searchResults),
    [searchResults, sortAsanasByName]
  );

  // 카테고리 필터가 선택되었을 때는 전체 데이터를 가져오기 위해 useAllAsanasForFeed 사용
  const { data: allAsanasForCategory = [], isLoading: isLoadingAllAsanas } =
    useAllAsanasForFeed();

  // 모든 아사나 데이터를 하나의 배열로 변환
  // 카테고리 필터가 선택되었을 때는 전체 데이터 사용, 아니면 페이지네이션 데이터 사용
  const allAsanas = useMemo(() => {
    let result: any[] = [];

    // 카테고리 필터가 선택되었을 때는 전체 데이터 사용
    if (selectedCategories.length > 0) {
      result = sortAsanasByName(allAsanasForCategory);
    } else {
      // 카테고리 필터가 없을 때는 페이지네이션 데이터 사용
      if (!asanasData?.pages) return [];
      const flat = asanasData.pages.flatMap((page: any) => page.data);
      result = sortAsanasByName(flat);
    }

    return result;
  }, [
    asanasData,
    allAsanasForCategory,
    selectedCategories.length,
    sortAsanasByName,
  ]);

  // 카테고리별 및 즐겨찾기 필터링된 아사나
  // (allAsanas 가 이미 정렬돼 있고 필터는 순서를 보존하므로 재정렬하지 않는다)
  const filteredAsanas = useMemo(() => {
    let filtered = allAsanas;

    // 즐겨찾기 모드인 경우 즐겨찾기 ID 목록을 기준으로 필터링
    if (showFavoritesOnly) {
      const favSet = new Set(favoriteAsanaIds);
      filtered = filtered.filter((asana) => favSet.has(asana.id));
    }

    // 카테고리 필터링
    if (selectedCategories.length > 0) {
      const catSet = new Set(selectedCategories);
      filtered = filtered.filter((asana) => {
        const cat = asana.category_name_en?.trim();
        return !!cat && catSet.has(cat as AsanaCategory);
      });
    }

    return filtered;
  }, [allAsanas, favoriteAsanaIds, selectedCategories, showFavoritesOnly]);

  // 화면이 포커스될 때마다 데이터 새로고침 (상세 화면에서 돌아온 경우 제외)
  useFocusEffect(
    useCallback(() => {
      // 이전에 포커스되지 않았던 경우 (첫 마운트 또는 탭 직접 클릭)
      if (!previousFocusedState.current) {
        previousFocusedState.current = true;
        if (isAuthenticated) {
          console.log("아사나 탭: 초기 포커스 시 데이터 새로고침");
          refetch();
          refetchFavorites();
        }
        return;
      }

      // 상세 화면에서 돌아온 경우 새로고침하지 않음
      if (isReturningFromDetail.current) {
        console.log("아사나 탭: 상세 화면에서 돌아옴 - 새로고침 건너뜀");
        isReturningFromDetail.current = false;
        return;
      }

      // 탭을 직접 클릭한 경우 새로고침
      if (isAuthenticated) {
        console.log(
          "아사나 탭: 탭 직접 접근 시 데이터 새로고침 및 필터 초기화"
        );
        refetch();
        refetchFavorites(); // 즐겨찾기 목록도 새로고침
        // 필터/검색/즐겨찾기 상태 초기화
        setSearchQuery("");
        setSelectedCategories([]);
        setShowFavoritesOnly(false);
      }
    }, [isAuthenticated, refetch, refetchFavorites])
  );

  const handleAsanaPress = useCallback(
    (asana: any) => {
      // 상세 화면으로 이동할 때 플래그 설정
      isReturningFromDetail.current = true;
      navigation.navigate("AsanaDetail", { id: asana.id });
    },
    [navigation]
  );

  const handleFavoriteToggle = useCallback(
    (asanaId: string, isFavorite: boolean) => {
    // 즐겨찾기 해제 시 ID 목록에서만 제거 (목록에는 남아있고 하트만 비어있는 상태로 표시)
    if (!isFavorite) {
      queryClient.setQueryData<string[]>(["favoriteAsanas"], (oldData) => {
        if (!oldData) return oldData;
        return oldData.filter((id) => id !== asanaId);
      });
    } else {
      // 즐겨찾기 추가 시 ID 목록에 추가
      queryClient.setQueryData<string[]>(["favoriteAsanas"], (oldData) => {
        if (!oldData) return [asanaId];
        if (oldData.includes(asanaId)) return oldData;
        return [...oldData, asanaId];
      });
    }

    // 즐겨찾기 상세 목록은 무효화하지 않음 (목록에 남아있도록)
    // 즐겨찾기 모드가 활성화된 경우 아사나 목록도 새로고침하지 않음
    },
    [queryClient]
  );

  // 즐겨찾기 필터 토글
  const handleFavoriteFilterToggle = () => {
    setShowFavoritesOnly(!showFavoritesOnly);
    // 즐겨찾기 모드로 전환 시 검색어 초기화
    if (!showFavoritesOnly) {
      setSearchQuery("");
    }
  };

  // 검색 함수
  const handleSearch = (query: string) => {
    setSearchQuery(query);
  };

  // 표시할 아사나 데이터 결정 (한 번만 계산해 재사용 — 렌더마다 호출 방지)
  const displayAsanas = useMemo(
    () =>
      searchQuery.trim() !== "" ? sortedSearchResults : filteredAsanas,
    [searchQuery, sortedSearchResults, filteredAsanas],
  );

  const toggleCategory = (category: AsanaCategory) => {
    const currentCategories = selectedCategories;
    const isSelected = currentCategories.includes(category);
    if (isSelected) {
      setSelectedCategories(
        currentCategories.filter((c: any) => c !== category)
      );
    } else {
      setSelectedCategories([...currentCategories, category]);
    }
  };

  const handleLoadMore = useCallback(() => {
    // 디바운싱: 이미 로딩 중이면 건너뜀
    if (
      loadingMoreRef.current ||
      !hasNextPage ||
      isFetchingNextPage ||
      isLoading
    ) {
      return;
    }

    loadingMoreRef.current = true;
    fetchNextPage().finally(() => {
      // 약간의 딜레이 후 플래그 리셋 (너무 빠른 연속 호출 방지)
      setTimeout(() => {
        loadingMoreRef.current = false;
      }, 200);
    });
  }, [hasNextPage, isFetchingNextPage, isLoading, fetchNextPage]);

  const renderCategoryButton = (category: AsanaCategory) => {
    const categoryInfo = CATEGORIES[category];
    const isSelected = selectedCategories.includes(category);

    return (
      <TouchableOpacity
        key={category}
        style={[
          styles.categoryButton,
          {
            backgroundColor: isSelected ? COLORS.text : COLORS.surface,
            borderColor: isSelected ? COLORS.text : COLORS.border,
          },
        ]}
        onPress={() => toggleCategory(category)}
        activeOpacity={0.8}
        delayPressIn={0}
      >
        <Text
          style={[
            styles.categoryText,
            { color: isSelected ? COLORS.background : COLORS.textSecondary },
          ]}
        >
          {categoryInfo.label}
        </Text>
      </TouchableOpacity>
    );
  };

  // 내가 모은 카드 (수련 기록에 카드로 붙인 아사나)
  const { data: myRecords } = useAllRecords(user?.id);
  const collectedIds = useMemo(
    () => new Set(collectCards((myRecords as any) ?? []).map((c) => c.asanaId)),
    [myRecords],
  );

  const renderAsanaCard = useCallback(
    ({ item }: { item: any }) => {
      // 즐겨찾기 상태 확인 (로그인된 사용자만)
      // ID 목록을 우선 확인 (즉시 반영되도록)
      const isFavorite = isAuthenticated
        ? favoriteAsanaIds.includes(item.id)
        : false;

      return (
        <View style={styles.cardContainer}>
          <AsanaCard
            asana={item}
            onPress={handleAsanaPress}
            isFavorite={isFavorite}
            collected={collectedIds.has(item.id)}
            onFavoriteToggle={
              isAuthenticated ? handleFavoriteToggle : undefined
            }
            userId={user?.id}
          />
        </View>
      );
    },
    [
      isAuthenticated,
      favoriteAsanaIds,
      handleAsanaPress,
      handleFavoriteToggle,
      user?.id,
      collectedIds,
    ]
  );

  const renderSkeletonItem = () => (
    <View style={styles.cardContainer}>
      <AsanaCardSkeleton />
    </View>
  );

  const renderFooter = useCallback(() => {
    // 다음 페이지를 로드 중인 경우에만 작은 인디케이터 표시 (그 외에는 아무것도 없음)
    if (isFetchingNextPage) {
      return (
        <View style={styles.loadingMoreContainer}>
          <ActivityIndicator size="small" color={COLORS.accent} />
        </View>
      );
    }
    return null;
  }, [isFetchingNextPage]);

  // 로딩 중인 경우만 빈 화면 표시 (비수련생도 아사나 탭 접근 가능)
  if (loading) {
    return (
      <View style={styles.container}>{/* 빈 화면 - 배경색만 표시 */}</View>
    );
  }

  // 위 영역 아래부터 보이도록 (빈 화면, 에러, 스켈레톤)
  const belowTop = { paddingTop: collapsing.topH };

  return (
    <View style={styles.container}>
      {/* 헤더와 필터를 하나로 묶어서 배경 처리 */}
      <CollapsingTop collapsing={collapsing}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <SearchBar
              value={searchQuery}
              onChangeText={handleSearch}
              placeholder={showFavoritesOnly ? "즐겨찾기에서 검색" : "아사나 이름으로 검색"}
            />
          </View>
          {isAuthenticated ? (
            <TouchableOpacity
              style={styles.favoriteButton}
              onPress={handleFavoriteFilterToggle}
              activeOpacity={0.7}
              accessibilityLabel="즐겨찾기만 보기"
            >
              <Ionicons
                name={showFavoritesOnly ? "heart" : "heart-outline"}
                size={22}
                color={showFavoritesOnly ? COLORS.primary : COLORS.textSecondary}
              />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* 카테고리 필터 */}
        <View style={styles.categoryContainer}>
          <FlatList
            data={CATEGORY_ORDER}
            renderItem={({ item }) => renderCategoryButton(item)}
            keyExtractor={(item) => item}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScrollView}
          />
        </View>
      </CollapsingTop>

      {/* 에러 상태 */}
      {isError && (
        <View style={[styles.errorContainer, belowTop]}>
          <Text style={styles.errorText}>
            {error?.message || "아사나 데이터를 불러오는데 실패했습니다."}
          </Text>
          <TouchableOpacity
            onPress={() => refetch()}
            style={styles.retryButton}
          >
            <Text style={styles.retryButtonText}>다시 시도</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 아사나 카드 리스트 */}
      {(isLoading || (selectedCategories.length > 0 && isLoadingAllAsanas)) &&
      allAsanas.length === 0 ? (
        <View style={[styles.skeletonContainer, belowTop]}>
          <View style={styles.skeletonGrid}>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((item) => (
              <View key={item} style={styles.skeletonCard} />
            ))}
          </View>
        </View>
      ) : allAsanas.length === 0 ? (
        <View style={[styles.emptyContainer, belowTop]}>
          <Text style={styles.emptyText}>
            {showFavoritesOnly
              ? "즐겨찾기한 아사나가 없습니다."
              : selectedCategories.length > 0
              ? "선택한 카테고리의 아사나가 없습니다."
              : "아사나 데이터가 없습니다."}
          </Text>
          {!showFavoritesOnly && (
            <TouchableOpacity
              onPress={() => refetch()}
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>새로고침</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : searchQuery.trim() !== "" &&
        searchResults.length === 0 &&
        !isSearching ? (
        <View style={[styles.emptyContainer, belowTop]}>
          <Text style={styles.emptyText}>
            &quot;{searchQuery}&quot;에 대한 검색 결과가 없습니다.
          </Text>
          <Text style={styles.emptySubText}>다른 검색어를 시도해보세요.</Text>
        </View>
      ) : displayAsanas.length === 0 ? (
        <View style={[styles.emptyContainer, belowTop]}>
          <Text style={styles.emptyText}>
            {showFavoritesOnly
              ? "즐겨찾기한 아사나가 없습니다."
              : selectedCategories.length > 0
              ? "선택한 카테고리의 아사나가 없습니다."
              : "아사나 데이터가 없습니다."}
          </Text>
          {!showFavoritesOnly && selectedCategories.length > 0 && (
            <TouchableOpacity
              onPress={() => setSelectedCategories([])}
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>필터 초기화</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <Reanimated.FlatList
          data={isLoading ? Array(6).fill(null) : displayAsanas}
          renderItem={isLoading ? renderSkeletonItem : renderAsanaCard}
          keyExtractor={(item, index) =>
            isLoading ? `skeleton-${index}` : item.id
          }
          extraData={favoriteAsanaIds}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={[
            styles.listContainer,
            { paddingTop: collapsing.topH + 8, paddingBottom: TAB_BAR_HEIGHT + 24 },
          ]}
          showsVerticalScrollIndicator={true}
          showsHorizontalScrollIndicator={false}
          onScroll={collapsing.onScroll}
          scrollEventThrottle={16}
          onEndReached={!isLoading ? handleLoadMore : undefined}
          onEndReachedThreshold={0.6}
          ListFooterComponent={renderFooter}
          ListFooterComponentStyle={styles.footer}
          removeClippedSubviews={false}
          // windowSize 를 키워 화면 밖 여러 행을 미리 렌더 → 스크롤 시
          // 이미지가 뷰포트에 들어오기 전에 디코드되어 "툭툭" 끊김을 줄인다.
          maxToRenderPerBatch={8}
          windowSize={11}
          initialNumToRender={12}
          updateCellsBatchingPeriod={50}
          // getItemLayout 제거: numColumns={2}와 함께 사용할 때 정확한 높이 계산이 어려워
          // 동적 높이 계산으로 전환하여 빈 공백 문제 해결
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.gutter,
    paddingTop: SPACING.sm,
    paddingBottom: 12,
  },
  favoriteButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    marginBottom: 24,
  },
  listContainer: {
    paddingHorizontal: SPACING.gutter,
  },
  row: {
    justifyContent: "space-between",
  },
  cardContainer: {
    width: cardWidth,
    marginBottom: 16, // 카드 간 세로 간격
  },
  separator: {
    height: 16,
  },
  footer: {
    paddingVertical: 20,
  },
  // 스켈레톤 스타일
  skeletonContainer: {
    paddingHorizontal: SPACING.gutter,
  },
  skeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  skeletonCard: {
    width: cardWidth,
    height: 200,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    marginBottom: 16,
    opacity: 0.6,
  },
  loadingMoreContainer: {
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 16,
    paddingBottom: 24,
  },
  endOfListContainer: {
    alignItems: "center",
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  endOfListText: {
    fontSize: 14,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    textAlign: "center",
    opacity: 0.7,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  errorText: {
    fontSize: 16,
    fontFamily: FONT.sansRegular,
    color: COLORS.error,
    textAlign: "center",
    marginBottom: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginBottom: 16,
  },
  emptySubText: {
    fontSize: 14,
    fontFamily: FONT.sansRegular,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 16,
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    fontSize: 14,
    color: "white",
    fontFamily: FONT.sansSemiBold,
  },
  categoryContainer: {
    paddingBottom: 12,
  },
  categoryScrollView: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: SPACING.gutter,
  },
  categoryButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
  },
  categoryText: {
    fontSize: 13,
    fontFamily: FONT.sansSemiBold,
  },
  searchInput: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    fontFamily: FONT.sansRegular,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.surfaceDark,
  },
});
