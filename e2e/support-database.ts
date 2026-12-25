// Started by Playwright, so browser tests need no Supabase project.
import { createDatabase, startApi } from "../tests/support/database";

async function main() {
  await startApi(await createDatabase(), Number(process.env.PORT));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
