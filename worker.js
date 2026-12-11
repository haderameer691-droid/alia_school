importScripts("solver.js");

self.onmessage = async function (e) {
  const { id, kind, input, seed, grid, opts } = e.data || {};
  try {
    if (kind === "repair") {
      const result = await self.Solver.repair(input, grid, opts || {});
      self.postMessage({ id, type: "done", result });
    } else {
      const result = await self.Solver.solve(input, {
        seed,
        onProgress: (p) => self.postMessage({ id, type: "progress", p })
      });
      self.postMessage({ id, type: "done", result });
    }
  } catch (err) {
    self.postMessage({
      id,
      type: "error",
      message: (err && err.message) || String(err)
    });
  }
};
