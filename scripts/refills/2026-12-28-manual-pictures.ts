/**
 * Пополнение 28.12.2026: картиночные задания, собранные вручную
 * (rebus № 221–224, emoji № 147–150, hidden № 172–175, fragment № 83–86,
 * blur № 87–90, logo № 121–124). Детские рисунки не трогаем.
 *
 * Проверки без LLM: checkPictureDraft (ребус читается в ответ, эмодзи есть в
 * Twemoji, файл Commons существует, лицензия свободная, HTTP 200), для
 * логотипов — только PD/CC; повторы ответов среди картиночных заданий банка и
 * по /workspace/tvoyak-refill-1228/pics.txt; стоп-слова (политика, 18+).
 *
 * Как в прогоне 25.12: пачка question_packs на формат + pack_items, затем
 * выкладка в question_bank ВЫКЛЮЧЕННЫМИ (enabled=false).
 *
 *   TSX=/home/box/.npm/_npx/fd45a72a545557e9/node_modules/.bin/tsx
 *   $TSX --conditions=react-server --env-file=.env scripts/refills/2026-12-28-manual-pictures.ts --check
 *   $TSX --conditions=react-server --env-file=.env scripts/refills/2026-12-28-manual-pictures.ts --apply
 */
import { readFileSync, writeFileSync } from "node:fs";
import { commonsImageUrl } from "@/lib/pictures/commons";
import {
  DEFAULT_REVEAL,
  PICTURE_CATEGORY,
  type PictureFormat,
} from "@/lib/pictures/types";
import { checkPictureDraft } from "@/lib/pictures/validate";
import { safetyFlags } from "@/lib/packs/review";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Item = {
  answer: string;
  variants?: string[];
  value: number;
  prompt: string;
  spec: unknown;
  file?: string;
};

const pic = (emoji: string, word: string, extra: Record<string, unknown> = {}) => ({
  t: "pic",
  emoji,
  word,
  ...extra,
});
const txt = (text: string) => ({ t: "txt", text });

const ITEMS: Partial<Record<PictureFormat, Item[]>> = {
  rebus: [
    { answer: "Лисичка", value: 200, prompt: "Ребус № 221. Слово из 7 букв.", spec: { parts: [pic("🦊", "лиса", { cutEnd: 1 }), txt("ИЧКА")] } },
    { answer: "Вишенка", value: 300, prompt: "Ребус № 222. Слово из 7 букв.", spec: { parts: [pic("🍒", "вишня", { cutEnd: 2 }), txt("ЕНКА")] } },
    { answer: "Подарочек", value: 300, prompt: "Ребус № 223. Слово из 9 букв.", spec: { parts: [pic("🎁", "подарок", { cutEnd: 1 }), txt("ЧЕК")] } },
    { answer: "Оленёнок", value: 300, prompt: "Ребус № 224. Слово из 8 букв.", spec: { parts: [pic("🦌", "олень", { cutEnd: 1 }), txt("ЁНОК")] } },
  ],
  emoji: [
    { answer: "Девчата", value: 300, prompt: "Эмодзи-шифр № 147: фильм.", spec: { lines: [["👷‍♀️", "🌲", "🪵"], ["🎸", "🍲", "❤️"]] } },
    { answer: "Геркулес", variants: ["Hercules", "Геракл"], value: 200, prompt: "Эмодзи-шифр № 148: мультфильм.", spec: { lines: [["💪", "⚡", "🏛️"], ["🦁", "🪽", "🐴"]] } },
    { answer: "Карнавальная ночь", value: 300, prompt: "Эмодзи-шифр № 149: фильм.", spec: { lines: [["🎭", "🕛", "🎄"], ["🎶", "🥂", "❄️"]] } },
    { answer: "Гостья из будущего", value: 300, prompt: "Эмодзи-шифр № 150: фильм.", spec: { lines: [["👧", "🚀", "⏳"], ["🏫", "🥛", "🤖"]] } },
  ],
  hidden: [
    { answer: "Кролик", variants: ["Заяц"], value: 200, prompt: "Найди лишнее № 172: что здесь лишнее?", spec: { base: "🐿️", odd: "🐰", cols: 8, rows: 5, seed: 25172 } },
    { answer: "Очки", value: 200, prompt: "Найди лишнее № 173: что здесь лишнее?", spec: { base: "🕶️", odd: "👓", cols: 8, rows: 5, seed: 25173 } },
    { answer: "Пирог", value: 200, prompt: "Найди лишнее № 174: что здесь лишнее?", spec: { base: "🍰", odd: "🥧", cols: 8, rows: 5, seed: 25174 } },
    { answer: "Зонт", value: 200, prompt: "Найди лишнее № 175: что здесь лишнее?", spec: { base: "🌂", odd: "☂️", cols: 8, rows: 5, seed: 25175 } },
  ],
  fragment: [
    { answer: "Замок Химэдзи", variants: ["Химэдзи", "Himeji Castle"], value: 400, prompt: "По фрагменту № 83: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 25083 }, file: "Himeji castle in may 2015.jpg" },
    { answer: "Моаи", variants: ["Статуи Моаи", "Moai"], value: 300, prompt: "По фрагменту № 84: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 25084 }, file: "Ahu Tongariki.jpg" },
    { answer: "Улуру", variants: ["Айерс-Рок", "Uluru", "Ayers Rock"], value: 300, prompt: "По фрагменту № 85: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 25085 }, file: "Uluru, Northern Territory, Australia.jpg" },
    { answer: "Екатерининский дворец", variants: ["Царскосельский дворец", "Catherine Palace"], value: 300, prompt: "По фрагменту № 86: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 25086 }, file: "Catherine Palace in Tsarskoe Selo.jpg" },
  ],
  blur: [
    { answer: "Лось", value: 200, prompt: "Размытое фото № 87: животное.", spec: { effect: "blur" }, file: "Alces alces (juvenile).jpg" },
    { answer: "Гепард", variants: ["Cheetah"], value: 300, prompt: "Размытое фото № 88: животное.", spec: { effect: "blur" }, file: "Cheetah Kruger.jpg" },
    { answer: "Корова", value: 100, prompt: "Размытое фото № 89: животное.", spec: { effect: "blur" }, file: "Holstein cow.jpg" },
    { answer: "Ягуар", variants: ["Jaguar"], value: 300, prompt: "Размытое фото № 90: животное.", spec: { effect: "blur" }, file: "Jaguar head shot.jpg" },
  ],
  logo: [
    { answer: "Notion", variants: ["Ноушен", "Ноушн"], value: 400, prompt: "Логотип № 121: программа для заметок.", spec: { effect: "blur", background: "#ffffff" }, file: "Notion-logo.svg" },
    { answer: "OBS Studio", variants: ["OBS", "ОБС"], value: 500, prompt: "Логотип № 122: программа для трансляций.", spec: { effect: "blur", background: "#ffffff" }, file: "OBS Studio Logo.svg" },
    { answer: "WordPress", variants: ["Вордпресс"], value: 300, prompt: "Логотип № 123: система для сайтов.", spec: { effect: "blur", background: "#ffffff" }, file: "WordPress logo.svg" },
    { answer: "Arduino", variants: ["Ардуино"], value: 400, prompt: "Логотип № 124: электроника.", spec: { effect: "blur", background: "#ffffff" }, file: "Arduino Logo.svg" },
  ],
};

const norm = (s: string) =>
  s.toLocaleLowerCase("ru-RU").replaceAll("ё", "е").replace(/[^a-zа-я0-9]/g, "");

const PD_CC = /^(public domain|pd\b|pd-|cc0|cc[ -]?by)/i;

async function main() {
  const apply = process.argv.includes("--apply");
  const supabase = getServiceSupabase();
  type Row = { category: string; prompt: string; answer: string; variants: string[] | null; picture: string | null; picture_spec: { seed?: number } | null };
  const bank: Row[] = [];
  for (let o = 0; ; o += 1000) {
    const { data, error } = await supabase
      .from("question_bank")
      .select("category, prompt, answer, variants, picture, picture_spec")
      .order("id")
      .range(o, o + 999);
    if (error) throw new Error(error.message);
    bank.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
  const picsTxt = new Set(readFileSync("/workspace/tvoyak-refill-1228/pics.txt", "utf8").split(/[;\n]/).map((s) => norm(s.replace(/\(off\)/g, "").replace(/^##\s*\S+/, ""))).filter(Boolean));
  const picAnswers = new Map<string, string[]>();
  const seeds = new Set<number>();
  for (const r of bank.filter((r) => r.picture)) {
    for (const a of [r.answer, ...(r.variants ?? [])]) {
      const k = norm(a);
      picAnswers.set(k, [...(picAnswers.get(k) ?? []), `${r.picture}:${r.answer}`]);
    }
    const s = r.picture_spec?.seed;
    if (typeof s === "number") seeds.add(s);
  }
  const prompts = new Set(bank.map((r) => `${r.category}|${r.prompt}`));

  const formats = Object.keys(ITEMS) as PictureFormat[];
  const prepared: Record<string, Record<string, unknown>[]> = {};
  let bad = 0;
  const seen = new Set<string>();
  for (const format of formats) {
    prepared[format] = [];
    for (const item of ITEMS[format] ?? []) {
      const draft = {
        category: PICTURE_CATEGORY[format],
        prompt: item.prompt,
        answer: item.answer,
        variants: item.variants ?? [],
        value: item.value,
        kind: "image" as const,
        curtain: false,
        picture: format,
        picture_spec: item.spec,
        image_url: item.file ? commonsImageUrl(item.file) : null,
        reveal_seconds: DEFAULT_REVEAL[format],
      };
      const problems: string[] = [];
      const checked = await checkPictureDraft(draft as never);
      problems.push(...checked.problems);
      const flags = safetyFlags(`${item.prompt} ${item.answer} ${(item.variants ?? []).join(" ")}`);
      if (flags.length) problems.push("стоп-слова: " + flags.join(","));
      for (const a of [item.answer, ...(item.variants ?? [])]) {
        const k = norm(a);
        if (picAnswers.has(k)) problems.push(`повтор картиночного ответа «${a}»: ${picAnswers.get(k)!.join(", ")}`);
        if (picsTxt.has(k)) problems.push(`«${a}» есть в pics.txt`);
      }
      const sk = `${format}|${norm(item.answer)}`;
      if (seen.has(sk)) problems.push("повтор внутри порции");
      seen.add(sk);
      if (prompts.has(`${draft.category}|${draft.prompt}`)) problems.push("такой вопрос уже есть в банке");
      const seed = (item.spec as { seed?: number }).seed;
      if (typeof seed === "number" && seeds.has(seed)) problems.push(`seed ${seed} занят`);
      const lic = (checked.draft as { image_license?: string | null }).image_license ?? "";
      if (format === "logo" && !PD_CC.test(lic.trim())) problems.push(`логотип: лицензия «${lic}» не PD/CC`);
      if (problems.length) bad++;
      console.log(format, item.prompt, "=>", item.answer, "|", lic || "-", "|", problems.length ? "ПРОБЛЕМЫ: " + problems.join("; ") : "ok");
      const d = checked.draft as Record<string, unknown>;
      prepared[format].push({
        category: draft.category,
        prompt: draft.prompt,
        answer: draft.answer,
        variants: draft.variants,
        value: draft.value,
        kind: "image",
        curtain: false,
        picture: format,
        picture_spec: item.spec,
        image_url: d.image_url ?? null,
        reveal_seconds: (d.reveal_seconds as number) || null,
        image_credit: d.image_credit ?? null,
        image_license: d.image_license ?? null,
        image_page: d.image_page ?? null,
      });
    }
  }
  console.log(`банк: ${bank.length} строк; проблемных черновиков: ${bad}`);
  writeFileSync("scripts/refills/2026-12-28-manual-pictures.prepared.json", JSON.stringify(prepared, null, 1));
  if (!apply) return;
  if (bad) throw new Error("есть проблемные черновики — не вставляю");

  const result: Record<string, { pack: string; n: number }> = {};
  for (const format of formats) {
    const rows = prepared[format];
    const { data: pack, error } = await supabase
      .from("question_packs")
      .insert({ status: "reviewing", source_notes: `Пополнение 28.12.2026 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}` })
      .select("id")
      .single();
    if (error || !pack) throw new Error(error?.message ?? "pack_insert");
    const packId = pack.id as string;
    const { error: itemErr } = await supabase.from("pack_items").insert(rows.map((r) => ({ ...r, pack_id: packId, status: "approved" })));
    if (itemErr) throw new Error(itemErr.message);
    const { error: bankErr } = await supabase
      .from("question_bank")
      .upsert(rows.map((r) => ({ ...r, pack_id: packId, enabled: false })), { onConflict: "category,prompt", ignoreDuplicates: true });
    if (bankErr) throw new Error(bankErr.message);
    await supabase.from("question_packs").update({ status: "approved" }).eq("id", packId);
    result[format] = { pack: packId, n: rows.length };
    console.log(`${format}: pack ${packId}, в банк выключенными +${rows.length}`);
  }
  writeFileSync("scripts/refills/2026-12-28-manual-pictures.result.json", JSON.stringify(result, null, 1));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
