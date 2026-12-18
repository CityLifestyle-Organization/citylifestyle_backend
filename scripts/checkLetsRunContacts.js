// scripts/checkLetsRunContacts.js
//
// Run:  node scripts/checkLetsRunContacts.js
// Shows WHY Let's Run contacts are not coming in the Contact Book.
// Read-only: nothing is changed in any database.
require("dotenv").config();
const mongoose = require("mongoose");

const line = (t) => console.log(`\n=== ${t} ===`);

(async () => {
  line("1. .env");
  console.log("APP_TAG            :", process.env.APP_TAG || "(not set -> defaults to 'cl')");
  console.log("LETS_RUN_MONGO_URI :", process.env.LETS_RUN_MONGO_URI ? "set" : "NOT SET");
  if (!process.env.LETS_RUN_MONGO_URI) return;

  const conn = await mongoose
    .createConnection(process.env.LETS_RUN_MONGO_URI, { serverSelectionTimeoutMS: 8000 })
    .asPromise();
  console.log("connected to DB    :", conn.name);

  line("2. collections in the Let's Run DB");
  const cols = (await conn.db.listCollections().toArray()).map((c) => c.name);
  console.log(cols.join(", "));

  const pick = cols.includes("contactbooks") ? "contactbooks" : null;
  if (!pick) {
    console.log('\n!! Collection "contactbooks" does not exist in this DB. The sync reads ONLY this collection.');
    return;
  }
  const col = conn.db.collection(pick);

  line('3. "contactbooks" counts');
  const total = await col.countDocuments({});
  const tagLr = await col.countDocuments({ tags: "lr" });
  console.log("total rows          :", total);
  console.log('rows with tags "lr" :', tagLr, "(the sync copies ONLY these)");

  const tagStats = await col
    .aggregate([{ $unwind: { path: "$tags", preserveNullAndEmptyArrays: true } }, { $group: { _id: "$tags", n: { $sum: 1 } } }])
    .toArray();
  console.log("tags found          :", JSON.stringify(tagStats));

  line("4. mobile format (the sync accepts only 10 digits starting 6-9)");
  const rows = await col.find({}).limit(2000).toArray();
  let ok = 0;
  let with91 = 0;
  let noName = 0;
  let other = 0;
  rows.forEach((r) => {
    const m = String(r.mobile ?? "").replace(/\s+/g, " ").trim();
    if (!String(r.name ?? "").trim()) noName += 1;
    if (/^[6-9]\d{9}$/.test(m)) ok += 1;
    else if (/^91[6-9]\d{9}$/.test(m)) with91 += 1;
    else other += 1;
  });
  console.log(`checked ${rows.length} rows -> ok: ${ok}, "91"+10 digits (SKIPPED by sync): ${with91}, other/invalid (SKIPPED): ${other}, no name (SKIPPED): ${noName}`);
  console.log("sample row          :", JSON.stringify(rows[0] || {}, null, 2).slice(0, 700));

  line("5. this app's Contact Book (Member)");
  require("../models/member.model");
  require("../models/contactSyncMeta.model");
  const connectDB = require("../config/db");
  await connectDB();
  const Member = mongoose.model("Member");
  const Meta = mongoose.model("ContactSyncMeta");
  console.log('members with sources "lr":', await Member.countDocuments({ sources: "lr" }));
  console.log("sync meta           :", JSON.stringify(await Meta.find({}).lean()));
  console.log("this app DB         :", mongoose.connection.name);
})()
  .catch((e) => console.error("FAILED:", e.message))
  .finally(() => setTimeout(() => process.exit(0), 300));