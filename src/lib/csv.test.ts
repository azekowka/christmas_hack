import { describe, expect, it } from "vitest";
import { parseCsv, parseInviteCsv } from "./csv";

describe("parseCsv", () => {
  it("reads comma, semicolon and tab separated files", () => {
    expect(parseCsv("a,b\nc,d")).toEqual([["a", "b"], ["c", "d"]]);
    expect(parseCsv("a;b\r\nc;d\r\n")).toEqual([["a", "b"], ["c", "d"]]);
    expect(parseCsv("a\tb\nc\td")).toEqual([["a", "b"], ["c", "d"]]);
  });

  it("handles quotes, doubled quotes, separators inside quotes and a BOM", () => {
    expect(parseCsv('﻿"Ахметова, Аружан";"say ""hi""";x')).toEqual([["Ахметова, Аружан", 'say "hi"', "x"]]);
  });

  it("skips empty lines", () => {
    expect(parseCsv("a,b\n\n,\nc,d\n")).toEqual([["a", "b"], ["c", "d"]]);
  });
});

describe("parseInviteCsv", () => {
  it("uses a header row in any column order and language", () => {
    const { rows, invalid } = parseInviteCsv(
      "Отдел;Почта;ФИО\nМаркетинг;Aruzhan@Company.kz;Аружан\nIT;bolat@company.kz;Болат",
    );
    expect(invalid).toBe(0);
    expect(rows).toEqual([
      { email: "aruzhan@company.kz", name: "Аружан", team: "Маркетинг" },
      { email: "bolat@company.kz", name: "Болат", team: "IT" },
    ]);
  });

  it("guesses columns without a header", () => {
    const { rows } = parseInviteCsv("Dana, dana@x.io, Sales\nerlan@x.io\n");
    expect(rows).toEqual([
      { email: "dana@x.io", name: "Dana", team: "Sales" },
      { email: "erlan@x.io", name: null, team: null },
    ]);
  });

  it("merges duplicates and counts rows without a valid e-mail", () => {
    const { rows, invalid } = parseInviteCsv("a@x.io,Anna\nA@X.IO,,HR\nno-email,Bob\n");
    expect(rows).toEqual([{ email: "a@x.io", name: "Anna", team: "HR" }]);
    expect(invalid).toBe(1);
  });
});
