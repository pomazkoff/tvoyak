/**
 * Пополнение 01.01.2027: картиночные задания, собранные вручную
 * (rebus № 225–228, emoji № 151–154, hidden № 176–179, fragment № 87–90,
 * blur № 91–94, logo № 125–128). Без платной генерации изображений.
 *
 * Проверки без LLM: checkPictureDraft (ребус читается в ответ, эмодзи есть в
 * Twemoji, файл Commons существует, лицензия свободная, HTTP 200), для
 * логотипов — только PD/CC; повторы ответов среди картиночных заданий банка и
 * не отклонённых черновиков; стоп-слова (политика, 18+).
 *
 * Пачка question_packs на формат + pack_items, затем выкладка в question_bank
 * ВЫКЛЮЧЕННЫМИ (enabled=false).
 *
 *   TSX=/home/box/.npm/_npx/fd45a72a545557e9/node_modules/.bin/tsx
 *   $TSX --conditions=react-server --env-file=.env scripts/refills/2027-01-01-manual-pictures.ts --check
 *   $TSX --conditions=react-server --env-file=.env scripts/refills/2027-01-01-manual-pictures.ts --apply
 */
import { existsSync, writeFileSync } from "node:fs";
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

const ITEMS: Partial<Record<PictureFormat, Item[]>> = {
  "rebus": [
    {
      "answer": "Рыболов",
      "value": 300,
      "prompt": "Ребус № 225. Слово из 7 букв.",
      "spec": {
        "parts": [
          {
            "t": "pic",
            "emoji": "🐟",
            "word": "рыба",
            "cutEnd": 1
          },
          {
            "t": "txt",
            "text": "ОЛОВ"
          }
        ]
      }
    },
    {
      "answer": "Звездолёт",
      "value": 300,
      "prompt": "Ребус № 226. Слово из 9 букв.",
      "spec": {
        "parts": [
          {
            "t": "pic",
            "emoji": "⭐",
            "word": "звезда",
            "cutEnd": 1
          },
          {
            "t": "txt",
            "text": "ОЛЁТ"
          }
        ]
      }
    },
    {
      "answer": "Козлик",
      "value": 200,
      "prompt": "Ребус № 227. Слово из 6 букв.",
      "spec": {
        "parts": [
          {
            "t": "pic",
            "emoji": "🐐",
            "word": "коза",
            "cutEnd": 1
          },
          {
            "t": "txt",
            "text": "ЛИК"
          }
        ]
      }
    },
    {
      "answer": "Овечка",
      "value": 200,
      "prompt": "Ребус № 228. Слово из 6 букв.",
      "spec": {
        "parts": [
          {
            "t": "pic",
            "emoji": "🐑",
            "word": "овца",
            "cutEnd": 2
          },
          {
            "t": "txt",
            "text": "ЕЧКА"
          }
        ]
      }
    }
  ],
  "emoji": [
    {
      "answer": "Три мушкетёра",
      "value": 300,
      "prompt": "Эмодзи-шифр № 151: роман или фильм.",
      "spec": {
        "lines": [
          [
            "3️⃣",
            "🤺",
            "⚔️"
          ],
          [
            "🎩",
            "🐎",
            "💎"
          ]
        ]
      },
      "variants": [
        "The Three Musketeers"
      ]
    },
    {
      "answer": "Мойдодыр",
      "value": 200,
      "prompt": "Эмодзи-шифр № 152: стихотворная сказка.",
      "spec": {
        "lines": [
          [
            "🚰",
            "🧼",
            "🪥"
          ],
          [
            "😡",
            "🧺",
            "👦"
          ]
        ]
      }
    },
    {
      "answer": "Рокки",
      "value": 300,
      "prompt": "Эмодзи-шифр № 153: фильм.",
      "spec": {
        "lines": [
          [
            "🥊",
            "🏆",
            "🏃"
          ],
          [
            "🥚",
            "🪜",
            "🗽"
          ]
        ]
      },
      "variants": [
        "Rocky",
        "Рокки Бальбоа"
      ]
    },
    {
      "answer": "Робин Гуд",
      "value": 300,
      "prompt": "Эмодзи-шифр № 154: легендарный герой.",
      "spec": {
        "lines": [
          [
            "🏹",
            "🟢",
            "🌲"
          ],
          [
            "💰",
            "👑",
            "🦌"
          ]
        ]
      },
      "variants": [
        "Robin Hood"
      ]
    }
  ],
  "hidden": [
    {
      "answer": "Ложка",
      "value": 200,
      "prompt": "Найди лишнее № 176: что здесь лишнее?",
      "spec": {
        "base": "🍴",
        "odd": "🥄",
        "cols": 8,
        "rows": 5,
        "seed": 270176
      }
    },
    {
      "answer": "Сапог",
      "value": 200,
      "prompt": "Найди лишнее № 177: что здесь лишнее?",
      "spec": {
        "base": "👟",
        "odd": "👢",
        "cols": 8,
        "rows": 5,
        "seed": 270177
      },
      "variants": [
        "Сапоги"
      ]
    },
    {
      "answer": "Труба",
      "value": 200,
      "prompt": "Найди лишнее № 178: что здесь лишнее?",
      "spec": {
        "base": "🎹",
        "odd": "🎺",
        "cols": 8,
        "rows": 5,
        "seed": 270178
      }
    },
    {
      "answer": "Палатка",
      "value": 200,
      "prompt": "Найди лишнее № 179: что здесь лишнее?",
      "spec": {
        "base": "🏠",
        "odd": "⛺",
        "cols": 8,
        "rows": 5,
        "seed": 270179
      }
    }
  ],
  "fragment": [
    {
      "answer": "Хава-Махал",
      "value": 300,
      "prompt": "По фрагменту № 87: достопримечательность.",
      "spec": {
        "mode": "tiles",
        "cols": 4,
        "rows": 3,
        "seed": 270087
      },
      "variants": [
        "Дворец ветров",
        "Hawa Mahal"
      ],
      "file": "East facade Hawa Mahal Jaipur from ground level (July 2022) - img 01.jpg"
    },
    {
      "answer": "Венера Милосская",
      "value": 300,
      "prompt": "По фрагменту № 88: скульптура.",
      "spec": {
        "mode": "tiles",
        "cols": 4,
        "rows": 3,
        "seed": 270088
      },
      "variants": [
        "Venus de Milo"
      ],
      "file": "Vénus de Milo - Musée du Louvre AGER LL 299 ; N 527 ; Ma 399.jpg"
    },
    {
      "answer": "Крайслер-билдинг",
      "value": 300,
      "prompt": "По фрагменту № 89: небоскрёб.",
      "spec": {
        "mode": "tiles",
        "cols": 4,
        "rows": 3,
        "seed": 270089
      },
      "variants": [
        "Здание Крайслера",
        "Chrysler Building"
      ],
      "file": "Chrysler Building by David Shankbone Retouched.jpg"
    },
    {
      "answer": "Храм Неба",
      "value": 300,
      "prompt": "По фрагменту № 90: достопримечательность.",
      "spec": {
        "mode": "tiles",
        "cols": 4,
        "rows": 3,
        "seed": 270090
      },
      "variants": [
        "Temple of Heaven"
      ],
      "file": "Temple of Heaven 20160323 01.jpg"
    }
  ],
  "blur": [
    {
      "answer": "Песочные часы",
      "value": 200,
      "prompt": "Размытое фото № 91: предмет.",
      "spec": {
        "effect": "blur"
      },
      "file": "Wooden hourglass 3.jpg"
    },
    {
      "answer": "Арфа",
      "value": 200,
      "prompt": "Размытое фото № 92: музыкальный инструмент.",
      "spec": {
        "effect": "blur"
      },
      "file": "A musical instrument. A harp.jpg"
    },
    {
      "answer": "Удод",
      "value": 200,
      "prompt": "Размытое фото № 93: птица.",
      "spec": {
        "effect": "blur"
      },
      "file": "Upupa epops 3 Luc Viatour.jpg"
    },
    {
      "answer": "Тупик",
      "value": 200,
      "prompt": "Размытое фото № 94: птица.",
      "spec": {
        "effect": "blur"
      },
      "file": "Puffin (Fratercula arctica).jpg"
    }
  ],
  "logo": [
    {
      "answer": "GitLab",
      "value": 300,
      "prompt": "Логотип № 125: платформа для разработки.",
      "spec": {
        "effect": "blur",
        "background": "#ffffff"
      },
      "variants": [
        "Гитлаб"
      ],
      "file": "GitLab icon.svg"
    },
    {
      "answer": "Ubisoft",
      "value": 300,
      "prompt": "Логотип № 126: видеоигры.",
      "spec": {
        "effect": "blur",
        "background": "#ffffff"
      },
      "variants": [
        "Юбисофт"
      ],
      "file": "Ubisoft logo.svg"
    },
    {
      "answer": "Atari",
      "value": 300,
      "prompt": "Логотип № 127: видеоигры.",
      "spec": {
        "effect": "blur",
        "background": "#ffffff"
      },
      "variants": [
        "Атари"
      ],
      "file": "Atari logo.svg"
    },
    {
      "answer": "Volvo",
      "value": 300,
      "prompt": "Логотип № 128: автомобильная марка.",
      "spec": {
        "effect": "blur",
        "background": "#ffffff"
      },
      "variants": [
        "Вольво"
      ],
      "file": "Volvo-Iron-Mark-Black.svg"
    }
  ]
};

const norm = (s: string) =>
  s.toLocaleLowerCase("ru-RU").replaceAll("ё", "е").replace(/[^a-zа-я0-9]/g, "");

const PD_CC = /^(public domain|pd\b|pd-|cc0|cc[ -]?by)/i;

async function main() {
  const apply = process.argv.includes("--apply");
  const resultPath = "scripts/refills/2027-01-01-manual-pictures.result.json";
  if (existsSync(resultPath)) throw new Error("это пополнение уже записано — повторная вставка отменена");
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
  for (let o = 0; ; o += 1000) {
    const { data, error } = await supabase
      .from("pack_items")
      .select("category, prompt, answer, variants, picture, picture_spec, status")
      .not("picture", "is", null)
      .neq("status", "rejected")
      .order("id")
      .range(o, o + 999);
    if (error) throw new Error(error.message);
    bank.push(...((data ?? []) as Row[]));
    if (!data || data.length < 1000) break;
  }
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
  writeFileSync("scripts/refills/2027-01-01-manual-pictures.prepared.json", JSON.stringify(prepared, null, 1));
  if (!apply) return;
  if (bad) throw new Error("есть проблемные черновики — не вставляю");

  const result: Record<string, { pack: string; n: number }> = {};
  for (const format of formats) {
    const rows = prepared[format];
    const { data: pack, error } = await supabase
      .from("question_packs")
      .insert({ status: "reviewing", source_notes: `Пополнение 01.01.2027 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}` })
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
    const { error: updateErr } = await supabase.from("question_packs").update({ status: "approved" }).eq("id", packId);
    if (updateErr) throw new Error(updateErr.message);
    result[format] = { pack: packId, n: rows.length };
    writeFileSync(resultPath, JSON.stringify(result, null, 1));
    console.log(`${format}: pack ${packId}, в банк выключенными +${rows.length}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
