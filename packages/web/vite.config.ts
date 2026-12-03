import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite"
import path from "path";
import honoDevPlugin from "./vite/plugins/hono-dev-plugin";

const root = path.resolve(__dirname, "../..");

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, root, '');
	Object.assign(process.env, env);

	return {
		plugins: [honoDevPlugin(), react(), tailwind()],
		resolve: {
			alias: {
				"@": path.resolve(__dirname, "./src/web"),
			},
			dedupe: [
				"react",
				"react-dom",
				"react-dom/client",
				"react/jsx-runtime",
				"react/jsx-dev-runtime",
				"@tanstack/react-query",
				"wouter",
			],
		},
		optimizeDeps: {
			include: [
				"react",
				"react-dom",
				"react-dom/client",
				"react/jsx-runtime",
				"react/jsx-dev-runtime",
				"@tanstack/react-query",
				"wouter",
				"lucide-react",
				"clsx",
				"tailwind-merge",
				"hono/client",
				"@runablehq/website-runtime",
				"react-hook-form",
				"@radix-ui/react-slot",
				"class-variance-authority",
			],
		},
		server: {
			host: "0.0.0.0",
			port: 3000,
			allowedHosts: true,
			hmr: false,
			cors: false
		}
	};
});
