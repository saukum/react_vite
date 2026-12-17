import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "react-vite",
		compatibilityDate: "2026-12-16",
		entrypoint,
		assets: {
			notFoundHandling: "single-page-application",
			// Без этого запросы к /api/* получили бы index.html вместо ответа Worker.
			runWorkerFirst: ["/api/*"],
		},
		env: {
			// Workers AI. В локальной разработке ходит в удалённый Cloudflare.
			AI: bindings.ai({ dev: { remote: true } }),
		},
	},
});
