// Runs once when the server starts.
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";

export default function nitroPlugin() {
  // Node gives each address of a host 250 ms to connect. From Seoul the prayer-time source can need longer, and every
  // attempt then fails with ETIMEDOUT. FETCH_TIMEOUT_MS still bounds the whole request.
  setDefaultAutoSelectFamilyAttemptTimeout(2_000);
}
