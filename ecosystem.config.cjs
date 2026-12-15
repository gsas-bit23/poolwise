// Start with: pm2 start ecosystem.config.cjs
// Long polling allows one running copy per bot token, so keep instances at 1.
module.exports = {
  apps: [{
    name: 'poolwise-bot',
    cwd: __dirname,
    script: 'apps/bot/src/index.ts',
    interpreter: 'node',
    node_args: '--env-file-if-exists=.env',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    exp_backoff_restart_delay: 1000,
    max_restarts: 20,
    max_memory_restart: '300M',
    kill_timeout: 5000,
    time: true,
  }],
};
