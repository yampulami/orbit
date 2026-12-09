import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
export default { plugins: [react(), tailwindcss(), viteSingleFile()] };
