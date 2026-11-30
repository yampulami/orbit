import { describe, expect, it } from "vitest";
import { alumniLine, findAlumni, parseAlumniQuery } from "./alumniSearch";
import type { Alum } from "./alumni";

const person = (id: string, over: Partial<Alum> = {}): Alum => ({ id, name: id.toUpperCase(), gradYear: 2023, field: "", company: "", jobTitle: "", industry: "", about: "", ...over });

describe("parseAlumniQuery", () => {
  it("spots the words that mean graduates", () => {
    for (const q of ["alumni", "Alum", "alums", "graduates", "grad"]) expect(parseAlumniQuery(q)).toEqual({ terms: "" });
    expect(parseAlumniQuery("alumni nursing")).toEqual({ terms: "nursing" });
    expect(parseAlumniQuery("graduates working at JP Morgan")).toEqual({ terms: "jp morgan" });
  });
  it("reads a class year", () => {
    expect(parseAlumniQuery("class of 2026")).toEqual({ terms: "", year: 2026 });
    expect(parseAlumniQuery("class of '24 chess")).toEqual({ terms: "chess", year: 2024 });
  });
  it("leaves ordinary searches alone, unless the Alumni button is on", () => {
    expect(parseAlumniQuery("chess club")).toBeNull();
    expect(parseAlumniQuery("gradient maps")).toBeNull();
    expect(parseAlumniQuery("chess", true)).toEqual({ terms: "chess" });
  });
});

describe("findAlumni", () => {
  const list = [person("old", { gradYear: 2020, company: "JP Morgan", industry: "Finance" }), person("new", { gradYear: 2025, field: "Nursing" }), person("mine", { gradYear: 2019 })];
  const by = new Map([["mine", [{ id: "c1", name: "Nepali Students", mine: true }]]]);
  it("puts people from your clubs first, then newer classes", () => {
    expect(findAlumni(list, { terms: "" }, by).map((a) => a.id)).toEqual(["mine", "new", "old"]);
  });
  it("matches work, study, clubs and year", () => {
    expect(findAlumni(list, { terms: "jp morgan" }, by).map((a) => a.id)).toEqual(["old"]);
    expect(findAlumni(list, { terms: "nepali" }, by).map((a) => a.id)).toEqual(["mine"]);
    expect(findAlumni(list, { terms: "morgan finance" }, by).map((a) => a.id)).toEqual(["old"]);
    expect(findAlumni(list, { terms: "", year: 2025 }, by).map((a) => a.id)).toEqual(["new"]);
    expect(findAlumni(list, { terms: "law" }, by)).toEqual([]);
  });
  it("describes a graduate, including one with no work details", () => {
    expect(alumniLine(person("a", { jobTitle: "Analyst", company: "Acme" }), [])).toBe("Analyst at Acme · Class of 2023");
    expect(alumniLine(person("mine"), by.get("mine")!)).toBe("Class of 2023 · You share Nepali Students");
  });
});
