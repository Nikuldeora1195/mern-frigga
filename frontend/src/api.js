import { useEffect, useState } from "react";
export async function api(path, method = "GET", body) {
  const token = sessionStorage.token;
  const response = await fetch(
    (import.meta.env.VITE_API_BASE_URL || "/api") + "/v1" + path,
    {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    },
  );
  if (response.status === 204) return;
  if (response.status === 401 && token === sessionStorage.token && token) {
    sessionStorage.removeItem("token");
    location.reload();
  }
  const json = await response.json();
  if (!response.ok)
    throw Object.assign(
      Error(
        json.error.details?.map((d) => d.path + " " + d.message).join(", ") ||
          json.error.message,
      ),
      { code: json.error.code, status: response.status },
    );
  return json.pagination ? json : json.data;
}
export async function all(path) {
  let rows = [];
  for (let page = 1; ; page++) {
    const { data, pagination } = await api(path + "?limit=100&page=" + page);
    rows.push(...data);
    if (rows.length >= pagination.total || !data.length) return rows;
  }
}
export function useLoad(key, load) {
  const [state, set] = useState({});
  const [version, retry] = useState(0);
  useEffect(() => {
    let active = true;
    load()
      .then((data) => {
        if (active) set({ key, data });
      })
      .catch((e) => {
        if (active) set({ key, error: e.message });
      });
    return () => {
      active = false;
    };
  }, [key, version]);
  return {
    ...(state.key === key ? state : {}),
    refresh: () => retry((n) => n + 1),
  };
}
