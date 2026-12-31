import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { createMuseTestDatabase } from "./createMuseTestDatabase";

test("the local account fixture starts with an empty, isolated Muse database", () => {
  const database = createMuseTestDatabase();
  try {
    expect(database.path).not.toBe(process.env.DATABASE_PATH);
    expect(database.sqlite.query("SELECT id FROM users").all()).toEqual([]);
    expect(database.sqlite.query("SELECT id FROM sessions").all()).toEqual([]);
    expect(
      database.sqlite
        .query("SELECT name FROM sqlite_master WHERE name='waitlist_signups'")
        .get()
    ).toBeNull();
  } finally {
    database.cleanup();
  }
  expect(existsSync(database.path)).toBe(false);
});
