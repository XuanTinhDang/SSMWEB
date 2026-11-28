const { dataMode } = require('../config/appConfig');

// DATA_MODE=sql: the databases of SSM (central + one per factory); demo: sample data in memory (admin / admin).
module.exports = dataMode === 'sql' ? require('./sqlRepository') : require('./demo/demoRepository');
