// The problem map must show only what people chose to share, and nothing about who they are.
import test from "node:test";
import assert from "node:assert/strict";
import { openDb } from "../lib/db.js";
import * as c from "../lib/complaints.js";
import { fitView, mapPoint, project, summarise, unproject } from "../lib/map.js";
import { parseHomeIntent } from "../lib/parse.js";

const base = { issue_type: "pothole", language: "en", problem: "Secret description", city: "Pune", place: "Hidden Lane", danger: false };
const here = { lat: 18.520430, lng: 73.856743 };

function setup() {
  const db = openDb(":memory:");
  const user = (phone) => db.prepare("INSERT INTO users (phone, pin_hash) VALUES (?, 'x')").run(phone).lastInsertRowid;
  const save = (id, extra) => c.saveComplaint(db, id, c.validateComplaint({ ...base, ...extra }));
  return { db, user, save };
}

test("positions are rounded to about 100 metres, even if the browser sends exact ones", () => {
  assert.deepEqual(mapPoint(here), { lat: 18.52, lng: 73.857 });
  for (const bad of [null, {}, { lat: "18.5", lng: 73 }, { lat: 91, lng: 0 }, { lat: 0, lng: 181 }, { lat: NaN, lng: 1 }]) {
    assert.equal(mapPoint(bad), null);
  }
  assert.equal(c.validateComplaint({ ...base, map: here }).map_lat, 18.52);
});

test("only opted-in reports appear, with no personal details", () => {
  const { db, user, save } = setup();
  const a = user("9000000001");
  save(a, { map: here });
  save(a, { location_url: "https://maps.google.com/?q=19.00000,74.00000" }); // a letter location is not consent
  const areas = c.mapAreas(db);
  assert.deepEqual(areas, [{ lat: 18.52, lng: 73.857, total: 1, types: [{ type: "pothole", count: 1 }] }]);
  assert.doesNotMatch(JSON.stringify(areas), /Secret|Hidden|9000000001|RC-|Pune/);
});

test("one account counts once per type in a spot; others add to it", () => {
  const { db, user, save } = setup();
  const a = user("9000000001");
  const b = user("9000000002");
  save(a, { map: here });
  save(a, { map: here });
  save(b, { map: here });
  save(b, { map: here, issue_type: "garbage" });
  const [area] = c.mapAreas(db);
  assert.equal(area.total, 3);
  assert.deepEqual(summarise([area]), { total: 3, areas: 1, top: "pothole" });
});

test("deleting removes a report and its position from the map", () => {
  const { db, user, save } = setup();
  const a = user("9000000001");
  save(a, { map: here });
  c.softDeleteAll(db, a);
  assert.deepEqual(c.mapAreas(db), []);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM complaints WHERE map_lat IS NOT NULL").get().n, 0);
});

test("map maths goes there and back, and the first view holds every area", () => {
  const p = project(18.52, 73.857, 14);
  const back = unproject(p.x, p.y, 14);
  assert.ok(Math.abs(back.lat - 18.52) < 1e-9 && Math.abs(back.lng - 73.857) < 1e-9);
  const areas = [{ lat: 18.50, lng: 73.84 }, { lat: 18.54, lng: 73.88 }];
  const view = fitView(areas, 320, 340);
  const centre = project(view.lat, view.lng, view.zoom);
  for (const area of areas) {
    const at = project(area.lat, area.lng, view.zoom);
    assert.ok(Math.abs(at.x - centre.x) <= 160 && Math.abs(at.y - centre.y) <= 170);
  }
  assert.equal(fitView([], 320, 340).zoom, 4);
});

test("the map can be opened by voice without taking over other requests", () => {
  for (const text of ["show the map", "problem map", "naksha dikhao", "नक्शा दिखाओ"]) assert.equal(parseHomeIntent(text), "map", text);
  assert.equal(parseHomeIntent("complaint karni hai"), "report");
  assert.equal(parseHomeIntent("meri complaint"), "status");
  assert.equal(parseHomeIntent("report karo map road pe gaddha"), "report");
});
