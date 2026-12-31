import { describe, expect, test } from "bun:test";
import { readPageId } from "./readPageId";

const ID = "aB3_-xYz0123456789AbCd";

describe("readPageId", () => {
  test("reads the id after /p/", () => {
    expect(ID).toHaveLength(22);
    expect(readPageId(`/p/${ID}`)).toBe(ID);
  });

  test("allows one trailing slash", () => {
    expect(readPageId(`/p/${ID}/`)).toBe(ID);
  });

  test("refuses an id of the wrong length", () => {
    expect(readPageId("/p/short")).toBeNull();
    expect(readPageId(`/p/${ID}x`)).toBeNull();
  });

  test("refuses characters outside base64url", () => {
    expect(readPageId(`/p/${ID.slice(0, 21)}.`)).toBeNull();
  });

  test("refuses an empty id", () => {
    expect(readPageId("/p/")).toBeNull();
  });

  test("refuses a deeper path", () => {
    expect(readPageId(`/p/${ID}/x`)).toBeNull();
  });

  test("refuses another prefix", () => {
    expect(readPageId(`/elsewhere/${ID}`)).toBeNull();
    expect(readPageId(`/x/p/${ID}`)).toBeNull();
  });
});
