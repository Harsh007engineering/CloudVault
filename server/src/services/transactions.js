const mongoose = require('mongoose');
mongoose.set('transactionAsyncLocalStorage', true);
module.exports = (work) => mongoose.connection.transaction(work);
