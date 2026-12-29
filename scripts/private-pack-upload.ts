/**
 * Загрузить приватный пак комнаты. Пишет только в private_packs /
 * private_pack_items и бакет private-packs. В question_bank не попадает.
 *
 *   npx tsx --conditions=react-server scripts/private-pack-upload.ts pack.json
 *
 * Нужны SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  fileImageLoader,
  packFileDir,
  uploadPrivatePack,
} from "../src/lib/private-packs/store";
import { getServiceSupabase } from "../src/lib/supabase/admin";

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error(
      "Укажите JSON-файл пака: scripts/private-pack-upload.ts pack.json",
    );
    process.exit(1);
  }
  const path = resolve(file);
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  const result = await uploadPrivatePack(
    getServiceSupabase(),
    raw,
    fileImageLoader(packFileDir(path)),
  );
  if (!result.ok) {
    console.error(result.error, result.detail ?? "");
    process.exit(1);
  }
  console.log(
    JSON.stringify(
      {
        id: result.id,
        slug: result.slug,
        title: result.title,
        questions: result.questions,
        categories: result.categories,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
