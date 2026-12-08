/**
 * 食べログのお店ページのURLや、「共有」→「コピー」の文章から店情報を取り出す。
 * （食べログはサーバーからの読み込みを断るので、ページそのものは読みに行かない）
 */

/**
 * 文字列の中から食べログのお店ページのURLを見つけ、PC版のきれいな形にそろえる。
 * 例: https://s.tabelog.com/tokyo/A1301/A130101/13061116/dtlrvwlst/?xx
 *   → https://tabelog.com/tokyo/A1301/A130101/13061116/
 *
 * 食べログ以外のURLは受け付けず null を返す（危険なURLを保存しないように）。
 */
export function normalizeTabelogUrl(input: string): string | null {
  const match = input.match(
    /https?:\/\/(?:s\.)?tabelog\.com\/([a-z]+)\/(A\d{4})\/(A\d{6})\/(\d{6,10})(?=[/?#\s　]|$)/i
  );
  if (!match) return null;
  const [, pref, area1, area2, id] = match;
  return `https://tabelog.com/${pref.toLowerCase()}/${area1.toUpperCase()}/${area2.toUpperCase()}/${id}/`;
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
