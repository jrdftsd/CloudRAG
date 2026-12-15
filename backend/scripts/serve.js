import { resolve } from 'node:path';
import { root } from './validateBaseline.js';
import { createAnswerService } from '../src/generation/service.js';
import { serverGenerationConfigPath } from '../src/server/generationProfile.js';
import { createApp } from '../src/server/app.js';
import { serverListenHost } from '../src/server/listenHost.js';
import { createVersioningReviewService } from '../src/review/service.js';
import { createPublicAccessReviewService } from '../src/review/publicAccessService.js';
import { createRetentionReviewService } from '../src/review/retentionService.js';
try {
  const generationConfigPath = serverGenerationConfigPath(process.argv.slice(2));
  const service = await createAnswerService({ generationConfigPath });
  const reviewService = await createVersioningReviewService();
  const publicAccessReviewService = await createPublicAccessReviewService();
  const retentionReviewService = await createRetentionReviewService();
  const app = createApp(service, { frontendDir: resolve(root, 'frontend/dist'), reviewService, publicAccessReviewService, retentionReviewService });
  const server = app.listen(3001, serverListenHost(), () => console.log(`CloudRAG: http://127.0.0.1:3001; ${service.info.provider} answers, ${service.info.model}`));
  server.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { server.close(); server.closeAllConnections(); });
} catch (error) { console.error(error.message); process.exitCode = 1; }
