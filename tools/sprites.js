// Reads src/sprites.svg and gives every symbol as an image address: { coin: 'data:image/svg+xml,...' }. Used by build.js and sprite-sheet.js.
const fs = require('fs'), path = require('path');
module.exports = () => Object.fromEntries([...fs.readFileSync(path.join(__dirname, '../src/sprites.svg'), 'utf8').matchAll(/<symbol id="s-(\w+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g)]
  // no quotes, brackets or spaces that would break src="", url() or a style
  .map(([, n, box, body]) => [n, 'data:image/svg+xml,' + `<svg xmlns='http://www.w3.org/2000/svg' width='192' height='192' viewBox='${box}'>${body}</svg>`.replace(/"/g, "'").replace(/[%#<>()' ]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())]));
