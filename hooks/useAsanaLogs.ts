import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  asanaLogsApi,
  type AsanaPracticeLogInput,
} from "../lib/api/asanaLogs";

const logsKey = (userId?: string, asanaId?: string) =>
  ["asanaLogs", userId, asanaId] as const;
const recordCountKey = (userId?: string, asanaId?: string) =>
  ["asanaRecordCount", userId, asanaId] as const;

// 아사나 상세의 "내 수련 기록" — 기록 목록 + 이 아사나가 포함된 수련 기록 수
export function useAsanaLogs(userId?: string, asanaId?: string) {
  const enabled = !!userId && !!asanaId;

  const logs = useQuery({
    queryKey: logsKey(userId, asanaId),
    queryFn: () => asanaLogsApi.listForAsana(userId!, asanaId!),
    enabled,
  });

  const recordCount = useQuery({
    queryKey: recordCountKey(userId, asanaId),
    queryFn: () => asanaLogsApi.countRecordsWithAsana(userId!, asanaId!),
    enabled,
  });

  return { logs, recordCount };
}

export function useAsanaLogMutations(userId?: string, asanaId?: string) {
  const queryClient = useQueryClient();
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: logsKey(userId, asanaId) });

  const create = useMutation({
    mutationFn: (input: AsanaPracticeLogInput) =>
      asanaLogsApi.create(userId!, asanaId!, input),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: AsanaPracticeLogInput }) =>
      asanaLogsApi.update(id, input),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => asanaLogsApi.remove(id),
    onSuccess: invalidate,
  });

  return { create, update, remove };
}
