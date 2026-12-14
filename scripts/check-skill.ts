import { resolve } from "node:path";
import { loadSkill } from "../server/skill";
import { visualizeInventory } from "../server/visualize";

async function main() {
  const skill = await loadSkill(resolve(process.argv.slice(2).find((arg) => arg !== "--optional") ?? "."), visualizeInventory);
  if (!skill) {
    if (process.argv.includes("--optional")) {
      console.log("Visualize bundle absent. Skill discovery will be disabled.");
      return;
    }
    throw new Error("Complete Visualize bundle is missing.");
  }
  console.log("Visualize " + skill.version + " verified (" + visualizeInventory.files.length + " files).");
}

void main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
