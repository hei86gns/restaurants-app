/**
 * 食べログのお店ページのURLを見つけたり、ページの中身から店情報を取り出したりする。
 *
 * 食べログのページには、検索エンジン向けに整理された店情報（JSON-LD という形式）が
 * 埋め込まれているので、それを読めば店名・住所・ジャンルなどがほぼ正確に取れる。
 */

export type TabelogInfo = {
  /** 共有しやすい、きれいな形の食べログURL */
  url: string;
  name: string;
  address: string;
  genres: string[];
  phone: string;
  /** 営業時間・定休日（見つからなければ空文字） */
  hours: string;
};

/**
 * 文字列の中から食べログのお店ページのURLを見つけ、PC版のきれいな形にそろえる。
 * 例: https://s.tabelog.com/tokyo/A1301/A130101/13061116/dtlrvwlst/?xx
 *   → https://tabelog.com/tokyo/A1301/A130101/13061116/
 *
 * 食べログ以外のURLは受け付けず null を返す（サーバーが変な場所を読みに行かないように）。
 */
export function normalizeTabelogUrl(input: string): string | null {
  const match = input.match(
    /https?:\/\/(?:s\.)?tabelog\.com\/([a-z]+)\/(A\d{4})\/(A\d{6})\/(\d{6,10})(?=[/?#\s　]|$)/i
  );
  if (!match) return null;
  const [, pref, area1, area2, id] = match;
  return `https://tabelog.com/${pref.toLowerCase()}/${area1.toUpperCase()}/${area2.toUpperCase()}/${id}/`;
}

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : null;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** HTMLの中にある JSON-LD をすべて取り出す */
function readJsonLd(html: string): JsonObject[] {
  const blocks = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  const items: JsonObject[] = [];
  for (const [, body] of blocks) {
    try {
      const data: unknown = JSON.parse(body);
      for (const item of Array.isArray(data) ? data : [data]) {
        const obj = asObject(item);
        if (obj) items.push(obj);
      }
    } catch {
      // 壊れたブロックは読み飛ばす
    }
  }
  return items;
}

/** HTMLタグを取り除いて普通の文章にする */
function stripTags(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\t/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** よくある質問（FAQ）欄から営業時間・定休日の答えを探す */
function findHours(items: JsonObject[]): string {
  for (const item of items) {
    if (item["@type"] !== "FAQPage" || !Array.isArray(item.mainEntity)) continue;
    for (const q of item.mainEntity) {
      const question = asObject(q);
      if (!question || !asString(question.name).includes("営業時間")) continue;
      const answer = asString(asObject(question.acceptedAnswer)?.text);
      // 末尾の「お店情報を見る」リンクは不要なので落とす
      const text = stripTags(answer.replace(/<p>\s*<a[\s\S]*$/i, ""));
      return text.slice(0, 600);
    }
  }
  return "";
}

/** 食べログのページのHTMLから店情報を取り出す。お店のページでなければ null */
export function parseTabelogHtml(html: string, url: string): TabelogInfo | null {
  const items = readJsonLd(html);
  const shop = items.find((i) => i["@type"] === "Restaurant");
  if (!shop) return null;

  const name = asString(shop.name);
  if (!name) return null;

  const addr = asObject(shop.address);
  const address = addr
    ? [addr.addressRegion, addr.addressLocality, addr.streetAddress]
        .map(asString)
        .join("")
    : "";

  const genres = asString(shop.servesCuisine)
    .split(/[、,，]/)
    .map((g) => g.trim())
    .filter(Boolean)
    .slice(0, 6);

  return {
    url,
    name,
    address,
    genres,
    phone: asString(shop.telephone),
    hours: findHours(items),
  };
}

export type TabelogShareText = {
  url: string;
  name: string;
  address: string;
  phone: string;
  genres: string[];
};

const PHONE = /^(?:TEL[:：]?\s*)?0\d{1,4}-\d{1,4}-\d{3,4}$/i;

/**
 * 食べログの「共有」→「コピー」で取れる文章から店情報を取り出す。
 * 食べログはサーバーからの読み込みを断るので、ページは読みに行かず文章だけを使う。
 *
 * 例:
 *   茶屋町 鶏と点心と町中華 梅田
 *   050-5597-0453
 *   大阪府大阪市北区茶屋町13-10
 *   https://tabelog.com/osaka/A2701/A270101/27140647/
 *
 * PC版の共有では「店名 (梅田/中華料理) - 食べログ」の形になることもあるので、それにも対応する。
 * 食べログのURLが含まれていなければ null。
 */
export function parseTabelogShareText(text: string): TabelogShareText | null {
  const url = normalizeTabelogUrl(text);
  if (!url) return null;

  // URLは取り除いてから1行ずつ見る（「店名 - 食べログ URL」のように同じ行に並ぶことがある）
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/https?:\/\/\S+/g, "").trim())
    .filter(Boolean);

  let name = "";
  let phone = "";
  let address = "";
  let genres: string[] = [];

  for (const line of lines) {
    if (PHONE.test(line)) {
      phone ||= line.replace(/^TEL[:：]?\s*/i, "");
      continue;
    }
    if (!address && /^(北海道|東京都|京都府|大阪府|.{2,3}県)/.test(line)) {
      address = line.replace(/^〒?\s*\d{3}-?\d{4}\s*/, "");
      continue;
    }
    // 「店名 (エリア/ジャンル) - 食べログ」の形
    const titled = line.match(/^(.+?)\s*[(（]([^/／)）]+)[/／]([^)）]+)[)）]\s*[-－|｜]\s*食べログ/);
    if (titled) {
      name ||= titled[1].trim();
      genres = titled[3].split(/[、,，・]/).map((g) => g.trim()).filter(Boolean);
      continue;
    }
    const plain = line.replace(/\s*[-－|｜]\s*食べログ$/, "").trim();
    if (!name && plain && plain !== "食べログ" && plain.length <= 40) name = plain;
  }

  return { url, name, address, phone, genres };
}
