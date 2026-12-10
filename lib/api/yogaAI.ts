import { supabase } from "../supabase";

export type YogaAskSource = {
  id: string;
  title: string;
  source_type: string;
  similarity: number;
};

export type YogaAskResponse = {
  answer: string;
  sources: YogaAskSource[];
  safety_notice_required: boolean;
  should_recommend_teacher: boolean;
  log_id: string | null;
};

export const aiLimitMessage = (limit: number) =>
  `오늘은 AI 상담 ${limit}번을 모두 썼어요. 내일 다시 이야기해요.`;

export const yogaAIApi = {
  async ask(input: {
    question: string;
    threadId?: string | null;
    sourceTypes?: string[] | null;
  }): Promise<YogaAskResponse> {
    // 하루 횟수를 다 썼으면 보내지 않는다 (서버도 같은 기준으로 막는다)
    const usage = await yogaAIApi.dailyUsage().catch(() => null);
    if (usage && usage.used >= usage.limit) throw new Error(aiLimitMessage(usage.limit));
    const { data, error } = await supabase.functions.invoke("yoga-ask", {
      body: {
        // 기록 기반 모드(coach): 서버가 내 최근 수련 기록과 이 대화의 앞선 문답을 함께 보고 답한다
        coach: true,
        question: input.question,
        thread_id: input.threadId ?? null,
        source_types: input.sourceTypes ?? null,
      },
    });
    if (error) {
      // 서버가 횟수 제한으로 막은 경우
      if ((error as any)?.context?.status === 429) {
        const u = await yogaAIApi.dailyUsage().catch(() => null);
        throw new Error(aiLimitMessage(u?.limit ?? 10));
      }
      throw error;
    }
    return data as YogaAskResponse;
  },

  // 오늘 쓴 AI 상담 횟수와 하루 한도 (한국 시간 자정에 다시 채워진다)
  async dailyUsage(): Promise<{ used: number; limit: number }> {
    const { data, error } = await supabase.rpc("ai_daily_usage");
    if (error) throw error;
    return data as { used: number; limit: number };
  },

  // 수련 기록 하나에 대한 AI 한마디를 만들어 기록에 저장하고 돌려준다
  async recordComment(recordId: string): Promise<string | null> {
    const { data, error } = await supabase.functions.invoke("yoga-ask", {
      body: { mode: "record_comment", record_id: recordId },
    });
    if (error) throw error;
    const comment = (data as { comment?: string } | null)?.comment;
    return comment ? comment : null;
  },

  async rateAnswer(logId: string, rating: 1 | -1) {
    const { error } = await supabase
      .from("ai_answer_logs")
      .update({ rating, rated_at: new Date().toISOString() })
      .eq("id", logId);
    if (error) throw error;
  },

  // 세션(thread_id) 별로 묶어서 리스트 반환 — 최신 활동순
  // null thread_id 로그는 "이전 대화" 가상 세션으로 묶음 (threadId === "")
  // 대화 목록의 AI 상담 줄에 보일 마지막 질문 한 건
  async lastQuestion(userId: string): Promise<{ question: string; created_at: string } | null> {
    const { data } = await supabase
      .from("ai_answer_logs")
      .select("question, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1);
    return ((data ?? []) as { question: string; created_at: string }[])[0] ?? null;
  },

  async listMySessions(userId: string) {
    const [{ data: logs, error }, { data: sessionRows }] = await Promise.all([
      supabase
        .from("ai_answer_logs")
        .select("id, thread_id, question, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: true }),
      supabase
        .from("ai_sessions")
        .select("thread_id, title")
        .eq("user_id", userId),
    ]);
    if (error) throw error;
    const customTitleMap = new Map<string, string>();
    for (const s of (sessionRows ?? []) as any[]) {
      if (s.title) customTitleMap.set(s.thread_id, s.title);
    }
    const map = new Map<
      string,
      {
        threadId: string;
        firstQuestion: string;
        title: string;
        lastAt: string;
        count: number;
      }
    >();
    for (const l of (logs ?? []) as any[]) {
      const tid = (l.thread_id as string | null) ?? "";
      const existing = map.get(tid);
      if (!existing) {
        const firstQ =
          tid === "" ? "이전 대화" : (l.question as string);
        map.set(tid, {
          threadId: tid,
          firstQuestion: firstQ,
          title: customTitleMap.get(tid) ?? firstQ,
          lastAt: l.created_at as string,
          count: 1,
        });
      } else {
        existing.lastAt = l.created_at as string;
        existing.count += 1;
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      b.lastAt.localeCompare(a.lastAt),
    );
  },

  async updateSessionTitle(
    userId: string,
    threadId: string,
    title: string,
  ) {
    const trimmed = title.trim();
    const { error } = await supabase.from("ai_sessions").upsert(
      {
        thread_id: threadId,
        user_id: userId,
        title: trimmed || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "thread_id" },
    );
    if (error) throw error;
  },

  async deleteSession(userId: string, threadId: string) {
    if (threadId === "") {
      const { error } = await supabase
        .from("ai_answer_logs")
        .delete()
        .eq("user_id", userId)
        .is("thread_id", null);
      if (error) throw error;
      return;
    }
    const [logRes, sessionRes] = await Promise.all([
      supabase
        .from("ai_answer_logs")
        .delete()
        .eq("user_id", userId)
        .eq("thread_id", threadId),
      supabase
        .from("ai_sessions")
        .delete()
        .eq("user_id", userId)
        .eq("thread_id", threadId),
    ]);
    if (logRes.error) throw logRes.error;
    if (sessionRes.error) throw sessionRes.error;
  },

  async listLogsForThread(userId: string, threadId: string) {
    let q = supabase
      .from("ai_answer_logs")
      .select("*")
      .eq("user_id", userId);
    if (threadId === "") {
      q = q.is("thread_id", null);
    } else {
      q = q.eq("thread_id", threadId);
    }
    const { data, error } = await q.order("created_at", { ascending: true });
    if (error) throw error;
    return data ?? [];
  },
};
