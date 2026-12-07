import { env } from '../server/config/env.js';
import { createApp } from '../server/app.js';

const app = createApp({ config: env });

export default app;
