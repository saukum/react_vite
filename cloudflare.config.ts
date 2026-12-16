import { defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "react-vite",
		compatibilityDate: "2026-12-16",
		assets: {
			notFoundHandling: "single-page-application",
		},
	},
});
