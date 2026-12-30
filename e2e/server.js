// Starts Tack for browser tests with the fake model. It never reads .env.
const app = require('../server');
const { scripted, party } = require('./fake-model');

app.locals.signUpLimit = 1000; // The whole suite signs up from one address.
app.start(scripted(...party));
