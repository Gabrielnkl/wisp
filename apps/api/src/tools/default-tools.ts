import { calculatorTool } from "./calculator.js";
import { currentTimeTool } from "./current-time.js";
import { listNotesTool, createNoteTool } from "./notes-tools.js";
import { ToolRegistry } from "./tool-registry.js";
import { webSearchTool } from "./web-search.js";

export function createDefaultToolRegistry(): ToolRegistry {
  return new ToolRegistry()
    .register(calculatorTool)
    .register(currentTimeTool)
    .register(webSearchTool)
    .register(createNoteTool)
    .register(listNotesTool);
}
