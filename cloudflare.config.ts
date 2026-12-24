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
			// Лимиты на /api/consult: каждый запрос — это платный вызов модели.
			// С одного IP — не больше 5 в минуту.
			RATE_LIMIT_IP: bindings.rateLimit({ namespace: "20261", simple: { limit: 5, period: 60 } }),
			// Со всех адресов вместе — не больше 60 в минуту (в пределах одного дата-центра).
			RATE_LIMIT_ALL: bindings.rateLimit({ namespace: "20262", simple: { limit: 60, period: 60 } }),
			// Фотостудия: каждый перевод и каждое фото — платный вызов модели. Не больше 12 в минуту на всё.
			RATE_LIMIT_STUDIO: bindings.rateLimit({ namespace: "20263", simple: { limit: 12, period: 60 } }),
			// Версии фото из «Фотостудии» и список заменённых на сайте (KV).
			PHOTOS: bindings.kv(),
			// Исходные фото из public/images: Worker отдаёт их модели.
			ASSETS: bindings.assets(),
			// Ключ доступа к «Фотостудии». Значение задаётся вне конфига (см. README).
			STUDIO_KEY: bindings.secret(),
		},
	},
});
