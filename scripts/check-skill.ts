import { resolve } from "node:path";
import { loadSkill } from "../server/skill";
import { visualizeInventory } from "../server/visualize";

async function main() {
  const skill = await loadSkill(resolve(process.argv[2] ?? "."), visualizeInventory);
  if (!skill) throw new Error("Complete Visualize bundle is missing.");
  console.log("Visualize " + skill.version + " verified (" + visualizeInventory.files.length + " files).");
}

void main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
