import { createApp } from './app.ts';
import { loadConfig } from './config/env.ts';

const config = loadConfig();
const app = createApp({ config });

app.listen(config.port, () => {
  console.info(
    `[HydrateLoop Backend] Listening on http://localhost:${config.port} (${config.nodeEnv})`,
  );
  if (!config.resendApiKey) {
    console.info(
      '[HydrateLoop Backend] RESEND_API_KEY not set — OTP emails use dev console mode.',
    );
  }
});
