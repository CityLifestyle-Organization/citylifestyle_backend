// Saves a full copy of the database (every collection) as JSON files.
// Uses MONGO_URI of the shell / .env. Read-only: it never changes the database.
//
//   node scripts/backupDatabase.js <backup-name>
//   e.g. node scripts/backupDatabase.js parv_before_domain_change
//
// Files are written to  ~/db_backups/<backup-name>_<date>/<collection>.json
// (one JSON array per collection, MongoDB extended JSON - mongoimport --jsonArray can restore it).
require("dotenv").config();
const fs = require("fs");
const os = require("os");
const path = require("path");
const mongoose = require("mongoose");

const { EJSON } = mongoose.mongo.BSON;

(async () => {
  const name = String(process.argv[2] || "backup").replace(/[^a-zA-Z0-9_-]/g, "_");
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not set");

  const day = new Date().toISOString().slice(0, 10);
  const dir = path.join(os.homedir(), "db_backups", `${name}_${day}`);
  fs.mkdirSync(dir, { recursive: true });

  const conn = await mongoose.createConnection(process.env.MONGO_URI).asPromise();
  console.log(`Database: ${conn.host}/${conn.name}`);
  console.log(`Saving to: ${dir}`);

  const cols = (await conn.db.listCollections().toArray()).filter((c) => !c.name.startsWith("system."));
  let totalDocs = 0;

  for (const { name: colName } of cols) {
    const file = path.join(dir, `${colName}.json`);
    const fd = fs.openSync(file, "w");
    fs.writeSync(fd, "[\n");
    let n = 0;
    for await (const doc of conn.db.collection(colName).find({})) {
      fs.writeSync(fd, (n ? ",\n" : "") + EJSON.stringify(doc, { relaxed: false }));
      n += 1;
    }
    fs.writeSync(fd, "\n]\n");
    fs.closeSync(fd);
    totalDocs += n;
    console.log(`  ${colName}: ${n} documents`);
  }

  console.log(`DONE. ${cols.length} collections, ${totalDocs} documents saved in ${dir}`);
  await conn.close();
  process.exit(0);
})().catch((e) => { console.error("Failed:", e.message); process.exit(1); });