// Test helper only (not part of the submission): makes partner matrices for a big sample file.
// It writes one partner of the same size (for add and subtract) and one with matching rows (for multiply).
// Usage from the src folder: node make_large_tests.js matrixfile1.txt
const fs = require('fs');

const name = process.argv[2];
if (!name) { console.log('Usage: node make_large_tests.js <file inside sample_inputs>'); process.exit(1); }
const dir = __dirname + '/../../sample_inputs/';
const text = fs.readFileSync(dir + name, 'utf8');

// Read the size from the first two lines of the file.
let rows = 0, cols = 0, line = 0, i = 0;
while (line < 2 && i < text.length) {
  let j = i;
  while (j < text.length && text[j] !== '\n' && text[j] !== '\r') j++;
  const value = Number(text.substring(text.indexOf('=', i) + 1, j));
  if (line === 0) rows = value; else cols = value;
  line++; i = j + 1;
}

// Writes a random matrix with about density percent of its cells filled, values from -1023 to 1023.
function makeMatrix(fileName, numRows, numCols, density) {
  let out = 'rows=' + numRows + '\ncols=' + numCols + '\n';
  const perRow = Math.max(1, Math.round(numCols * density));
  for (let r = 0; r < numRows; r++) {
    for (let k = 0; k < perRow; k++) {
      const c = Math.floor(Math.random() * numCols);
      const v = Math.floor(Math.random() * 2047) - 1023;
      out += '(' + r + ', ' + c + ', ' + v + ')\n';
    }
  }
  fs.writeFileSync(dir + fileName, out);
  console.log('Wrote ' + fileName + ' (' + numRows + ' x ' + numCols + ')');
}

makeMatrix('partner_same_size_' + name, rows, cols, 0.01);   // works with add and subtract
makeMatrix('partner_for_multiply_' + name, cols, 200, 0.05);   // works as the second matrix of a multiply
