// usage:
// router.get("/api/abc", genericGet(["param1", "param2"], ({ param1, param2 }, token) => supabase.abc(param1, param2)))
// router.get("/api/abc", genericGet(["param1", "param2"], ({ param1, param2 }, authToken) => authSupabase(authToken).abc(param1, param2)))
export function genericGet(paramNames, getSqlQuery) {
  return async (req, res) => {
    for (const paramName of paramNames) {
      if (!Object.hasOwn(req.query, paramName)) return res.status(400).json({ message: `Request query parameter '${paramName}' not found` });
    }
    const authToken = req.headers.authorization?.split(" ")?.[1];
    try {
      const out = await getSqlQuery(req.query, authToken);
      return (out.error ? res.status(400) : res.status(200)).json(out);
    } catch (e) {
      return res.status(400).json({ message: e instanceof Error ? e.message : String(e) });
    }
  };
}

// usage:
// router.post("/api/abc", genericPost(["body1", "body2"], ({ body1, body2 }, token) => supabase.abc(param1, param2)))
// router.post("/api/abc", genericPost(["body1", "body2"], ({ body1, body2 }, authToken) => authSupabase(authToken).abc(param1, param2)))
export function genericPost(bodyParamNames, getSqlQuery) {
  return async (req, res) => {
    for (const bodyParamName of bodyParamNames) {
      if (!Object.hasOwn(req.body, bodyParamName)) return res.status(400).json({ message: `Request body parameter '${bodyParamName}' not found` });
    }
    const authToken = req.headers.authorization?.split(" ")?.[1];
    try {
      const out = await getSqlQuery(req.body, authToken);
      return (out.error ? res.status(400) : res.status(200)).json(out);
    } catch (e) {
      return res.status(400).json({ message: e instanceof Error ? e.message : String(e) });
    }
  };
}