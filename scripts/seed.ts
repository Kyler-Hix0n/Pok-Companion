// npm run seed            -> seed demo data if the database is empty
// npm run seed -- --force -> wipe user data and reseed
import { seedDemo } from "../src/lib/seed";
import { dbPath } from "../src/lib/db";

seedDemo({ force: process.argv.includes("--force") })
  .then((r) => console.log(r.skipped ? `Database already has data (${dbPath()}); use --force to reseed.` : `Seeded demo data into ${dbPath()}`, r))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
