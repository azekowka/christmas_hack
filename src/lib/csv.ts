/**
 * Small CSV reader for participant imports. Handles what Excel and Google
 * Sheets actually produce: "," / ";" / tab separators, quoted cells with
 * doubled quotes, CRLF line ends and a UTF-8 BOM.
 */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const count = (d: string) => firstLine.split(d).length - 1;
  const delimiter = [";", "\t"].reduce((best, d) => (count(d) > count(best) ? d : best), ",");

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

export type InviteRow = { email: string; name: string | null; team: string | null };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const HEADERS = {
  email: /^(e-?mail|mail|почта|эл\.? ?почта|электронная почта|пошта|электрондық пошта)$/i,
  name: /^(name|full ?name|имя|фио|имя и фамилия|аты|аты-жөні)$/i,
  team: /^(team|department|dept|отдел|команда|подразделение|бөлім)$/i,
};

const clip = (s: string | undefined) => {
  const v = (s ?? "").trim().slice(0, 60);
  return v === "" ? null : v;
};

/**
 * Turns a CSV of "name, e-mail, department" into invite rows. Columns are
 * taken from a header row when there is one, otherwise guessed per row:
 * the cell with "@" is the e-mail, the next ones are name and department.
 * Duplicates (by e-mail) are merged; rows without a valid e-mail counted.
 */
export function parseInviteCsv(text: string): { rows: InviteRow[]; invalid: number } {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], invalid: 0 };

  const head = table[0].map((c) => c.toLowerCase());
  const hasHeader = !table[0].some((c) => EMAIL.test(c)) && head.some((c) => HEADERS.email.test(c));
  const col = hasHeader
    ? {
        email: head.findIndex((c) => HEADERS.email.test(c)),
        name: head.findIndex((c) => HEADERS.name.test(c)),
        team: head.findIndex((c) => HEADERS.team.test(c)),
      }
    : null;

  const byEmail = new Map<string, InviteRow>();
  let invalid = 0;
  for (const cells of hasHeader ? table.slice(1) : table) {
    let email: string;
    let name: string | null;
    let team: string | null;
    if (col) {
      email = cells[col.email] ?? "";
      name = clip(col.name >= 0 ? cells[col.name] : undefined);
      team = clip(col.team >= 0 ? cells[col.team] : undefined);
    } else {
      const at = cells.findIndex((c) => EMAIL.test(c));
      email = at >= 0 ? cells[at] : "";
      const rest = cells.filter((_, i) => i !== at);
      name = clip(rest[0]);
      team = clip(rest[1]);
    }
    email = email.trim().toLowerCase().replace(/^mailto:/, "");
    if (!EMAIL.test(email) || email.length > 254) {
      invalid++;
      continue;
    }
    const prev = byEmail.get(email);
    byEmail.set(email, { email, name: name ?? prev?.name ?? null, team: team ?? prev?.team ?? null });
  }
  return { rows: [...byEmail.values()], invalid };
}
