const app = require('./app');
const config = require('./config/env');

app.listen(config.port, () => {
  console.log('Laundry API running at http://localhost:' + config.port);
  console.log('Health check: http://localhost:' + config.port + '/api/health');
});
