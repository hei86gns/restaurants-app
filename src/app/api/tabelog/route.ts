import { createClient } from "@supabase/supabase-js";
import { normalizeTabelogUrl, parseTabelogHtml } from "@/lib/tabelog";

/**
 * GET /api/tabelog?url=<食べログのお店のURL>
 *
 * ブラウザからは直接よそのサイトを読めないので、サーバーが代わりに
 * 食べログのページを読みに行き、店情報だけを返す。
 *
 * - ログイン中のユーザーだけが使える（誰でも使える中継役にならないように）
 * - 読みに行けるのは食べログのお店ページだけ
 */

// ブラウザからのアクセスに見せる（サーバー用の名前だと断られることがあるため）
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

function error(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

async function isLoggedIn(request: Request): Promise<boolean> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false } }
  );
  const { data, error } = await supabase.auth.getUser(token);
  return !error && !!data.user;
}

export async function GET(request: Request) {
  if (!(await isLoggedIn(request))) {
    return error("ログインしてから使ってください。", 401);
  }

  const raw = new URL(request.url).searchParams.get("url") ?? "";
  const url = normalizeTabelogUrl(raw);
  if (!url) {
    return error("食べログのお店ページのURLではありません。", 400);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, "Accept-Language": "ja" },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch {
    return error("食べログに接続できませんでした。時間をおいて試してください。", 502);
  }

  // 転送された先が食べログ以外なら読まない
  if (!/^https:\/\/(s\.)?tabelog\.com\//.test(res.url)) {
    return error("食べログのページを読み込めませんでした。", 502);
  }
  if (!res.ok) {
    return error(
      res.status === 404
        ? "お店のページが見つかりませんでした（閉店した可能性があります）。"
        : `食べログのページを読み込めませんでした（${res.status}）。`,
      502
    );
  }

  const info = parseTabelogHtml(await res.text(), url);
  if (!info) {
    return error("ページから店情報を読み取れませんでした。", 422);
  }
  return Response.json(info);
}
