"use client";

import { useState } from "react";
import type { Restaurant } from "@/lib/types";

/** 共有に使うリンク。食べログ → Googleマップ → 公式サイト → インスタ の順に選ぶ */
export function pickShareUrl(r: Restaurant): string | null {
  return r.tabelog_url || r.google_maps_url || r.website_url || r.instagram_url || null;
}

/**
 * お店のリンクを人に送るボタン。
 * iPhone では LINE やメッセージなどを選べる「共有」画面が開く。
 * 共有画面が使えないブラウザでは、リンクをコピーする。
 */
export function ShareButton({ restaurant }: { restaurant: Restaurant }) {
  const [notice, setNotice] = useState("");
  const url = pickShareUrl(restaurant);
  if (!url) return null;

  const detail = [restaurant.area, restaurant.genre.slice(0, 2).join("・")]
    .filter(Boolean)
    .join(" / ");
  const text = detail ? `${restaurant.name}（${detail}）` : restaurant.name;

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: restaurant.name, text, url: url! });
      } catch {
        // 共有画面を閉じただけなので何もしない
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setNotice("リンクをコピーしました。LINEなどに貼り付けて送れます。");
    } catch {
      setNotice("コピーできませんでした。");
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={share}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue py-3.5 text-[14px] font-bold text-white shadow-card transition-colors hover:bg-blue-dark"
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 3v12" />
          <path d="m7 8 5-5 5 5" />
          <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
        </svg>
        このお店を共有
      </button>
      {notice && <p className="mt-1.5 text-center text-[12px] text-ink-soft">{notice}</p>}
    </div>
  );
}
