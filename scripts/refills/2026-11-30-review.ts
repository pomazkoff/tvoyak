/**
 * Пополнение 30.11.2026 — ручная вычитка черновиков grow-bank поверх LLM-ревью.
 *
 * 1) Новые категории «Фэнтези» и «Фитнес и ЗОЖ» (темы добавлены в grow-bank.ts):
 *      GROW_ONLY="Фэнтези,Фитнес и ЗОЖ" GROW_ADD=16 \
 *        npx tsx --conditions=react-server scripts/grow-bank.ts
 * 2) Тренды: GROW_ONLY="Кино,Сериалы,Игры,Чарты,YouTube" GROW_ADD=6 (тот же запуск).
 *
 * Убираем дубли банка (дедупликация по ответу не ловит пересечения с другими
 * темами), неточности и советы про питание; правим формулировки и номиналы.
 * В банк (и в выбор тем) вопросы попадут только после «Принять в пул» на /admin.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-11-30-review.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

const NEW_CATS = "67d62d92-0fa1-41aa-ae8f-8377db50caa4";
const TRENDS = "7972417c-54aa-4c4b-a6fc-fe0c9e7abab5";
const TRENDS_YT = "1977d66c-1c99-42ae-bff7-0de7b89104b9";

const NOTES: Record<string, string> = {
  [NEW_CATS]: "Новые категории 30.11.2026 — «Фэнтези» и «Фитнес и ЗОЖ» (черновики, ручная вычитка)",
};

type Fix = {
  pack: string;
  category: string;
  answer: string;
  reject?: string;
  prompt?: string;
  value?: number;
  newAnswer?: string;
  variants?: string[];
};

const FIXES: Fix[] = [
  // «Фэнтези»
  { pack: NEW_CATS, category: "Фэнтези", answer: "Кобольд", reject: "неверно: человек-ящер в D&D — ящеролюд (lizardfolk), а не кобольд" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Генри Кавилл", reject: "дубль банка (Сериалы: Геральт — Генри Кавилл)" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Мартин", reject: "дубль банка (Книги: автор «Песни льда и огня»)" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Вестерос", reject: "дубль банка (Книги: материк Семи королевств)" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Старки", value: 200, prompt: "Какой дом в «Игре престолов» известен девизом «Зима близко» и гербом с лютоволком?" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Нарния", value: 200, prompt: "Как называется волшебная страна, в которую дети попадают через платяной шкаф в книгах Клайва Льюиса?" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Единорог", prompt: "Какое волшебное существо, похожее на белую лошадь с рогом, в «Гарри Поттере» символизирует чистоту и невинность, а его кровь продлевает жизнь?" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Кольцо", prompt: "Какой предмет, выкованный Сауроном, — центральный артефакт «Властелина колец»?" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Экспеллиармус", value: 300, prompt: "Каким заклинанием в «Гарри Поттере» обезоруживают противника?" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Гэндальф", value: 200, prompt: "Какой волшебник в «Хоббите» уговаривает Бильбо Бэггинса отправиться в путешествие с гномами?" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Таргариены", value: 200, prompt: "Какой королевский дом драконьих всадников — главный в сериале «Дом дракона»?" },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Бузинная", value: 400, newAnswer: "Бузинная палочка", variants: ["Бузинная", "Старшая палочка", "Палочка смерти"] },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Минас Тирит", value: 400 },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Синдарин", value: 500, prompt: "Назовите любой из эльфийских языков, которые придумал для своих книг Толкин.", variants: ["Квенья"] },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Вигго Мортенсен", value: 300, variants: ["Мортенсен", "Viggo Mortensen"] },
  { pack: NEW_CATS, category: "Фэнтези", answer: "Голлум", value: 100, prompt: "Какой персонаж «Властелина колец» постоянно повторяет «Моя прелесть!»?" },
  // «Фитнес и ЗОЖ»
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Боксфит", reject: "сомнительный факт («разработан в Австралии»), спорное название" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Голодание", reject: "оздоровительный совет про питание («дать организму отдохнуть») — вне правил темы" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Сайклинг", value: 300, prompt: "Как называется групповая тренировка на велотренажёрах под энергичную музыку, имитирующая езду по пересечённой местности?", variants: ["Спиннинг", "Сайкл", "Cycling"] },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Бёрпи", value: 200, prompt: "Как называется упражнение-связка из приседа, упора лёжа (с отжиманием) и прыжка вверх?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Табата", value: 400, prompt: "Как называется интервальный протокол японского учёного: 20 секунд максимальной нагрузки, 10 секунд отдыха, 8 раундов?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Кроссфит", value: 300, prompt: "Как называется популярная система тренировок, которая сочетает гимнастику, тяжёлую атлетику и кардио, а занимаются ей в «боксах»?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "БЖУ", value: 200, prompt: "Какой аббревиатурой из трёх букв обозначают соотношение белков, жиров и углеводов в рационе?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Фитнес-браслет", prompt: "Как называется недорогой гаджет на запястье без полноценного экрана умных часов, который считает шаги, пульс и сон?", variants: ["Фитнес браслет", "Смарт-браслет", "Смарт браслет", "Фитнес-трекер", "Фитнес трекер"] },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Гейнер", value: 500, prompt: "Как называется смесь спортивного питания из белков и большого количества углеводов, которую берут для набора массы?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Пульс", value: 100, prompt: "Какой показатель — число ударов сердца в минуту — смотрят на умных часах, чтобы контролировать интенсивность тренировки?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Google Fit", prompt: "Как называется приложение Google для учёта шагов, активности и «баллов кардиотренировок»?", variants: ["Гугл Фит"] },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Обезвоживание", value: 200, prompt: "Как называется состояние, когда организму не хватает воды, — поэтому на тренировке советуют пить?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "BCAA", value: 500, prompt: "Как называется спортивная добавка из трёх незаменимых аминокислот с разветвлённой цепью — лейцина, изолейцина и валина?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Йога", value: 100, prompt: "Какая практика родом из Индии сочетает позы-асаны, дыхательные упражнения и медитацию?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "Марафон", value: 200, prompt: "Как называется забег на 42 километра 195 метров, который собирает тысячи участников в больших городах?" },
  { pack: NEW_CATS, category: "Фитнес и ЗОЖ", answer: "HIIT", prompt: "Какой аббревиатурой (из английских слов) называют высокоинтенсивные интервальные тренировки?" },
  // Тренды (grow-bank)
  { pack: TRENDS, category: "Кино", answer: "Готэм", reject: "дубль банка (Супергерои: город Бэтмена)" },
  { pack: TRENDS, category: "Кино", answer: "Уэс Андерсон", value: 400, variants: ["Андерсон", "Wes Anderson"] },
  { pack: TRENDS, category: "Кино", answer: "Семь", value: 400, prompt: "Как называется триллер Дэвида Финчера 1995 года, где детективы Брэд Питт и Морган Фриман расследуют убийства по мотивам смертных грехов?", variants: ["Se7en", "Seven", "7"] },
  { pack: TRENDS, category: "Кино", answer: "Бри Ларсон", value: 400 },
  { pack: TRENDS, category: "Сериалы", answer: "Настоящий детектив", value: 400, prompt: "В каком сериале HBO детективы Раст Коул (Мэттью Макконахи) и Марти Харт (Вуди Харрельсон) расследуют дело в Луизиане?", variants: ["True Detective"] },
  { pack: TRENDS_YT, category: "YouTube", answer: "Видфест", reject: "размыто: под описание подходит и VidCon" },
  { pack: TRENDS_YT, category: "YouTube", answer: "2006", value: 300, variants: ["В 2006", "2006 год"] },
];

async function main() {
  const supabase = getServiceSupabase();
  const packs = [...new Set(FIXES.map((fix) => fix.pack))];
  const { data: items, error } = await supabase
    .from("pack_items")
    .select("id, pack_id, category, prompt, answer, status")
    .in("pack_id", packs);
  if (error || !items) throw new Error(error?.message ?? "items");
  for (const fix of FIXES) {
    const item = items.find(
      (row) => row.pack_id === fix.pack && row.category === fix.category && row.answer === fix.answer && row.status === "draft",
    );
    if (!item) {
      console.log("skip (нет черновика):", fix.category, fix.answer);
      continue;
    }
    if (fix.reject) {
      await supabase.from("pack_items").update({ status: "rejected" }).eq("id", item.id);
      await supabase.from("pack_reviews").insert({
        pack_id: fix.pack,
        item_id: item.id,
        pass: "fact",
        status: "failed",
        notes: `ручная вычитка 30.11: ${fix.reject}`,
      });
      console.log("rejected:", fix.answer, "—", fix.reject);
      continue;
    }
    const patch: Record<string, unknown> = {};
    if (fix.prompt) patch.prompt = fix.prompt;
    if (fix.value) patch.value = fix.value;
    if (fix.newAnswer) patch.answer = fix.newAnswer;
    if (fix.variants) patch.variants = fix.variants;
    await supabase.from("pack_items").update(patch).eq("id", item.id);
    console.log("edited:", fix.answer, Object.keys(patch).join(","));
  }
  for (const [pack, notes] of Object.entries(NOTES))
    await supabase.from("question_packs").update({ source_notes: notes }).eq("id", pack);
  const { data: left } = await supabase.from("pack_items").select("category").in("pack_id", packs).eq("status", "draft");
  const count: Record<string, number> = {};
  for (const row of left ?? []) count[row.category] = (count[row.category] ?? 0) + 1;
  console.log("черновиков осталось:", count);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
