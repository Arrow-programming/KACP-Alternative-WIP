export const basepath = "/KACP-Alternative-WIP";

export async function apiGet(path, params) {
  return await (await fetch(`${basepath}${path}?${new URLSearchParams(params)}`)).json();
}