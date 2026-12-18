/**
 * Пополнение банка по темам через тот же конвейер, что и cron-пачки:
 * генерация → безопасность, повторы, утечка → LLM fact/freshness/difficulty
 * → повторная утечка. Всё ложится ЧЕРНОВИКАМИ в question_packs/pack_items;
 * в банк попадает только после «Принять в пул» в /admin.
 *
 * Запуск (нужны SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENROUTER_API_KEY,
 * OPENROUTER_MODEL):
 *   npx tsx --conditions=react-server scripts/grow-bank.ts [media.json ...]
 * Переменная GROW_ONLY="Кино,Игры" ограничивает темы.
 * GROW_ADD=8 — добавить по 8 новых к тому, что уже есть в теме (вместо
 * общего потолка GROW_TARGET); так плановое пополнение работает и для тем,
 * которые уже набрали потолок.
 * GROW_PICTURES="rebus,emoji,hidden,fragment,blur,logo,pixel,macro" — вместо тем пополнить
 * картиночные задания (каждый формат — своя пачка, те же проверки плюс
 * проход picture: ребус однозначен, эмодзи есть, лицензия свободная, 200).
 *
 * Видео (media.json): основной плеер — VK Видео. У черновика vk_url
 * (video_ext.php с hash) или vk_query (+ vk_duration) — тогда с VK_API_TOKEN
 * копия ищется через video.search. Проход media проверяет, что встраивание
 * VK доступно; если нет — остаётся YouTube (youtube_id), без обоих — отказ.
 * Без токена ролики ищет scripts/vk-video/find.mjs (vkvideo.ru в Chrome),
 * встраивание проверяет scripts/vk-video/check.mjs.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import {
  generateForCategory,
  generatePictureDrafts,
  loadExisting,
  reviewDrafts,
} from "@/lib/packs/pipeline";
import { PICTURE_CATEGORY, isPictureFormat } from "@/lib/pictures/types";
import type { DraftQuestion } from "@/lib/packs/review";
import { calibrateValue } from "@/lib/packs/review";
import { SPECIAL_CATEGORIES, specialCategory } from "@/lib/packs/categories";
import { collectTrendSources, topicsFrom } from "@/lib/packs/trend-sources";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Theme = { category: string; brief: string };

/** Пачки по 3–4 темы — так их удобно просматривать в /admin. */
const PACKS: Theme[][] = [
  [
    {
      category: "Кино",
      brief:
        "известные фильмы, актёры, режиссёры, кассовые хиты, российское и мировое кино",
    },
    {
      category: "Сериалы",
      brief:
        "популярные сериалы (российские и зарубежные), персонажи, стриминги",
    },
    {
      category: "Мультфильмы",
      brief:
        "мультфильмы и мультсериалы — Pixar, Disney, Союзмультфильм, «Смешарики», аниме не трогать",
    },
  ],
  [
    {
      category: "Игры",
      brief: "видеоигры, консоли, игровые персонажи, киберспорт",
    },
    {
      category: "Технологии",
      brief: "гаджеты, приложения, интернет-сервисы, IT-компании, термины",
    },
    {
      category: "Соцсети",
      brief: "соцсети и мессенджеры, их функции, тренды, история",
    },
    {
      category: "Блогеры",
      brief: "известные российские и мировые блогеры и стримеры (не политики)",
    },
  ],
  [
    {
      category: "Артисты",
      brief: "российские и зарубежные певцы и группы, их биографии и хиты",
    },
    {
      category: "Чарты",
      brief: "хиты, альбомы, музыкальные премии, рекорды стримингов",
    },
    {
      category: "YouTube",
      brief: "YouTube: рекорды, известные каналы, форматы, история платформы",
    },
    {
      category: "Мемы",
      brief: "интернет-мемы, фразы из мемов, вирусные ролики, их происхождение",
    },
  ],
  [
    {
      category: "Спорт",
      brief: "футбол, хоккей, теннис, Олимпиады, рекорды, известные спортсмены",
    },
    {
      category: "Места",
      brief: "достопримечательности, города и страны мира и России",
    },
    {
      category: "Еда и напитки",
      brief: "блюда разных кухонь, продукты, напитки (без алкоголя), фастфуд",
    },
  ],
  [
    {
      category: "Бренды",
      brief:
        "известные бренды и компании, логотипы словами, слоганы, история марок",
    },
    {
      category: "Автомобили",
      brief:
        "марки и модели машин, автоспорт, устройство автомобиля простыми словами",
    },
    {
      category: "Животные",
      brief: "необычные факты о животных, рекорды природы, домашние питомцы",
    },
  ],
  [
    {
      category: "Наука",
      brief:
        "наука простыми словами: физика, химия, биология, космос, изобретения",
    },
    {
      category: "Книги",
      brief:
        "известные книги, писатели, персонажи — школьная программа и бестселлеры, комиксы",
    },
    {
      category: "Аниме",
      brief: "популярные аниме и манга, персонажи, студии (без 18+)",
    },
  ],
  [
    {
      category: "Слова и сленг",
      brief:
        "современный сленг, значения слов, происхождение выражений, русский язык",
    },
    {
      category: "Хиты 2000-х",
      brief: "поп-культура 2000-х в России: песни, клипы, телешоу, гаджеты",
    },
    {
      category: "Искусство",
      brief: "известные картины, художники, музеи, скульптуры",
    },
  ],
  [
    {
      category: "Русский рэп",
      brief:
        "русский рэп и хип-хоп: артисты, альбомы, лейблы, баттлы (без мата, без иноагентов)",
    },
    {
      category: "Рок",
      brief:
        "русский и зарубежный рок и метал: группы, альбомы, фронтмены, легендарные концерты",
    },
    {
      category: "K-pop",
      brief: "K-pop: группы, фандомы, агентства, рекорды",
    },
    {
      category: "Саундтреки",
      brief:
        "музыка из кино, сериалов, игр и аниме: композиторы, песни из фильмов, «Оскар» за песню",
    },
  ],
  [
    {
      category: "Классика",
      brief: "классическая музыка: композиторы, оперы, балеты, инструменты",
    },
    {
      category: "Хиты 90-х",
      brief: "поп-музыка 90-х в России и мире: группы, клипы, евродэнс",
    },
    {
      category: "Советская эстрада",
      brief:
        "советская эстрада и ВИА: исполнители, песни из фильмов, «Песня года»",
    },
    {
      category: "Джаз и соул",
      brief: "джаз, блюз, соул и R&B: исполнители, стили, инструменты",
    },
    {
      category: "Электроника",
      brief: "электронная и танцевальная музыка: диджеи, фестивали, жанры",
    },
  ],
  [
    {
      category: "Настольные игры",
      brief:
        "настольные, карточные и партийные игры: правила, авторы, классика и современные хиты вроде «Монополии», Uno, «Мафии», «Бункера», Catan, «Имаджинариума», «Кодовых имён» — не видеоигры",
    },
    {
      category: "Мифология",
      brief:
        "греческая, римская, скандинавская, египетская и славянская мифология: боги, герои, чудовища, известные сюжеты; без религиозной практики и без 18+",
    },
  ],
  [
    {
      category: "Супергерои",
      brief:
        "супергерои комиксов, кино, сериалов и мультфильмов: Marvel, DC, «Пацаны», аниме-герои вроде «Моей геройской академии», российские «Майор Гром» и «Защитники»; персонажи, суперсилы, альтер эго, злодеи, актёры ролей, команды; без 18+",
    },
    {
      category: "Мода и стиль",
      brief:
        "мода и стиль: модные дома и дизайнеры, предметы гардероба и их история, кроссовки и стритвир, модные тренды и термины, неделя моды, «Мет Гала», знаменитые образы звёзд; без 18+ и без политики",
    },
  ],
  [
    {
      category: "Фэнтези",
      brief:
        "фэнтези-вселенные книг, кино, сериалов и игр: «Гарри Поттер», «Властелин колец» и «Хоббит», «Игра престолов» и «Дом дракона», «Ведьмак», «Хроники Нарнии», «Песнь льда и огня», «Аватар: Легенда об Аанге», «Подземелья и драконы»; персонажи, места, артефакты, заклинания, авторы и актёры ролей; без 18+",
    },
    {
      category: "Фитнес и ЗОЖ",
      brief:
        "фитнес и здоровый образ жизни простыми словами: виды тренировок и упражнений (планка, бёрпи, кроссфит, йога, пилатес, табата), фитнес-гаджеты и приложения, шаги и пульс, марафоны и забеги, спортивное питание и термины (БЖУ, протеин, интервальное голодание), сон и привычки; без медицинских советов, диет-рекомендаций и 18+",
    },
  ],
  [
    {
      category: "Нейросети и ИИ",
      brief:
        "нейросети и искусственный интеллект простыми словами: чат-боты и ассистенты (ChatGPT, Gemini, Claude, DeepSeek, GigaChat, YandexGPT, «Алиса»), генерация картинок, музыки и видео (Midjourney, Шедеврум, Kandinsky, Sora, Suno), компании и люди (OpenAI, Google DeepMind, Сэм Альтман), термины (промпт, дипфейк, галлюцинации, нейросеть, тест Тьюринга), ИИ в кино и играх, рекорды и забавные случаи; без политики и 18+",
    },
    {
      category: "Фантастика",
      brief:
        "научная фантастика в кино, сериалах, книгах и играх: «Звёздные войны», «Звёздный путь», «Дюна», «Матрица», «Интерстеллар», «Чужой», «Терминатор», «Назад в будущее», «Аватар», «Очень странные дела», «Разделение», «Задача трёх тел», Азимов, Брэдбери, Стругацкие, Лем, Mass Effect, Cyberpunk 2077; персонажи, планеты, корабли, роботы, гаджеты, авторы и актёры ролей; не фэнтези и не супергерои; без 18+",
    },
  ],
  [
    {
      category: "Стендап и юмор",
      brief:
        "современный российский и мировой стендап и юмор: Stand Up на ТНТ, Comedy Club, «Импровизация», «Что было дальше?», «Контакты в телефоне», КВН, «Уральские пельмени», «Камеди Вумэн», шоу на YouTube и стримингах, известные комики и их шоу, форматы (open mic, роаст, импровизация, скетч, панчлайн), премии и рекорды, юмористы в кино; без иноагентов, без политики, мата и 18+",
    },
    {
      category: "Новый год",
      brief:
        "Новый год и зимние праздники в России и мире: традиции и символы (ёлка, Дед Мороз и Снегурочка, Санта-Клаус, куранты, обращение, мандарины, оливье), новогодние фильмы и мультфильмы («Ирония судьбы», «Один дома», «Чародеи», «Гринч», «Холодное сердце»), новогодние песни и хиты, рекорды и факты о праздновании в разных странах, восточный календарь, зимние развлечения; без алкоголя, без религиозной практики и политики",
    },
  ],
  [
    {
      category: "Игрушки",
      brief:
        "игрушки и коллекционные фигурки — современные хиты и вечная классика: LEGO, Барби, Hot Wheels, Labubu и Pop Mart, Funko Pop, Тамагочи, Furby, Кубик Рубика, поп-иты и симпл-димплы, сквиши, слаймы, Nerf, L.O.L. Surprise!, Monster High, Beyblade, Transformers, Pokémon-карточки, плюшевые игрушки (Jellycat, Squishmallows), «Лунтик» и «Смешарики» как игрушки, Чебурашка, матрёшка, неваляшка; производители, изобретатели, рекорды, цены на аукционах, тренды-«распаковки»; не видеоигры и не мультфильмы сами по себе; без 18+",
    },
    {
      category: "Путешествия",
      brief:
        "путешествия и туризм как опыт: авиакомпании и самолёты (Airbus A380, Boeing 747), аэропорты и их коды (SVO, LED, JFK), лоукостеры, поезда и круизы, «Сапсан» и Транссиб, отели и сервисы бронирования, каучсёрфинг, гостевые дома, багаж и ручная кладь, джетлаг, дьюти-фри, туристические приложения, популярные курорты и сезоны, обычаи и чаевые в разных странах, рекорды (самый длинный рейс, самый загруженный аэропорт), тревел-блогеры и шоу («Орёл и решка»); НЕ про отдельные достопримечательности и памятники (это тема «Места»); без политики, санкций и визовых ограничений",
    },
  ],
  [
    {
      category: "Шахматы",
      brief:
        "шахматы как массовое увлечение и спорт: правила и фигуры (рокировка, взятие на проходе, пат, мат, превращение пешки), знаменитые дебюты («Сицилианская защита», «Ферзевый гамбит», «Детский мат»), чемпионы мира от Стейница до Карлсена, Гукеша и Дин Лижэня, легенды (Ботвинник, Таль, Фишер, Карпов, Каспаров, Юдит Полгар), матчи-легенды (Фишер — Спасский, Каспаров — Deep Blue), шахматные компьютеры и движки (Stockfish, AlphaZero), онлайн-платформы (Chess.com, Lichess), шахматные стримеры и блогеры (Хикару Накамура, GothamChess), Freestyle/Chess960, блиц и пуля, сериал «Ход королевы», шахматы в кино и культуре, рекорды и курьёзы; без политики и санкций",
    },
    {
      category: "Динозавры",
      brief:
        "динозавры и доисторические ящеры в науке и поп-культуре: известные виды (тираннозавр, трицератопс, стегозавр, велоцираптор, брахиозавр, спинозавр, анкилозавр, диплодок), периоды мезозоя (триас, юра, мел), вымирание 66 млн лет назад и кратер Чиксулуб, птерозавры и морские ящеры (не динозавры — уточняй), перья у динозавров и птицы как их потомки, палеонтологи и знаменитые находки (скелет Сью, «Стэн», «Битва динозавров»), рекорды по размеру и скорости, динозавры в России, «Парк Юрского периода» / «Мир Юрского периода», «Земля до начала времён», «Хороший динозавр», «Прогулки с динозаврами», игрушки и музеи; не про современных рептилий; без 18+",
    },
  ],
  [
    {
      category: "Космос",
      brief:
        "космос и астрономия простыми словами: планеты Солнечной системы, спутники и кометы, звёзды и чёрные дыры, МКС, «Вояджер», телескоп «Джеймс Уэбб», SpaceX и ракеты, советская и российская космонавтика (Гагарин, Терешкова, Леонов, «Спутник-1», «Луноход»), высадка на Луну, марсоходы, космодромы и астрономические явления (затмения, полярное сияние); без 18+ и политики",
    },
    {
      category: "Психология",
      brief:
        "популярная психология, мозг и поведение человека: известные когнитивные искажения и эффекты (эффект Даннинга — Крюгера, эффект плацебо, синдром самозванца, эффект Барнума, эффект Зейгарник, FOMO, прокрастинация, газлайтинг, выгорание), темпераменты, память и сон (фаза REM, дежавю), эмоции, язык тела, знаменитые психологи (Фрейд, Юнг, Павлов, Маслоу и его пирамида); без медицинских диагнозов, советов по лечению и 18+",
    },
  ],
  // Особые темы (src/lib/packs/categories.ts): свой формат, правила ревью,
  // номинал 100–500. «Звук наоборот» ищет превью в iTunes, «Голос из
  // прошлого» проходит проверку встраивания VK/YouTube.
  SPECIAL_CATEGORIES.map(({ category, brief }) => ({ category, brief })),
];

const TARGET = Number(process.env.GROW_TARGET ?? 26);
const ADD = Number(process.env.GROW_ADD ?? 0);
const TODAY = new Date().toLocaleDateString("ru-RU", {
  timeZone: "Asia/Omsk",
});
const PER_CALL = 12;
const MAX_CALLS = 5;

async function main() {
  const supabase = getServiceSupabase();
  const only = (process.env.GROW_ONLY ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const trends = topicsFrom(await collectTrendSources());
  const mediaFiles = process.argv.slice(2);

  const pictureFormats = (process.env.GROW_PICTURES ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(isPictureFormat)
    // Детские рисунки готовятся вручную (scripts/picture-tasks/kids.ts).
    .filter((format) => format !== "kids");
  if (pictureFormats.length) {
    for (const format of pictureFormats) {
      const category = PICTURE_CATEGORY[format];
      const packId = await createPack(
        `Пополнение ${TODAY} — картинки (${format}): ${category}`,
      );
      let total = 0;
      let goal = TARGET;
      for (let call = 0; call < MAX_CALLS; call += 1) {
        const existing = await loadExisting();
        const mine = existing.filter((item) => item.category === category);
        if (call === 0 && ADD) goal = mine.length + ADD;
        if (mine.length >= goal) break;
        let drafts: DraftQuestion[] = [];
        try {
          drafts = await generatePictureDrafts(
            format,
            Math.min(PER_CALL, goal - mine.length + 4),
            mine.map((item) => item.answer),
          );
        } catch (error) {
          console.log(`  ${category}: generation failed`, String(error));
          continue;
        }
        const ok = await reviewDrafts(packId, drafts, {
          concurrency: 4,
          existing,
        });
        total += ok;
        console.log(
          `  ${category}: had ${mine.length}, +${ok}/${drafts.length}`,
        );
      }
      await finish(packId, total);
      console.log(`picture pack ${packId}: +${total}`);
    }
    return;
  }

  if (mediaFiles.length) {
    // Одна пачка на файл: в /admin удобнее принимать музыку, картинки и
    // видео отдельно (и так же отдельно откатывать по pack_id).
    for (const file of mediaFiles) {
      const drafts = JSON.parse(readFileSync(file, "utf8")) as DraftQuestion[];
      const cats = [...new Set(drafts.map((draft) => draft.category))];
      const packId = await createPack(
        `Пополнение ${TODAY} — медиа (${basename(file, ".json")}): ${drafts.length} вопросов; ${cats.join(", ")}`,
      );
      const ok = await reviewDrafts(
        packId,
        drafts.map((draft) => ({
          ...draft,
          value: calibrateValue(
            draft.value,
            specialCategory(draft.category) ? 500 : 1000,
          ),
        })),
        { concurrency: 6 },
      );
      await finish(packId, ok);
      console.log(`media pack ${packId} (${file}): ${ok}/${drafts.length}`);
    }
    return;
  }

  for (const group of PACKS) {
    const themes = only.length
      ? group.filter((theme) => only.includes(theme.category))
      : group;
    if (!themes.length) continue;
    const packId = await createPack(
      `Пополнение ${TODAY} — темы: ${themes.map((theme) => theme.category).join(", ")}`,
    );
    let total = 0;
    for (const theme of themes) {
      let goal = TARGET;
      for (let call = 0; call < MAX_CALLS; call += 1) {
        const existing = await loadExisting();
        const have = existing.filter(
          (item) => item.category === theme.category,
        ).length;
        if (call === 0 && ADD) goal = have + ADD;
        if (have >= goal) break;
        const avoid = existing
          .filter((item) => item.category === theme.category)
          .map((item) => item.answer);
        let drafts: DraftQuestion[] = [];
        try {
          drafts = await generateForCategory(
            theme.category,
            theme.brief,
            Math.min(PER_CALL, goal - have + 4),
            avoid,
            call === 0 ? trends : [],
          );
        } catch (error) {
          console.log(`  ${theme.category}: generation failed`, String(error));
          continue;
        }
        const ok = await reviewDrafts(packId, drafts, {
          concurrency: 6,
          existing,
        });
        total += ok;
        console.log(
          `  ${theme.category}: had ${have}, +${ok}/${drafts.length} (call ${call + 1})`,
        );
      }
    }
    await finish(packId, total);
    console.log(`pack ${packId}: +${total}`);
  }

  async function createPack(notes: string): Promise<string> {
    const { data, error } = await supabase
      .from("question_packs")
      .insert({ status: "reviewing", source_notes: notes })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "pack_insert");
    return data.id as string;
  }

  async function finish(packId: string, ok: number) {
    await supabase
      .from("question_packs")
      .update({
        status: ok ? "ready" : "failed",
        error: ok ? null : "empty_after_review",
      })
      .eq("id", packId);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
