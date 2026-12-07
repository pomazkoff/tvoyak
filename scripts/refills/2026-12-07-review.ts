/**
 * Пополнение 07.12.2026 — ручная вычитка черновиков поверх LLM-ревью.
 *
 * 1) Новые категории «Стендап и юмор» и «Новый год» (темы добавлены в grow-bank.ts):
 *      GROW_ONLY="Стендап и юмор,Новый год" GROW_ADD=20 \
 *        npx tsx --conditions=react-server scripts/grow-bank.ts
 * 2) Тренды: GROW_ONLY="Кино,Сериалы,Игры,Чарты,YouTube,Мемы,Блогеры" GROW_ADD=5.
 * 3) Ручные тренд-вопросы scripts/refills/2026-12-07-trend-texts.ts.
 *
 * Запуски шли с OPENROUTER_MODEL=google/gemini-3.6-flash. Факт-чекер не знает событий
 * 2026 года и отбраковал проверенные вручную свежие факты — такие вопросы возвращаем
 * в черновики (restore) с источником в pack_reviews. Дубли банка (тот же вопрос в другой
 * теме), сомнительные факты и утечки — отклоняем или правим формулировку.
 * В банк (и в выбор тем) вопросы попадут только после «Принять в пул» на /admin.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-07-review.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

const NEW_CATS = "7b4b57a1-3ed7-491d-8589-a02270af7138";
const KINO = "2c54643d-df01-4335-b85a-b21701a4b71d";
const GAMES = "9294912e-5ed7-49ec-8400-12a1943e9cf7";
const CHARTS = "bac6e87f-8c85-45f0-8008-860da84ea7ec";
const MANUAL = "b6dd703d-b3b4-4bd5-894f-fb145857b259";
const MANUAL_MEDIA = "f6f8f756-691c-4b49-be2d-0fff9f9d0d77";

const NOTES: Record<string, string> = {
  [NEW_CATS]: "Новые категории 07.12.2026 — «Стендап и юмор» и «Новый год» (черновики, ручная вычитка)",
};

type Fix = {
  pack: string;
  category: string;
  answer: string;
  reject?: string;
  /** Вернуть отклонённый LLM черновик: факт проверен вручную по источнику. */
  restore?: string;
  prompt?: string;
  value?: number;
  variants?: string[];
};

const FIXES: Fix[] = [
  // «Новый год»: тот же вопрос уже есть в банке
  { pack: NEW_CATS, category: "Новый год", answer: "Оливье", reject: "дубль банка (Еда и напитки: новогодний салат с колбасой и горошком)" },
  { pack: NEW_CATS, category: "Новый год", answer: "Олаф", reject: "дубль банка (Мультфильмы: снеговик из «Холодного сердца»)" },
  { pack: NEW_CATS, category: "Новый год", answer: "Эльза", reject: "дубль банка (Мультфильмы: принцесса с ледяной магией)" },
  { pack: NEW_CATS, category: "Новый год", answer: "Кевин", reject: "дубль банка (Кино: мальчик, которого оставили одного дома)" },
  // «Стендап и юмор»: непроверяемые/сомнительные факты, правки формулировок
  { pack: NEW_CATS, category: "Стендап и юмор", answer: "Алексей Щербаков", reject: "сомнительный факт (темы монологов не подтверждаются)" },
  { pack: NEW_CATS, category: "Стендап и юмор", answer: "Иван Абрамов", reject: "сомнительный факт (фортепиано и гитара в каждом выступлении)" },
  { pack: NEW_CATS, category: "Стендап и юмор", answer: "Дмитрий Позов", reject: "сомнительный факт (диссертация по стоматологии)" },
  { pack: NEW_CATS, category: "Стендап и юмор", answer: "Нанетт", reject: "чувствительная тема для массовой аудитории, малоизвестно в России" },
  { pack: NEW_CATS, category: "Стендап и юмор", answer: "Азамат Мусагалиев", prompt: "Этот капитан команды КВН «Сборная Камызякского края» потом стал ведущим шоу ТНТ «Где логика?». Как его зовут?" },
  { pack: NEW_CATS, category: "Стендап и юмор", answer: "Уральские пельмени", prompt: "Команда КВН из Екатеринбурга, чьё юмористическое шоу много лет выходит на СТС, названа в честь блюда. Как она называется?" },
  { pack: NEW_CATS, category: "Стендап и юмор", answer: "Кевин Харт", prompt: "Какой американский комик в 2015 году первым из стендаперов собрал около 50 тысяч зрителей на футбольном стадионе в родной Филадельфии?" },
  // Тренды grow-bank: дубли банка и сомнительное
  { pack: KINO, category: "Кино", answer: "Шрек", reject: "дубль банка (Мультфильмы: зелёный огр, друг Осла)" },
  { pack: KINO, category: "Кино", answer: "Криминальное чтиво", reject: "дубль банка (Саундтреки, Угадай по отзыву, Эмодзи-шифр)" },
  { pack: GAMES, category: "Блогеры", answer: "Брайн Мапс", reject: "дубль банка (YouTube: автор TheBrianMaps) и непроверяемые имена персонажей" },
  { pack: GAMES, category: "Блогеры", answer: "Utopia Show", reject: "дубль банка (YouTube: канал Евгения Попадинца)" },
  { pack: GAMES, category: "Блогеры", answer: "Сыендук", reject: "сомнительный факт (официальная озвучка «Рика и Морти» для 2x2)" },
  { pack: GAMES, category: "Блогеры", answer: "Слава Марлоу", prompt: "Этот музыкальный продюсер и видеоблогер прославился работой с Моргенштерном, а потом выпустил сольный хит «Снова я напиваюсь». Назовите его псевдоним." },
  { pack: CHARTS, category: "Чарты", answer: "Леди Гага", reject: "дубль банка (Артисты: эпатажная поп-звезда, те же хиты)" },
  { pack: CHARTS, category: "Чарты", answer: "Джастин Бибер", reject: "фактическая ошибка (10 альбомов № 1 в США — неверно)" },
  { pack: CHARTS, category: "Чарты", answer: "Рианна", reject: "спорный рекорд на 2026 год" },
  { pack: CHARTS, category: "Чарты", answer: "Coldplay", reject: "дубль банка (Артисты: альбом Parachutes)" },
  { pack: CHARTS, category: "YouTube", answer: "YouTube Rewind", reject: "дубль банка (YouTube: Rewind)" },
  { pack: CHARTS, category: "YouTube", answer: "Wylsacom", reject: "дубль банка (Блогеры: Валентин Петухов)" },
  { pack: CHARTS, category: "YouTube", answer: "Despacito", reject: "дубль банка (Чарты: первое видео с 3 млрд просмотров)" },
  { pack: CHARTS, category: "YouTube", answer: "BadComedian", reject: "дубль банка (Блогеры: проект Евгения Баженова)" },
  { pack: CHARTS, category: "Мемы", answer: "Шрек", reject: "дубль банка (Мультфильмы, Эмодзи-шифр)" },
  { pack: CHARTS, category: "Мемы", answer: "Хасбик", reject: "дубль этой же партии (Блогеры: Хасбик)" },
  { pack: CHARTS, category: "Мемы", answer: "Гигачад", reject: "дубль банка (Угадай мем) и ошибка: Эрнест Халимов — модель, а не фотограф" },
  { pack: CHARTS, category: "Мемы", answer: "Бородач", reject: "сомнительное происхождение фразы «Понять и простить»" },
  // Ручные тренды: LLM не знает событий 2026 года — факты сверены по источникам
  { pack: MANUAL, category: "Кино", answer: "Голодные игры: Рассвет жатвы", reject: "дубль банка (Эмодзи-шифр: Голодные игры) и стоп-слово «президент»" },
  { pack: MANUAL, category: "Кино", answer: "Юрий Стоянов", reject: "дубль банка (повтор ответа)" },
  { pack: MANUAL, category: "Игры", answer: "Red Dead Redemption 2", variants: ["RDR2", "RDR 2"], restore: "Lenta.ru / TechSpot 02.12.2026 (Alinea): RDR2 обновила пиковый онлайн Steam; вариант «Red Dead Redemption» (первая часть) убран" },
  { pack: MANUAL, category: "Чарты", answer: "Miyagi & Эндшпиль", variants: ["Miyagi и Эндшпиль", "Мияги и Эндшпиль", "Miyagi & Andy Panda"], restore: "Т—Ж / РБК 30.11.2026: «Группа года» VK Музыки 2026 — Miyagi & Эндшпиль, Anabios в «Все треки в чарте»" },
  { pack: MANUAL, category: "Сериалы", answer: "Убийства в одном здании", prompt: "В шестом сезоне этого комедийного детектива Hulu трио Стив Мартин, Мартин Шорт и Селена Гомес отправляется в Великобританию. Как называется сериал?", restore: "mn.ru 26.11.2026: 6-й сезон 8 декабря на Hulu; утечка «убийство» убрана из вопроса" },
  { pack: MANUAL, category: "Игры", answer: "Atomic Heart", variants: ["Атомик Харт"], restore: "mirf.ru / playground.ru 05.12.2026: на Comic Con Игромир анонсирован комикс «Atomic Heart. Чёрное сердце»; вариант «Атомное сердце» убран (утечка)" },
  { pack: MANUAL, category: "Чарты", answer: "Choosin' Texas", restore: "billboard.com 30.11.2026: Choosin' Texas — 30-я неделя на № 1 Hot 100 (чарт от 05.12.2026)" },
  { pack: MANUAL, category: "YouTube", answer: "Мстители: Судный день", restore: "chartslist.com 06.12.2026: Avengers: Doomsday Final Trailer — № 2 среди роликов 2026 (89,8 млн), «In Theaters December 18»" },
  { pack: MANUAL, category: "YouTube", answer: "Удивительный цифровой цирк", prompt: "Финал сезона какого анимационного веб-сериала студии Glitch Productions — с Помни, Джексом и Кейном — летом 2026 года показали в кинотеатрах?", restore: "blog.youtube 01.12.2026: The Amazing Digital Circus показал финал сезона в кинотеатрах; утечка «цирк» убрана" },
  { pack: MANUAL, category: "Слова и сленг", answer: "Ожидание", prompt: "Какое слово выбрали читатели в народном опросе проекта «Слово года» 2026, пока эксперты назвали главным «нишевый»?", restore: "АСТ / РИА 02.12.2026: в народной части проекта «Слово года» победило «ожидание»" },
  { pack: MANUAL, category: "YouTube", answer: "Dai Dai", restore: "blog.youtube 01.12.2026: Shakira, Burna Boy — Dai Dai, № 2 в топе песен YouTube США, официальный трек ЧМ-2026; есть в iTunes" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Шакира", reject: "дубль банка (повтор ответа)" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Mia Boyka", reject: "дубль банка (повтор ответа)" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Settlers", restore: "Т—Ж 30.11.2026: «Открытие VK Микс» 2026 — «Светлое чувство» Settlers; превью iTunes" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Miyagi & Эндшпиль", variants: ["Miyagi и Эндшпиль", "Мияги и Эндшпиль", "Miyagi & Andy Panda"], restore: "Т—Ж 30.11.2026: «Группа года» VK Музыки 2026; трек Skill с альбома 06.03.2026, превью iTunes" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Ella Langley", restore: "billboard.com 30.11.2026 и blog.youtube 01.12.2026: Choosin' Texas — рекорд Hot 100 и № 1 песен YouTube США; превью iTunes" },
];

async function main() {
  const supabase = getServiceSupabase();
  const packs = [...new Set(FIXES.map((fix) => fix.pack))];
  const { data: items, error } = await supabase
    .from("pack_items")
    .select("id, pack_id, category, answer, status")
    .in("pack_id", packs);
  if (error || !items) throw new Error(error?.message ?? "items");
  for (const fix of FIXES) {
    const want = fix.restore ? "rejected" : "draft";
    const item = items.find(
      (row) => row.pack_id === fix.pack && row.category === fix.category && row.answer === fix.answer && row.status === want,
    );
    if (!item) {
      console.log(`skip (нет ${want}):`, fix.category, fix.answer);
      continue;
    }
    if (fix.reject) {
      await supabase.from("pack_items").update({ status: "rejected" }).eq("id", item.id);
      await supabase.from("pack_reviews").insert({
        pack_id: fix.pack, item_id: item.id, pass: "fact", status: "failed",
        notes: `ручная вычитка 07.12: ${fix.reject}`,
      });
      console.log("rejected:", fix.answer, "—", fix.reject);
      continue;
    }
    const patch: Record<string, unknown> = {};
    if (fix.restore) patch.status = "draft";
    if (fix.prompt) patch.prompt = fix.prompt;
    if (fix.value) patch.value = fix.value;
    if (fix.variants) patch.variants = fix.variants;
    await supabase.from("pack_items").update(patch).eq("id", item.id);
    if (fix.restore)
      await supabase.from("pack_reviews").insert({
        pack_id: fix.pack, item_id: item.id, pass: "fact", status: "passed",
        notes: `ручная вычитка 07.12: LLM-факт-чекер не знает событий 2026 года; факт сверен по источнику — ${fix.restore}`,
      });
    console.log(fix.restore ? "restored:" : "edited:", fix.answer, Object.keys(patch).join(","));
  }
  for (const [pack, notes] of Object.entries(NOTES))
    await supabase.from("question_packs").update({ source_notes: notes }).eq("id", pack);
  // Пачки, где после вычитки есть черновики, — «ready» (видны в /admin для «Принять в пул»).
  for (const pack of packs) {
    const { count } = await supabase.from("pack_items").select("id", { count: "exact", head: true }).eq("pack_id", pack).eq("status", "draft");
    if (count) await supabase.from("question_packs").update({ status: "ready", error: null }).eq("id", pack).in("status", ["failed", "ready"]);
  }
  const { data: left } = await supabase.from("pack_items").select("category").in("pack_id", packs).eq("status", "draft");
  const count: Record<string, number> = {};
  for (const row of left ?? []) count[row.category] = (count[row.category] ?? 0) + 1;
  console.log("черновиков осталось:", count);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
