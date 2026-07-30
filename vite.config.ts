import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/the-alibi/",
  plugins: [react()],
});
