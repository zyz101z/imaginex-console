// node scripts/feedback.test.mjs   (Node 22.18+/24: imports the TypeScript file directly)
// Hostile-input tests for the player feedback filter (src/lib/feedback.ts).
import { parseFeedback, cleanMessage, MAX_MESSAGE } from "../src/lib/feedback.ts";
const G = new Set(["gridiron-gm", "last-bastion"]);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const P = (o) => parseFeedback(typeof o === "string" ? o : JSON.stringify(o), G);
const good = { gameId: "gridiron-gm", kind: "bug", message: "The kick distance looked wrong", ctx: { version: "20261214c", screen: "390x844", where: "S1 W3 season roster" } };

let r = P(good);
ok(r.ok && r.entry.message === good.message && r.entry.ctx.version === "20261214c" && r.entry.ctx.screen === "390x844" && r.entry.ctx.where === good.ctx.where, "a normal message is accepted unchanged");
ok(Object.keys(r.entry).sort().join() === "ctx,gameId,kind,message", "the stored record has exactly four fields");
// shape and size
ok(!P("").ok && !P("not json").ok && !P("[]").ok && !P("null").ok && !P('"hi"').ok, "non-object bodies are rejected");
ok(P("x".repeat(4001)).status === 413, "an oversized body is rejected before it is parsed");
ok(!P({ ...good, message: "a".repeat(MAX_MESSAGE + 1) }).ok, "a message over the limit is rejected");
ok(!P({ ...good, message: "hey" }).ok && !P({ ...good, message: "   \n\n   " }).ok && !P({ ...good, message: 12345 }).ok && !P({ ...good, message: { a: 1 } }).ok, "short, blank and non-text messages are rejected");
ok(!P({ ...good, gameId: "nope" }).ok && !P({ ...good, gameId: "../../etc" }).ok && !P({ ...good, gameId: ["gridiron-gm"] }).ok, "unknown game ids are rejected");
ok(!P({ ...good, kind: "admin" }).ok && !P({ ...good, kind: "__proto__" }).ok && !P({ ...good, kind: "toString" }).ok, "unknown kinds are rejected");
// extra or poisoned fields never reach the record
r = P({ ...good, id: "x", t: 1, country: "ZZ", admin: true, extra: "<script>", __proto__: { polluted: 1 }, constructor: { prototype: { polluted: 1 } } });
ok(r.ok && !("admin" in r.entry) && !("extra" in r.entry) && !("id" in r.entry) && !("country" in r.entry) && ({}).polluted === undefined, "extra fields are dropped and cannot poison shared objects");
r = P('{"gameId":"gridiron-gm","kind":"bug","message":"hello there","__proto__":{"polluted":true},"ctx":{"__proto__":{"polluted":true}}}');
ok(r.ok && ({}).polluted === undefined && r.entry.ctx.polluted === undefined, "a __proto__ key in the body does nothing");
// context fields
r = P({ ...good, ctx: { version: "<img src=x onerror=1>", screen: "390x844; DROP", where: "a\nb", other: "x" } });
ok(r.ok && Object.keys(r.entry.ctx).length === 0, "context values that are not plain short codes are dropped");
r = P({ ...good, ctx: "nope" }); ok(r.ok && Object.keys(r.entry.ctx).length === 0, "a non-object context is ignored");
r = P({ ...good, ctx: { where: "x".repeat(61) } }); ok(r.ok && !r.entry.ctx.where, "an over-long context value is dropped");
// text cleaning
ok(cleanMessage("a\u0000b\u0007c\u001bd") === "abcd", "control characters are removed");
ok(cleanMessage("safe‮gnp.exe") === "safegnp.exe" && cleanMessage("a​b⁦c﻿d") === "abcd", "invisible and text-direction characters are removed");
ok(cleanMessage("a\r\n\r\n\r\n\r\n\r\nb") === "a\n\nb" && cleanMessage("a" + " ".repeat(40) + "b") === "a  b", "blank-line and space flooding is collapsed");
r = P({ ...good, message: '<script>alert(1)</script> <a href="javascript:x">x</a> =HYPERLINK("http://x")' });
ok(r.ok && r.entry.message.includes("<script>"), "markup is kept as plain text (the inbox page escapes it; it is never run)");
// honeypot
r = P({ ...good, website: "http://spam.example" }); ok(!r.ok && r.silent === true && r.status === 200, "a filled honeypot field is dropped without telling the sender");
ok(P({ ...good, website: "" }).ok, "an empty honeypot field is fine");
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
