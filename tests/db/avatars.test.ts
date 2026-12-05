import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

try {
  process.loadEnvFile(".env.local");
} catch {
  /* env may come from the shell */
}
const ADMIN_DB = process.env.ADMIN_DATABASE_URL;

describe.skipIf(process.env.RUN_DB_TESTS !== "1" || !ADMIN_DB)("google / telegram photos become avatars", () => {
  let pg: Client;
  const ids: string[] = [];
  beforeAll(async () => {
    pg = new Client({ connectionString: ADMIN_DB });
    await pg.connect();
  });
  afterAll(async () => {
    if (ids.length) await pg.query(`delete from better_auth."user" where id = any($1)`, [ids]);
    await pg?.end();
  });

  const signUp = async (image: string | null) => {
    const id = randomUUID();
    ids.push(id);
    await pg.query(
      `insert into better_auth."user" (id, name, email, "emailVerified", image, "createdAt", "updatedAt") values ($1, 'Тест', $2, true, $3, now(), now())`,
      [id, `${id}@example.com`, image],
    );
    return id;
  };
  const avatar = async (id: string) => (await pg.query(`select avatar_url from public.profiles where id = $1`, [id])).rows[0].avatar_url;
  const setImage = (id: string, image: string) => pg.query(`update better_auth."user" set image = $2 where id = $1`, [id, image]);

  it("copies the photo on sign-up and follows later changes", async () => {
    const id = await signUp("https://lh3.googleusercontent.com/a/photo=s96-c");
    expect(await avatar(id)).toBe("https://lh3.googleusercontent.com/a/photo=s96-c");
    await setImage(id, "https://t.me/i/userpic/320/abc.jpg");
    expect(await avatar(id)).toBe("https://t.me/i/userpic/320/abc.jpg");
  });

  it("never overwrites an avatar the user set and ignores non-https", async () => {
    const plain = await signUp("http://insecure.example/a.jpg");
    expect(await avatar(plain)).toBeNull();

    const own = await signUp(null);
    await pg.query(`update public.profiles set avatar_url = 'https://cdn.example/mine.webp' where id = $1`, [own]);
    await setImage(own, "https://lh3.googleusercontent.com/a/other");
    expect(await avatar(own)).toBe("https://cdn.example/mine.webp");
  });
});
