/**
 * Удалить приватный пак целиком: вопросы, файлы бакета и привязку комнат.
 *
 *   npx tsx --conditions=react-server scripts/private-pack-delete.ts <slug|uuid>
 */
import { deletePrivatePack } from "../src/lib/private-packs/store";
import { getServiceSupabase } from "../src/lib/supabase/admin";

async function main() {
  const pack = process.argv[2];
  if (!pack) {
    console.error(
      "Укажите slug или id пака: scripts/private-pack-delete.ts party-3012",
    );
    process.exit(1);
  }
  const result = await deletePrivatePack(getServiceSupabase(), pack);
  if (!result.ok) {
    console.error(result.error);
    process.exit(1);
  }
  console.log(JSON.stringify({ ok: true, id: result.id }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
