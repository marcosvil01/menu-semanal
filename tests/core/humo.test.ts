import loadHighs from "highs";
import { expect, test } from "vitest";

test("highs resuelve un entero simple", async () => {
  const highs = await loadHighs();
  const r = highs.solve(
    "Maximize\n obj: x\nSubject To\n c: x <= 3\nGenerals\n x\nEnd",
    { output_flag: false },
  );
  if (r.Status !== "Optimal") throw new Error(`estado inesperado: ${r.Status}`);
  expect(r.Columns.x.Primal).toBe(3);
});
