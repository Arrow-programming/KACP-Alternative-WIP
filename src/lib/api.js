export const basepath = "/KACP-Alternative-WIP";

export async function apiGet(path, params, session) {
  return await (
    await fetch(`${basepath}${path}?${new URLSearchParams(params)}`, {
      headers: session ? { Authorization: `Bearer ${session.access_token}` } : {}
    })
  ).json();
}