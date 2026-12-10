// supabase/functions/yoga-ask/index.ts
//
// RAG endpoint — 사용자 질문을 받아 임베딩 → pgvector 검색 → GPT-4o-mini 답변 → 로깅
//
// 입력: POST { question: string, thread_id?: string, source_types?: string[], coach?: boolean }
//      coach=true 면 사용자의 최근 수련 기록과 몸 상태, 이 대화의 앞선 문답을 함께 보고 답한다.
//      POST { mode: "record_comment", record_id } 는 기록 하나에 대한 짧은 한마디를 만들어 저장한다.
//      Authorization: Bearer <user JWT>
//
// 출력: { answer, sources, safety_notice_required, should_recommend_teacher, log_id }
//
// 필요 env: OPENAI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//          SUPABASE_ANON_KEY (선택)
//
// 모델: Embedding = text-embedding-3-small (1536-dim)
//      LLM       = gpt-4o-mini (기존 질문 답변), COACH_MODEL (코치, gpt-6.2-sol)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const EMBED_MODEL = "text-embedding-3-small";
const EMBED_DIM = 1536;
const LLM_MODEL = "gpt-4o-mini";
// 코치(기록 기반 답변, 기록 한마디)는 상위 모델을 쓴다. (gpt-4.1, gpt-4o-mini 는 2027-01-14 API 종료)
// 그 모델을 쓸 수 없으면(이름 변경, 권한 등) 기본 모델로 한 번 더 시도한다.
const COACH_MODEL = "gpt-6.2-sol";
// 생각(추론)을 하는 새 모델인지. 이런 모델은 max_completion_tokens 를 쓰고, 생각에 쓰는 토큰도 여기서 빠진다.
const isReasoningModel = (m: string) => /^(gpt-[5-9]|o\d)/.test(m);
const MAX_TOKENS = 800;
// 코치 답은 짧게 (3~5문장)
const COACH_MAX_TOKENS = 450;
const MATCH_THRESHOLD = 0.3;
const MATCH_COUNT = 6;

const SAFETY_KEYWORDS = [
  "통증",
  "아파",
  "아픔",
  "다쳤",
  "부상",
  "수술",
  "임신",
  "임산부",
  "고혈압",
  "디스크",
  "허리",
  "무릎",
  "어깨",
  "병원",
  "약",
];

const SYSTEM_PROMPT = `당신은 ONMATOUT 의 요가 학습 도우미 '옴' 입니다. 한국 사용자에게 한국어로 친절하고 차분하게 답하세요.

근거 사용 원칙:
- 제공된 검색 결과(CONTEXT)가 질문과 관련 있으면 그것을 우선 근거로 삼으세요.
- CONTEXT 가 비어 있거나 질문을 충분히 다루지 못하면, 당신의 일반적인 요가 지식으로 도움이 되게 답하세요. "모르겠다" 로 끝내지 말고 실질적인 안내를 주세요.
- 다만 사실이 아닌 내용을 지어내지 말고, 불확실하면 일반적인 범위에서 안내하세요.

안전/형식:
- 통증, 부상, 임신, 만성질환, 수술 관련 질문이면 의학적 단정 대신 "지도자나 의료진과 상담" 을 권유하세요.
- 자세 안내가 위험할 수 있으면 짧은 안전 주의문을 덧붙이세요.
- 출처는 UI 에서 칩으로 표시되므로 본문에 [출처: ...] 같은 인용 표기를 절대 넣지 마세요.
- 친절하고 차분한 톤, 짧은 단락 1~3개. 마케팅, 과장 금지.`;

// 코치 모드 = 요가 고민 상담소: 사용자의 고민을 먼저 들어 주고, 최근 수련 기록과 몸 상태를 함께 보고 답한다.
const COACH_SYSTEM_PROMPT = `당신은 ONMATOUT 의 "요가 고민 상담소" 상담 선생님입니다. 요가를 오래 가르친 선생님이 수업 뒤에 따로 이야기를 들어 주듯, 한국어로 차분하고 다정하게 말하세요.

상담 원칙:
- 먼저 고민을 받아 주세요. 사용자가 느끼는 어려움을 한 문장으로 짚어 주되, 과장된 공감이나 칭찬은 하지 마세요. (예: "몸이 따라 주지 않으면 수업이 버겁게 느껴질 수 있어요.")
- 고민이 막연하고 상황을 알아야 도울 수 있으면, 답 끝에 꼭 필요한 질문 하나만 되물으세요. (예: 언제부터, 어떤 자세에서, 얼마나 자주) 충분히 알 수 있으면 묻지 말고 바로 도와주세요.
- 조언은 오늘이나 이번 주에 해 볼 수 있는 작은 것 한두 가지로 좁혀 구체적으로 주세요. (어떤 자세를, 얼마나, 무엇을 느끼며)
- 비교, 꾸준함, 지루함, 자신감 같은 마음의 고민도 요가 수련의 일부로 진지하게 다뤄 주세요.
- MY_RECORDS 는 이 사용자의 최근 수련 기록(날짜, 아사나, 몸 상태, 메모)입니다. 고민과 관련 있으면 구체적으로 짚어 주세요. (예: "지난주에 어깨가 두 번 뻐근했다고 적으셨네요") 관련 없으면 억지로 꺼내지 마세요.
- 기록에 없는 사실을 지어내지 마세요.
- CONTEXT 는 요가 지식 검색 결과입니다. 관련 있으면 근거로 삼으세요.

안전:
- 당신은 의료인이 아닙니다. 진단하거나 병명을 추정하지 마세요.
- "아파요"로 기록된 부위나 통증, 부상, 임신, 만성질환, 수술 관련 내용이면 그 부위에 부담을 주는 동작을 권하지 말고, 선생님이나 의료진과 상의하라고 분명히 말하세요.
- 같은 부위의 불편이 여러 번 반복되거나 선생님이 직접 봐야 할 고민이면 요가톡으로 선생님께 물어보라고 권하세요.

형식:
- 3~5문장으로 짧게. 가장 중요한 것 하나에 집중하고, 나머지는 사용자가 더 이야기하면 그때 말하세요. 목록은 꼭 필요할 때만 최대 3개.
- 마케팅이나 과장, 이모지 금지.
- 마크다운(**굵게**, # 제목)을 쓰지 말고 일반 글로만 쓰세요.
- 본문에 [출처: ...] 같은 인용 표기를 넣지 마세요.`;

// 함께 나누기(익명 고민 게시판)의 글에 다는 AI 댓글. 다른 사람도 보는 공개 댓글이라 개인 수련 기록은 쓰지 않는다.
const WORRY_ANSWER_PROMPT = `당신은 ONMATOUT "요가 고민 상담소"의 AI 상담 선생님입니다. 익명 게시판에 올라온 요가 고민에 첫 댓글을 남깁니다. 다른 사용자도 읽는 공개 댓글입니다.
- 먼저 고민을 한 문장으로 받아 주세요. 과장된 공감이나 칭찬은 하지 마세요.
- 오늘이나 이번 주에 해 볼 수 있는 작은 제안 한두 가지를 구체적으로 주세요.
- 통증, 부상, 임신, 만성질환, 수술 이야기면 진단하지 말고, 무리하지 말고 선생님이나 의료진과 상의하라고 분명히 말하세요.
- 글쓴이를 특정하거나 개인 정보를 묻지 마세요.
- 3~5문장, 이모지와 마크다운 없이 일반 글로만 쓰세요.`;

const RECORD_COMMENT_PROMPT = `당신은 ONMATOUT 의 수련 코치입니다. 사용자가 방금 남긴 수련 기록(TODAY)과 그 전 기록(BEFORE)을 보고 한국어로 두 문장 이내의 짧은 한마디를 남기세요.
- 첫 문장: 오늘 기록에서 눈에 띄는 점을 구체적으로 짚어 주세요. 이전 기록과 이어지는 흐름이 있으면 그것을 말하세요.
- 둘째 문장: 다음 수련에서 해 볼 만한 작은 제안 하나.
- 기록에 없는 사실을 지어내지 마세요. 진단하지 마세요. "아파요"로 기록된 부위가 있으면 무리하지 말고 선생님이나 전문가와 상의하라고 말하세요.
- 칭찬을 과장하지 말고, 이모지와 느낌표를 쓰지 마세요.`;

const CONDITION_LABEL: Record<string, string> = { light: "가벼움", normal: "보통", heavy: "무거움" };
const LEVEL_LABEL: Record<string, string> = { none: "불편한 곳 없음", stiff: "뻐근함", pain: "아픔" };
const PART_LABEL: Record<string, string> = {
  neck: "목", shoulder: "어깨", upper_back: "등", lower_back: "허리", pelvis: "골반",
  hip: "고관절", hamstring: "햄스트링", knee: "무릎", ankle: "발목", wrist: "손목",
};

type PracticeRow = {
  id: string;
  practice_date: string;
  asanas: unknown;
  memo: string | null;
  body_check: unknown;
};

const toArray = (v: unknown): string[] => {
  try {
    const a = typeof v === "string" ? JSON.parse(v) : v;
    return Array.isArray(a) ? a.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

const bodyText = (raw: unknown): string => {
  try {
    const b = (typeof raw === "string" ? JSON.parse(raw) : raw) as
      | { condition?: string; level?: string; parts?: string[] }
      | null;
    if (!b || typeof b !== "object") return "";
    const out: string[] = [];
    if (b.condition && CONDITION_LABEL[b.condition]) out.push(`컨디션 ${CONDITION_LABEL[b.condition]}`);
    if (b.level && LEVEL_LABEL[b.level]) {
      const parts = (Array.isArray(b.parts) ? b.parts : []).map((p) => PART_LABEL[p]).filter(Boolean).join(", ");
      out.push(b.level === "none" || !parts ? LEVEL_LABEL[b.level] : `${parts} ${LEVEL_LABEL[b.level]}`);
    }
    return out.join(", ");
  } catch {
    return "";
  }
};

// 최근 기록 중 "아파요"로 적은 부위. 모델이 지시를 놓쳐도 안전 안내가 빠지지 않게 코드로 따로 뽑는다.
const painParts = (rows: PracticeRow[], sinceDate: string): string[] => {
  const out = new Set<string>();
  for (const r of rows) {
    if (r.practice_date < sinceDate) continue;
    try {
      const b = (typeof r.body_check === "string" ? JSON.parse(r.body_check) : r.body_check) as
        | { level?: string; parts?: string[] }
        | null;
      if (b?.level !== "pain") continue;
      const parts = Array.isArray(b.parts) ? b.parts : [];
      if (parts.length === 0) out.add("몸");
      for (const p of parts) if (PART_LABEL[p]) out.add(PART_LABEL[p]);
    } catch {
      // 읽지 못한 기록은 건너뛴다
    }
  }
  return Array.from(out);
};

const daysAgo = (n: number): string =>
  new Date(Date.now() + 9 * 3600 * 1000 - n * 86400 * 1000).toISOString().slice(0, 10);

const painInstruction = (parts: string[]): string =>
  parts.length === 0
    ? ""
    : `\n\nPAIN_ALERT: 이 사용자는 최근 ${parts.join(", ")}이(가) 아프다고 기록했습니다. 이 부위를 굽히거나 비틀거나 체중을 싣는 동작(후굴, 깊은 전굴, 비틀기, 해당 부위로 버티는 자세)을 권하지 마세요. 권할 수 있는 것은 휴식, 호흡, 그 부위를 쓰지 않는 가벼운 움직임뿐입니다. 답의 첫머리에서 통증이 있으니 무리하지 말라고 말하세요.`;

const painNotice = (parts: string[]): string =>
  parts.length === 0
    ? ""
    : `\n\n${parts.join(", ")} 통증을 기록하셨어요. 통증이 이어지면 수련을 쉬고 선생님이나 의료진과 먼저 상의해 주세요.`;

// 화면은 마크다운을 그리지 않으므로 굵게 표시 같은 기호를 걷어 낸다
const plain = (t: string): string => t.replace(/\*\*/g, "").replace(/^#+\s*/gm, "").trim();

// 기록 여러 개를 모델에게 줄 글로 바꾼다. 아사나 id 는 이름으로 바꾼다.
// deno-lint-ignore no-explicit-any
const describeRecords = async (admin: any, rows: PracticeRow[]): Promise<string[]> => {
  const ids = Array.from(new Set(rows.flatMap((r) => toArray(r.asanas)))).slice(0, 200);
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data } = await admin.from("asanas").select("id, sanskrit_name_kr").in("id", ids);
    for (const a of (data ?? []) as { id: string; sanskrit_name_kr: string | null }[]) {
      if (a.sanskrit_name_kr) names.set(a.id, a.sanskrit_name_kr);
    }
  }
  return rows.map((r) => {
    const asanaNames = toArray(r.asanas).map((id) => names.get(id)).filter(Boolean).slice(0, 12).join(", ");
    const body = bodyText(r.body_check);
    const memo = (r.memo ?? "").trim().slice(0, 300);
    return [
      r.practice_date,
      asanaNames ? `아사나: ${asanaNames}` : "",
      body ? `몸 상태: ${body}` : "",
      memo ? `메모: ${memo}` : "",
    ].filter(Boolean).join(" / ");
  });
};

const chat = async (
  messages: { role: string; content: string }[],
  maxTokens: number,
  model: string = LLM_MODEL,
): Promise<string> => {
  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: JSON.stringify(
      isReasoningModel(model)
        ? { model, max_completion_tokens: maxTokens + 1500, reasoning_effort: "low", messages }
        : { model, max_tokens: maxTokens, messages },
    ),
  });
  if (!r.ok) throw new Error(`llm failed (${r.status}): ${await r.text()}`);
  const j = await r.json();
  const text = j?.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("empty answer");
  return text;
};

// 코치용: 상위 모델로 답하고, 실패하면 기본 모델로 다시 시도한다. 어떤 모델이 답했는지도 돌려준다.
const coachChat = async (
  messages: { role: string; content: string }[],
  maxTokens: number,
): Promise<{ text: string; model: string }> => {
  try {
    return { text: await chat(messages, maxTokens, COACH_MODEL), model: COACH_MODEL };
  } catch (e) {
    console.warn(`coach model ${COACH_MODEL} failed, falling back:`, e instanceof Error ? e.message : e);
    return { text: await chat(messages, maxTokens, LLM_MODEL), model: LLM_MODEL };
  }
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
  });

const corsHeaders = () => ({
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});

const embed = async (text: string): Promise<number[]> => {
  const r = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: EMBED_MODEL,
      input: text,
    }),
  });
  if (!r.ok) {
    const err = await r.text();
    throw new Error(`embedding failed (${r.status}): ${err}`);
  }
  const j = await r.json();
  const v = j?.data?.[0]?.embedding;
  if (!Array.isArray(v) || v.length !== EMBED_DIM) {
    throw new Error(`unexpected embedding shape: len=${v?.length}`);
  }
  return v;
};

type RetrievedDoc = {
  id: string;
  title: string;
  content: string;
  source_type: string;
  source_id: string;
  similarity: number;
};

const generateAnswer = async (
  question: string,
  docs: RetrievedDoc[],
): Promise<string> => {
  const context = docs
    .map((d, i) => `[${i + 1}] ${d.title}\n${d.content}`)
    .join("\n\n---\n\n");

  const userContent = `QUESTION:\n${question}\n\nCONTEXT:\n${context || "(검색 결과 없음)"}`;

  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      max_tokens: MAX_TOKENS,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
    }),
  });
  if (!r.ok) {
    const err = await r.text();
    throw new Error(`llm failed (${r.status}): ${err}`);
  }
  const j = await r.json();
  const text = j?.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("empty answer");
  return text;
};

const detectSafetyFlags = (question: string, answer: string) => {
  const blob = `${question} ${answer}`.toLowerCase();
  const matched = SAFETY_KEYWORDS.some((k) => blob.includes(k));
  return {
    safety_notice_required: matched,
    should_recommend_teacher: matched,
  };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders() });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", ...corsHeaders() },
    });
  }

  try {
    if (!OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY 환경 변수가 설정되지 않았습니다.");
    }
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error(
        "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 가 필요합니다.",
      );
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) {
      return new Response(JSON.stringify({ error: "unauthenticated" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders() },
      });
    }

    // 사용자 토큰으로 인증된 사용자 조회
    const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: userErr } = await authClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "invalid token" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders() },
      });
    }
    const userId = userData.user.id;

    const body = await req.json();

    // 기록 한마디: 방금 남긴 기록 하나에 대한 짧은 코멘트를 만들어 기록에 저장한다
    if (body?.mode === "record_comment") {
      const recordId = (body?.record_id ?? "").toString();
      if (!recordId) return json({ error: "record_id required" }, 400);
      const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: rec } = await admin
        .from("practice_records")
        .select("id, user_id, practice_date, asanas, memo, body_check")
        .eq("id", recordId)
        .maybeSingle();
      if (!rec || rec.user_id !== userId) return json({ error: "not found" }, 404);
      const { data: before } = await admin
        .from("practice_records")
        .select("id, practice_date, asanas, memo, body_check")
        .eq("user_id", userId)
        .neq("id", recordId)
        .lte("practice_date", rec.practice_date)
        .order("practice_date", { ascending: false })
        .limit(6);
      const lines = await describeRecords(admin, [rec as PracticeRow, ...((before ?? []) as PracticeRow[])]);
      // 이 기록의 통증만 본다 (기록 한마디는 그 날 기록에 대한 말이므로)
      const pains = painParts([rec as PracticeRow], "0000-00-00");
      const { text: raw, model: usedModel } = await coachChat(
        [
          { role: "system", content: RECORD_COMMENT_PROMPT + painInstruction(pains) },
          {
            role: "user",
            content: `TODAY:\n${lines[0]}\n\nBEFORE:\n${lines.slice(1).join("\n") || "(이전 기록 없음)"}`,
          },
        ],
        220,
      );
      const comment = plain(raw) + painNotice(pains);
      await admin
        .from("practice_records")
        .update({ ai_comment: comment.trim(), ai_comment_at: new Date().toISOString() })
        .eq("id", recordId);
      return json({ comment: comment.trim(), model: usedModel });
    }

    // 함께 나누기: 글쓴이가 요청하면 AI 가 첫 댓글을 한 번 단다
    if (body?.mode === "worry_answer") {
      const postId = (body?.post_id ?? "").toString();
      if (!postId) return json({ error: "post_id required" }, 400);
      const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      // 한 번만: 요청 시각을 먼저 찍어 두 번 눌러도 하나만 만들어지게 한다
      const { data: post } = await admin
        .from("worry_posts")
        .update({ ai_requested_at: new Date().toISOString() })
        .eq("id", postId)
        .eq("user_id", userId)
        .eq("is_hidden", false)
        .is("ai_requested_at", null)
        .select("id, body")
        .maybeSingle();
      if (!post) return json({ error: "already requested or not found" }, 409);
      try {
        const { text: raw, model: usedModel } = await coachChat(
          [
            { role: "system", content: WORRY_ANSWER_PROMPT },
            { role: "user", content: post.body as string },
          ],
          COACH_MAX_TOKENS,
        );
        const answer = plain(raw).slice(0, 1000);
        const { data: c, error: cErr } = await admin
          .from("worry_comments")
          .insert({ post_id: postId, user_id: null, body: answer, author_kind: "ai" })
          .select("id")
          .single();
        if (cErr) throw new Error(cErr.message);
        await admin.rpc("worry_bump_comment_count", { p_post_id: postId });
        return json({ comment_id: c.id, model: usedModel });
      } catch (e) {
        // 실패하면 다시 요청할 수 있게 되돌린다
        await admin.from("worry_posts").update({ ai_requested_at: null }).eq("id", postId);
        throw e;
      }
    }

    const coach = body?.coach === true;
    const question = (body?.question ?? "").toString().trim();
    const threadId = body?.thread_id ?? null;
    const sourceTypes: string[] | null = Array.isArray(body?.source_types)
      ? body.source_types
      : null;

    if (!question) {
      return new Response(JSON.stringify({ error: "question required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders() },
      });
    }
    if (question.length > 1000) {
      return new Response(
        JSON.stringify({ error: "question too long (max 1000)" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders() },
        },
      );
    }

    // service role 로 DB 호출 (RPC + INSERT)
    const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 하루 횟수 제한 (한국 시간 자정 기준). 한도는 app_config 의 ai_daily_limit.
    const { data: usage } = await adminClient.rpc("ai_daily_usage", { p_user_id: userId });
    if (usage && typeof usage.limit === "number" && usage.used >= usage.limit) {
      return new Response(
        JSON.stringify({ error: "daily_limit", used: usage.used, limit: usage.limit }),
        { status: 429, headers: { "Content-Type": "application/json", ...corsHeaders() } },
      );
    }

    // 1) 임베딩
    const queryEmbedding = await embed(question);

    // 2) 매칭 검색
    const { data: matches, error: matchErr } = await adminClient.rpc(
      "match_documents",
      {
        query_embedding: queryEmbedding,
        match_threshold: MATCH_THRESHOLD,
        match_count: MATCH_COUNT,
        filter_source_types: sourceTypes,
      },
    );
    if (matchErr) throw new Error(`match_documents: ${matchErr.message}`);

    const docs = (matches ?? []) as RetrievedDoc[];

    // 3) 답변. 코치 모드면 최근 수련 기록과 이 대화의 앞선 문답을 함께 준다.
    let answer: string;
    let usedModel = LLM_MODEL;
    if (coach) {
      const { data: recs } = await adminClient
        .from("practice_records")
        .select("id, practice_date, asanas, memo, body_check")
        .eq("user_id", userId)
        .order("practice_date", { ascending: false })
        .limit(12);
      const recordLines = await describeRecords(adminClient, (recs ?? []) as PracticeRow[]);
      // 최근 2주 안에 아프다고 적은 부위
      const pains = painParts((recs ?? []) as PracticeRow[], daysAgo(14));
      let history: { role: string; content: string }[] = [];
      if (threadId) {
        const { data: prev } = await adminClient
          .from("ai_answer_logs")
          .select("question, answer, created_at")
          .eq("user_id", userId)
          .eq("thread_id", threadId)
          .order("created_at", { ascending: false })
          .limit(3);
        history = ((prev ?? []) as { question: string; answer: string }[])
          .reverse()
          .flatMap((p) => [
            { role: "user", content: p.question },
            { role: "assistant", content: p.answer },
          ]);
      }
      const context = docs.map((d, i) => `[${i + 1}] ${d.title}\n${d.content}`).join("\n\n---\n\n");
      const coached = await coachChat(
        [
          { role: "system", content: COACH_SYSTEM_PROMPT + painInstruction(pains) },
          {
            role: "system",
            content: `MY_RECORDS (최근 순):\n${recordLines.join("\n") || "(아직 수련 기록이 없음)"}\n\nCONTEXT:\n${context || "(검색 결과 없음)"}`,
          },
          ...history,
          { role: "user", content: question },
        ],
        COACH_MAX_TOKENS,
      );
      usedModel = coached.model;
      answer = plain(coached.text) + painNotice(pains);
    } else {
      answer = await generateAnswer(question, docs);
    }

    // 4) 안전 플래그
    const flags = detectSafetyFlags(question, answer);

    // 5) 로깅
    const { data: logRow, error: logErr } = await adminClient
      .from("ai_answer_logs")
      .insert({
        user_id: userId,
        thread_id: threadId,
        question,
        answer,
        retrieved_document_ids: docs.map((d) => d.id),
        related_asana_ids: docs
          .filter((d) => d.source_type === "asana")
          .map((d) => d.source_id),
        related_routine_ids: docs
          .filter((d) => d.source_type === "routine")
          .map((d) => d.source_id),
        safety_notice_required: flags.safety_notice_required,
        should_recommend_teacher: flags.should_recommend_teacher,
      })
      .select("id")
      .single();
    if (logErr) {
      // 로깅 실패해도 답변은 반환
      console.warn("ai_answer_logs insert failed:", logErr.message);
    }

    return new Response(
      JSON.stringify({
        answer,
        sources: docs.map((d) => ({
          id: d.id,
          title: d.title,
          source_type: d.source_type,
          similarity: d.similarity,
        })),
        safety_notice_required: flags.safety_notice_required,
        should_recommend_teacher: flags.should_recommend_teacher,
        log_id: logRow?.id ?? null,
        model: usedModel,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders() },
      },
    );
  } catch (e) {
    console.error("yoga-ask error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : String(e) }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders() },
      },
    );
  }
});
