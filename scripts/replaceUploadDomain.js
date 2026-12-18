// Parv used to run on https://api.citylifestyleindia.com. That address now belongs to
// the City Lifestyle backend, so every photo / QR / ticket URL saved in the PARV database
// ("https://api.citylifestyleindia.com/uploads/...") must now point to the Parv API domain.
// This script replaces the old address with the new one in EVERY collection of the database.
//
// Run it from the PARV backend folder (its .env MONGO_URI = Parv database):
//   node scripts/replaceUploadDomain.js --to https://<parv-api-domain>          -> dry run
//   node scripts/replaceUploadDomain.js --to https://<parv-api-domain> --apply  -> really change
//
//   --from  old address (default https://api.citylifestyleindia.com)
//   --to    new address, no trailing slash, no /api  (required)
//
// Only the text "<from>/uploads/" is replaced, nothing else. Safe to run twice.
// BACK UP the database (mongodump) before --apply.
require("dotenv").config();
const mongoose = require("mongoose");

const arg = (name, def = "") => {
  const i = process.argv.indexOf(name);
  return i > -1 ? String(process.argv[i + 1] || "").trim() : def;
};
const APPLY = process.argv.includes("--apply");
const FROM = arg("--from", "https://api.citylifestyleindia.com").replace(/\/+$/, "");
const TO = arg("--to").replace(/\/+$/, "");
const NEEDLE = `${FROM}/uploads/`;
const REPLACEMENT = `${TO}/uploads/`;

const isPlain = (v) => v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;

// Collects { "a.b.0.c": newString } for every string that contains the old address.
const collect = (value, prefix, out) => {
  if (typeof value === "string") {
    if (value.includes(NEEDLE)) out[prefix] = value.split(NEEDLE).join(REPLACEMENT);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => collect(v, prefix ? `${prefix}.${i}` : String(i), out));
  } else if (isPlain(value)) {
    for (const [k, v] of Object.entries(value)) collect(v, prefix ? `${prefix}.${k}` : k, out);
  }
};

(async () => {
  if (!TO || !/^https?:\/\//.test(TO)) throw new Error('Give the new address, e.g. --to https://parv-api.example.com');
  if (TO === FROM) throw new Error("--from and --to are the same.");
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not set in .env");

  const conn = await mongoose.createConnection(process.env.MONGO_URI).asPromise();
  console.log(`DB: ${conn.host}/${conn.name}`);
  console.log(`Replace  ${NEEDLE}  ->  ${REPLACEMENT}`);

  const cols = await conn.db.listCollections().toArray();
  let docsChanged = 0, fields = 0;

  for (const { name } of cols) {
    if (name.startsWith("system.")) continue;
    const col = conn.db.collection(name);
    let colDocs = 0, colFields = 0;
    for await (const doc of col.find({})) {
      const set = {};
      collect(doc, "", set);
      const keys = Object.keys(set).filter((k) => k !== "_id");
      if (!keys.length) continue;
      colDocs += 1; colFields += keys.length;
      if (APPLY) await col.updateOne({ _id: doc._id }, { $set: Object.fromEntries(keys.map((k) => [k, set[k]])) });
    }
    if (colDocs) console.log(`  ${name}: ${colDocs} documents, ${colFields} fields`);
    docsChanged += colDocs; fields += colFields;
  }

  console.log(`Total: ${docsChanged} documents, ${fields} fields ${APPLY ? "UPDATED" : "to update"}.`);
  if (!APPLY) console.log("DRY RUN - add --apply to really change.");
  await conn.close();
  process.exit(0);
})().catch((e) => { console.error("Failed:", e.message); process.exit(1); });