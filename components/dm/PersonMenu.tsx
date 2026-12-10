import React, { useState } from "react";
import { Alert, View } from "react-native";
import { SPACING } from "../../constants/Design";
import { useNotification } from "../../contexts/NotificationContext";
import { dmApi } from "../../lib/api/dm";
import { Button } from "../ui/Button";
import { Sheet } from "../ui/Sheet";

const REPORT_REASONS = ["욕설이나 비방", "광고나 도배", "불쾌한 접근", "개인 정보 요구", "기타"];

// 다른 수련자에 대한 메뉴: 신고, 차단, (대화방에서는) 대화 나가기
export function PersonMenu({
  visible,
  onClose,
  userId,
  onBlocked,
  onLeave,
}: {
  visible: boolean;
  onClose: () => void;
  userId: string;
  // 차단한 뒤 (보통 화면을 닫는다)
  onBlocked?: () => void;
  // 주면 "대화 나가기"가 보인다
  onLeave?: () => void;
}) {
  const { showSnackbar } = useNotification();
  const [reporting, setReporting] = useState(false);

  // 시트가 닫힌 뒤에 다음 창을 띄운다 (닫히는 중에 띄우면 겹친다)
  const after = (fn: () => void) => {
    onClose();
    setTimeout(fn, 250);
  };

  const confirmBlock = () =>
    Alert.alert("이 수련자 차단", "서로의 프로필과 대화가 보이지 않게 돼요.", [
      { text: "취소", style: "cancel" },
      {
        text: "차단",
        style: "destructive",
        onPress: async () => {
          try {
            await dmApi.block(userId);
            showSnackbar("차단했어요.", "success");
            onBlocked?.();
          } catch {
            showSnackbar("차단하지 못했어요.", "error");
          }
        },
      },
    ]);

  const confirmLeave = () =>
    Alert.alert("대화 나가기", "이 대화의 메시지가 두 사람 모두에게서 지워져요.", [
      { text: "취소", style: "cancel" },
      { text: "나가기", style: "destructive", onPress: () => onLeave?.() },
    ]);

  const doReport = async (reason: string) => {
    setReporting(false);
    try {
      await dmApi.report(userId, reason);
      showSnackbar("신고했어요. 운영자가 확인할게요.", "success");
    } catch {
      showSnackbar("신고하지 못했어요.", "error");
    }
  };

  return (
    <>
      <Sheet visible={visible} onClose={onClose}>
        <View style={{ gap: SPACING.sm }}>
          <Button title="신고하기" variant="secondary" onPress={() => after(() => setReporting(true))} />
          <Button title="이 수련자 차단" variant="secondary" onPress={() => after(confirmBlock)} />
          {onLeave ? (
            <Button title="대화 나가기" variant="destructive" onPress={() => after(confirmLeave)} />
          ) : null}
        </View>
      </Sheet>
      <Sheet visible={reporting} onClose={() => setReporting(false)} title="신고 사유">
        <View style={{ gap: SPACING.sm }}>
          {REPORT_REASONS.map((r) => (
            <Button key={r} title={r} variant="outline" onPress={() => doReport(r)} />
          ))}
        </View>
      </Sheet>
    </>
  );
}
