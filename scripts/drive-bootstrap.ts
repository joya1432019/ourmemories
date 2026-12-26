import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
loadEnv();
import { saveOAuthTokensAndProvisionFolders } from "../src/lib/drive";

/**
 * Optional one-time CLI bootstrap if you already obtained GOOGLE_REFRESH_TOKEN
 * from the dedicated Google account. Encrypts and saves it in PostgreSQL and
 * provisions OUR_MEMORIES_STORAGE/{Photos,Videos,Albums,Thumbnails}.
 */
async function main() {
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();
  if (!refreshToken) {
    throw new Error(
      "GOOGLE_REFRESH_TOKEN is not set. You can also connect interactively via /settings -> Connect Google Drive."
    );
  }
  const result = await saveOAuthTokensAndProvisionFolders({ refreshToken });
  console.log("Google Drive connected successfully.");
  console.log("Account:", result.accountEmail ?? "unknown");
  console.log("Folders provisioned:", result.folders);
  process.exit(0);
}

main().catch((err) => {
  console.error("Drive bootstrap failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
