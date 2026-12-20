// usage:
// router.get("/api/abc", genericGet(["param1", "param2"], ({ param1, param2 }) => supabase.abc(param1, param2)))
export function genericGet(paramNames, getSqlQuery) {
  return async (req, res) => {
    for (const paramName of paramNames) {
      if (!Object.hasOwn(req.query, paramName)) return res.status(400).json({ message: `Request query parameter '${paramName}' not found` });
    }
    try {
      const out = await getSqlQuery(req.query);
      return (out.error ? res.status(400) : res.status(200)).json(out);
    } catch (e) {
      console.log(e)
      return res.status(400).json({ message: e });
    }
  };
}