import { hc } from "hono/client";
import type { AppType } from "../../api";
import { getStaffToken } from "./staff-auth";
import { getCustomerToken } from "./customer-auth";

const client = hc<AppType>("/", {
  fetch: (input, init) => {
    const requestUrl = input instanceof Request ? input.url : String(input);
    const staffRequest =
      /\/api\/(staff-auth|admin|procurement|riders|seed|pickup-points)(?:\/|$)/.test(requestUrl) ||
      /\/api\/orders\/[^/]+\/status(?:\?|$)/.test(requestUrl);
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
    if (!headers.has("Authorization")) {
      const token = staffRequest ? getStaffToken() : getCustomerToken();
      if (token) headers.set("Authorization", `Bearer ${token}`);
    }
    return fetch(input, { ...init, headers });
  },
});
export const api = client.api;

// Session management for cart
export function getSessionId(): string {
  let sid = localStorage.getItem("beimma_session") || localStorage.getItem("darco_session");
  if (!sid) {
    sid = "sess_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("beimma_session", sid);
  }
  localStorage.setItem("beimma_session", sid);
  return sid;
}
