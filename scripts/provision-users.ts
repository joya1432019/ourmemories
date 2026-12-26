import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
loadEnv();
import bcrypt from "bcryptjs";
import { Pool } from "pg";
import { validatePasswordStrength } from "../src/lib/validation";

interface ProvisionInput {
  username: string;
  displayName: string;
  password: string;
}

function readAccountsFromEnv(): ProvisionInput[] {
  const accounts: ProvisionInput[] = [];
  for (const idx of [1, 2]) {
    const username = process.env[`OWNER_USER${idx}_USERNAME`]?.trim().toLowerCase();
    const displayName = process.env[`OWNER_USER${idx}_DISPLAY_NAME`]?.trim();
    const password = process.env[`OWNER_USER${idx}_PASSWORD`];
    if (username && displayName && password) {
      if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
        throw new Error(
          `OWNER_USER${idx}_USERNAME must be 3-32 chars (lowercase letters, numbers, ., _, -).`
        );
      }
      const pwError = validatePasswordStrength(password);
      if (pwError) {
        throw new Error(`OWNER_USER${idx}_PASSWORD invalid: ${pwError}`);
      }
      accounts.push({ username, displayName, password });
    }
  }
  if (accounts.length === 0) {
    throw new Error(
      "Set OWNER_USER1_* and OWNER_USER2_* variables in .env.local before running provision-users."
    );
  }
  if (accounts.length === 2 && accounts[0]?.username === accounts[1]?.username) {
    throw new Error("Both accounts must have distinct usernames.");
  }
  return accounts;
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required.");
  }
  const accounts = readAccountsFromEnv();

  const useSsl =
    process.env.DATABASE_SSL === "true" ||
    (process.env.DATABASE_SSL !== "false" &&
      !connectionString.includes("127.0.0.1") &&
      !connectionString.includes("localhost") &&
      process.env.NODE_ENV === "production");

  const pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: true } : undefined,
  });

  const client = await pool.connect();
  try {
    for (const acc of accounts) {
      const passwordHash = await bcrypt.hash(acc.password, 12);
      const existing = await client.query(
        "SELECT id FROM users WHERE username = $1",
        [acc.username]
      );

      if (existing.rowCount && existing.rowCount > 0) {
        await client.query(
          "UPDATE users SET display_name = $1, password_hash = $2, updated_at = NOW() WHERE username = $3",
          [acc.displayName, passwordHash, acc.username]
        );
        console.log(`[updated] ${acc.username} (${acc.displayName})`);
      } else {
        await client.query(
          "INSERT INTO users (username, display_name, password_hash) VALUES ($1, $2, $3)",
          [acc.username, acc.displayName, passwordHash]
        );
        console.log(`[created] ${acc.username} (${acc.displayName})`);
      }
    }

    const total = await client.query("SELECT COUNT(*)::int AS count FROM users");
    console.log(`Provisioning complete. Total authorized accounts: ${total.rows[0]?.count ?? 0}/2`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Provisioning failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
