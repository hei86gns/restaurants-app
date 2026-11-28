import { RestaurantForm } from "@/components/RestaurantForm";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/**
 * iPhoneのショートカット（共有メニュー）から
 *   /restaurants/new?text=<スクショから抜き出した文字>&ig=<インスタのURL>
 * の形で開かれると、その内容で自動入力する。
 */
export default async function NewRestaurantPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const initialText = firstParam(params.text);
  const initialInstagramUrl = firstParam(params.ig);

  return (
    <div>
      <h1 className="mb-1 font-bold text-2xl text-ink">お店を追加</h1>
      <p className="mb-5 text-[13px] text-ink-soft">
        店名だけでも登録できます。あとから編集できます。
      </p>
      <RestaurantForm
        initialText={initialText}
        initialInstagramUrl={initialInstagramUrl}
      />
    </div>
  );
}
