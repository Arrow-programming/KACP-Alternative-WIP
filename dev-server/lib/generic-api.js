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
      return res.status(400).json({ message: e });
    }
  };
}