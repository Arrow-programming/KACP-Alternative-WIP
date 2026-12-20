export const basepath = `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');

export async function apiGet(path, params = {}, session) {
  return await (
    await fetch(`${basepath}${path}?${new URLSearchParams(params)}`, {
      headers: session ? { Authorization: `Bearer ${session.access_token}` } : {}
    })
  ).json();
}

export async function apiPost(path, body = {}, session) {
  return await (
    await fetch(`${basepath}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(session && { Authorization: `Bearer ${session.access_token}` })
      },
      body: JSON.stringify(body)
    })
  ).json();
}