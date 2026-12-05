// Worker entry point: Astro handles HTTP requests; this file adds the audit
// Workflow class and the scheduled (cron) handler.
import astro from '@astrojs/cloudflare/entrypoints/server';
import { runDailyDigest } from './server/notify';

export { AuditWorkflow } from './workflows/audit';

export default {
  fetch: astro.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runDailyDigest(env));
  },
} satisfies ExportedHandler<Env>;
