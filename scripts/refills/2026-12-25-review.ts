/**
 * Пополнение 25.12.2026 — ручная вычитка черновиков поверх LLM-ревью
 * (gpt-4.1-mini массово ставит ложные «утечки»). Дубли по мнению проверки
 * повторов («Человек-паук», «Фёдор Бондарчук», «Дэвид Финчер», «Нойшванштайн»)
 * оставлены отклонёнными. Факты восстановленных вручную сверены с источниками
 * из шапки trend-texts.ts.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-25-review.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

const PACK = {
  "rebus": "754b19e9-828e-4cf7-935a-2e100b3ee445",
  "emoji": "7737eed1-0e4c-4093-ad14-76cdb755f4f3",
  "hidden": "222d6cb9-fcc4-46f2-8dbd-ac1b3b573335",
  "fragment": "0ebb6d01-44c9-4de7-8b3e-7fe91a70352f",
  "blur": "f45a75c1-f52d-497f-88f8-b5ac27612440",
  "logo": "7f5c1920-ece3-4284-809f-69575ec63031",
  "texts": "3defb1ae-aac6-434c-9a4e-b0e757d03df1",
  "music": "eb7274e7-b443-4516-bf94-7733d984090b",
  "video": "6e3c9676-aef4-4bd3-bd15-3da3ab795220",
  "newcats": "b9d37a81-7c16-429d-b128-b0c8bbab52e4"
} as const;

type Fix = { pack: string; category: string; answer: string; restore: string; prompt?: string };

const LEAK = "ручная проверка: ложная «утечка» LLM — ответа в тексте вопроса нет";
const S_COMMONS = "ручная проверка: имя файла Commons — не утечка, лицензия свободная, 200";

const group = (pack: string, category: string, answers: string[], restore = LEAK): Fix[] =>
  answers.map((answer) => ({ pack, category, answer, restore }));

const FIXES: Fix[] = [
  ...group(PACK.texts, "Кино", ["Евгений Миронов", "Руссо", "Марина Кравец"]),
  ...group(PACK.texts, "Артисты", ["KATSEYE", "End of Beginning", "Руки Вверх"]),
  ...group(PACK.texts, "Русский рэп", ["Slaang"]),
  ...group(PACK.texts, "Шахматы", ["Жавохир Синдаров", "Женева"]),
  ...group(PACK.texts, "Слова и сленг", ["Иишка"]),
  ...group(PACK.texts, "Спорт", ["Ванкувер Уайткэпс"]),
  ...group(PACK.texts, "Игры", ["Disco Elysium", "Path of Exile 2"]),
  ...group(PACK.music, "Чарты", ["MACAN"]),
  ...group(PACK.video, "Трейлеры", ["Хоттабыч", "Чебурашка 3", "Волшебник Изумрудного города. Великий и Ужасный", "Приключения Клиффа Бута", "GTA VI"]),
  ...group(PACK.newcats, "Формула-1", ["Монако", "Пит-стоп", "Клетчатый", "Льюис Хэмилтон", "Halo", "Кими Антонелли", "Поул-позиция", "McLaren", "Cadillac", "Кими Райкконен"]),
  { pack: PACK.newcats, category: "Формула-1", answer: "Drive to Survive", restore: "ручная правка: убрана подсказка «Drive to …» из вопроса",
    prompt: "Как называется документальный сериал Netflix о закулисье чемпионата, выходящий с 2019 года?" },
  ...group(PACK.newcats, "Дорамы", ["Ли Джон Джэ", "Гоблин", "Итхэвон класс", "Человек со звезды", "Мы все мертвы", "Мальчики краше цветов", "The Glory", "Королевство"]),
  { pack: PACK.newcats, category: "Дорамы", answer: "У Ён У", restore: "ручная правка формулировки",
    prompt: "Как зовут героиню дорамы — юристку с расстройством аутистического спектра, обожающую китов?" },
  { pack: PACK.newcats, category: "Дорамы", answer: "Кон Ю", restore: "ручная правка формулировки и факта" },
  ...group(PACK.emoji, "Эмодзи-шифр", ["Великий Гэтсби"]),
  ...group(PACK.hidden, "Найди лишнее", ["Подарок", "Мандарин"]),
  ...group(PACK.fragment, "По фрагменту", ["Храм Василия Блаженного", "Сиднейская опера"], S_COMMONS),
];

async function main() {
  const sb = getServiceSupabase();
  // Jingle Bell Rock уже есть музыкальным вопросом — текстовый не берём.
  await sb.from("pack_items").update({ status: "rejected" }).eq("pack_id", PACK.texts).eq("answer", "Jingle Bell Rock");
  // «Кон Ю» не должен называть «Гоблина» — это ответ соседнего вопроса.
  await sb.from("pack_items").update({ prompt: "Какой актёр сыграл отца в фильме «Поезд в Пусан» и «вербовщика», предлагающего сыграть в ттакджи, в «Игре в кальмара»?" }).eq("pack_id", PACK.newcats).eq("answer", "Кон Ю");
  await sb.from("pack_items").update({ answer: "Слава", variants: ["The Glory"] }).eq("pack_id", PACK.newcats).eq("answer", "The Glory");
  let applied = 0;
  for (const fix of FIXES) {
    const { data: rows } = await sb.from("pack_items").select("id,status").eq("pack_id", fix.pack).eq("category", fix.category).eq("answer", fix.answer);
    const row = rows?.[0];
    if (!row) { console.log("NOT FOUND:", fix.category, fix.answer); continue; }
    if (row.status !== "rejected") continue;
    const patch: Record<string, unknown> = { status: "draft" };
    if (fix.prompt) patch.prompt = fix.prompt;
    const { error } = await sb.from("pack_items").update(patch).eq("id", row.id);
    if (error) throw new Error(error.message);
    await sb.from("pack_reviews").insert({ pack_id: fix.pack, item_id: row.id, pass: "manual", status: "passed", notes: fix.restore });
    applied++;
  }
  await sb.from("question_packs").update({ status: "ready", error: null }).in("id", Object.values(PACK));
  console.log("Applied fixes:", applied + "/" + FIXES.length);
}

main().catch((e) => { console.error(e); process.exit(1); });
