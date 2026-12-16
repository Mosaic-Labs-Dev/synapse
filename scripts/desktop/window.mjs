import { fileURLToPath, URL } from "node:url";
import { launch } from "./host.mjs";

launch(fileURLToPath(new URL("./study.mjs", import.meta.url)));
