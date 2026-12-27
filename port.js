function parsePort(value = '3000') {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new RangeError('PORT must be an integer from 1 to 65535');
  }
  return port;
}

module.exports = parsePort;
