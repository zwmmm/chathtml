import { resolve } from "node:path";
import { chathtmlInventory, loadSkill } from "../server/skill";
import { visualizeInventory } from "../server/visualize";

async function main() {
  const directory = resolve(process.argv[2] ?? ".");
  if (!await loadSkill(directory, chathtmlInventory)) throw new Error("ChatHTML skill is missing.");
  console.log("ChatHTML skill verified.");
  const skill = await loadSkill(directory, visualizeInventory);
  if (!skill) throw new Error("Complete Visualize bundle is missing.");
  console.log("Visualize " + skill.version + " verified (" + visualizeInventory.files.length + " files).");
}

void main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
